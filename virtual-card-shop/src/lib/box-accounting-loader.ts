import { prisma } from "@/lib/prisma";
import { bookValueToCents, calculateGradedValueCents } from "@/lib/grading";
import {
  allocateBoxLedger, type BoxLedgerEntry, type BoxSourceLot,
} from "@/lib/box-accounting";

/** Read-only, event-backed box accounting shared by list and detail views. */
export async function loadBoxAccounting(
  userId: string,
  sourceLots: readonly BoxSourceLot[],
  filterCardIds?: readonly number[],
): Promise<Map<string, BoxLedgerEntry>> {
  if (sourceLots.length === 0) return new Map();
  const limitedIds = filterCardIds ? [...new Set(filterCardIds)] : null;
  const inFilter = limitedIds ? { cardId: { in: limitedIds } } : {};
  const [sales, auctions, gradingLinks] = await Promise.all([
    prisma.cardSaleHistory.findMany({
      where: { sellerUserId: userId, ...inFilter },
      select: {
        id: true, cardId: true, grade: true, saleType: true, salePriceCents: true,
        createdAt: true, auctionId: true,
        shopTransaction: { select: { quantity: true } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    prisma.auction.findMany({
      where: { sellerUserId: userId, ...inFilter },
      select: {
        id: true, cardId: true, grade: true, quantity: true,
        status: true, createdAt: true, collectedAt: true,
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    prisma.ripBoxGradingOrder.findMany({
      where: { ripBox: { userId }, ...inFilter },
      select: {
        ripBoxId: true, cardId: true, quantity: true,
        gradingOrder: {
          select: {
            id: true, status: true, feePaidCents: true, quantity: true,
            revealedAt: true,
            results: { select: { grade: true, quantity: true } },
          },
        },
      },
    }),
  ]);

  // A cancelled auction has no remaining reservation; a collected auction
  // participates only through its actual sale-history record.
  const auctionsForLedger = auctions.filter(a =>
    a.status === "ACTIVE" || a.status === "ENDED" || a.status === "COLLECTED"
  );

  return allocateBoxLedger(
    sourceLots,
    sales.map(s=>({
      id: s.id, cardId: s.cardId, grade: s.grade,
      quantity: s.shopTransaction?.quantity ?? 1,
      salePriceCents: s.salePriceCents,
      saleType: String(s.saleType), auctionId: s.auctionId,
      createdAt: s.createdAt,
    })),
    auctionsForLedger.map(a=>({
      id: a.id, cardId: a.cardId, grade: a.grade, quantity: a.quantity,
      status: String(a.status), createdAt: a.createdAt, collectedAt: a.collectedAt,
    })),
    gradingLinks.map(link=>({
      ripBoxId: link.ripBoxId, cardId: link.cardId, quantity: link.quantity,
      feePaidCents: Math.round(
        (link.gradingOrder.feePaidCents ?? 0) *
        link.quantity / Math.max(1, link.gradingOrder.quantity)
      ),
      revealed: !!link.gradingOrder.revealedAt,
      results: link.gradingOrder.results,
    })),
    (book,grade)=>grade === 0 ? book : calculateGradedValueCents({
      rawBookValueCents: book, grade, gradeability: "COMMON",
    })
  );
}

export async function loadLotsForBoxCards(userId: string, cardIds: readonly number[]) {
  if (cardIds.length === 0) return [] as BoxSourceLot[];
  const items = await prisma.ripBoxCard.findMany({
    where: { cardId: { in: [...new Set(cardIds)] }, ripBox: { userId } },
    select: {
      id: true, ripBoxId: true, cardId: true, quantity: true, firstPulledAt: true,
      card: { select: { bookValue: true } },
      ripBox: { select: { createdAt: true } },
    },
  });
  return items.map(row=>({
    id: row.id, ripBoxId: row.ripBoxId, cardId: row.cardId,
    quantity: row.quantity, firstPulledAt: row.firstPulledAt,
    bookValueCents: bookValueToCents(row.card.bookValue),
    boxCreatedAt: row.ripBox.createdAt,
  }));
}
