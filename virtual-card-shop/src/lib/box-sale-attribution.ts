import type { Prisma } from "@prisma/client";

/**
 * Persist shop-sale attribution in the same sale transaction.
 * Newest *eligible* rip box wins. A graded sale must match the exact
 * revealed VCS grade in a grading order linked to that box.
 *
 * Historic FIFO metadata is left unchanged for audit; analytics replays the
 * actual sale and auction history using the same newest-first policy.
 */
export async function attributeShopSaleToLatestBox(args: {
  tx: Prisma.TransactionClient;
  userId: string;
  cardId: number;
  grade: number;
  quantity: number;
  cents: number;
}) {
  const { tx, userId, cardId, grade, quantity, cents } = args;
  const [candidates, gradingLinks] = await Promise.all([
    tx.ripBoxCard.findMany({
      where: { cardId, ripBox: { userId } },
      select: {
        id: true, cardId: true, ripBoxId: true, quantity: true,
        soldQuantity: true, firstPulledAt: true,
        ripBox: { select: { createdAt: true } },
      },
    }),
    tx.ripBoxGradingOrder.findMany({
      where: { cardId, ripBox: { userId } },
      select: {
        ripBoxId: true, quantity: true,
        gradingOrder: {
          select: {
            revealedAt: true,
            results: { select: { grade: true, quantity: true } },
          },
        },
      },
    }),
  ]);

  const gradingTotals = new Map<number, number>();
  const matchingGrades = new Map<number, number>();
  for (const link of gradingLinks) {
    gradingTotals.set(link.ripBoxId, (gradingTotals.get(link.ripBoxId) ?? 0) + link.quantity);
    if (!link.gradingOrder.revealedAt) continue;
    const resultMatchingGrade = link.gradingOrder.results
      .filter(row => row.grade === grade)
      .reduce((s, row) => s + row.quantity, 0);
    matchingGrades.set(
      link.ripBoxId,
      (matchingGrades.get(link.ripBoxId) ?? 0) + Math.min(link.quantity, resultMatchingGrade)
    );
  }

  candidates.sort((a,b) =>
    b.ripBox.createdAt.getTime() - a.ripBox.createdAt.getTime() ||
    b.ripBoxId - a.ripBoxId
  );
  const attribution: { ripBoxId:number; ripBoxCardId:number; quantity:number; cents:number }[] = [];
  let remainingToAttribute = quantity;
  let remainingCentsToAttribute = cents;

  for (const row of candidates) {
    if (remainingToAttribute <= 0) break;
    if (row.firstPulledAt.getTime() > Date.now()) continue;
    const eligible = grade === 0
      ? Math.max(0, row.quantity - (gradingTotals.get(row.ripBoxId) ?? 0))
      : Math.min(row.quantity, matchingGrades.get(row.ripBoxId) ?? 0);
    const available = Math.max(0, eligible - (row.soldQuantity ?? 0));
    if (!available) continue;
    const take = Math.min(available, remainingToAttribute);
    const allocatedCents = remainingToAttribute === take
      ? remainingCentsToAttribute
      : Math.round(cents * take / quantity);
    await tx.ripBoxCard.update({
      where: { id: row.id },
      data: {
        soldQuantity: { increment: take },
        realizedCents: { increment: allocatedCents },
      },
    });
    attribution.push({ ripBoxId: row.ripBoxId, ripBoxCardId: row.id, quantity: take, cents: allocatedCents });
    remainingToAttribute -= take;
    remainingCentsToAttribute -= allocatedCents;
  }
  return { attribution, remainingToAttribute, remainingCentsToAttribute };
}
