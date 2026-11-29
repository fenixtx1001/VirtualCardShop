/**
 * Box provenance at display time. The current inventory table tracks card+grade,
 * not the particular printed copy. Our consistent accounting convention is:
 * newest eligible box first, but a VCS graded disposition MUST come from a
 * box with a revealed, matching grade. Auction listing reserves but never
 * realizes money; only a settled sale produces cash.
 *
 * This replays recorded sale and auction events without modifying historical
 * ledgers. It supersedes old RipBoxCard.soldQuantity/realizedCents fields,
 * which were formerly populated by oldest-box-first shop attribution and did
 * not include auction sales.
 */
export type BoxSourceLot = {
  id: number;
  ripBoxId: number;
  cardId: number;
  quantity: number;
  bookValueCents: number;
  firstPulledAt: Date | string;
  boxCreatedAt: Date | string;
};

export type BoxGradeLink = {
  ripBoxId: number;
  cardId: number;
  quantity: number;
  feePaidCents: number;
  revealed: boolean;
  results: ReadonlyArray<{ grade: number; quantity: number }>;
};

export type BoxSaleEvent = {
  id: number;
  cardId: number;
  grade: number;
  quantity: number;
  salePriceCents: number;
  createdAt: Date | string;
  saleType: string;
  auctionId?: number | null;
};

export type BoxAuctionEvent = {
  id: number;
  cardId: number;
  grade: number;
  quantity: number;
  status: string;
  createdAt: Date | string;
  collectedAt?: Date | string | null;
};

export type BoxLedgerEntry = {
  ripBoxId: number;
  cardId: number;
  quantityPulled: number;
  soldQuantity: number;
  realizedCents: number;
  listedQuantity: number;
  pendingGradingQuantity: number;
  gradedQuantity: number;
  gradedHeldByGrade: Record<number, number>;
  rawHeld: number;
  remainingPulledQuantity: number;
  /** Book value of all unsold copies, including auction-listed and grading. */
  remainingValueCents: number;
  /** An unsold item that is at auction is NOT already cash. */
  listedValueCents: number;
  /** Not immediately sellable: submitted to grading, not yet revealed. */
  pendingGradingValueCents: number;
  availableValueCents: number;
  feePaidCents: number;
  bestGrade: number | null;
  attributionNote?: string;
};

const units = (n: number) => Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
const time = (v: Date | string) => new Date(v).getTime();
const sourceKey = (boxId: number, cardId: number) => boxId + ":" + cardId;
const defaultValueForGrade = (book: number, grade: number) => {
  // Values follow src/lib/grading.ts; imports remain outside the pure allocator.
  if (grade === 0) return book;
  const multipliers: Record<number, number> = { 6: .8, 7: 1.05, 8: 1.45, 9: 2.6, 10: 15 };
  const legacy = Math.round(book * (multipliers[grade] ?? 1));
  if (book >= 100 || book <= 0 || grade < 8) return legacy;
  const floor: Record<number, number> = { 8: 100, 9: 150, 10: 750 };
  return Math.max(legacy, Math.round(floor[grade] * Math.sqrt(book / 50)));
};

type WorkingLot = {
  data: BoxSourceLot;
  at: number;
  boxesAt: number;
  available: Map<number, number>;
  sold: number;
  realized: number;
  listed: Map<number, number>;
  feePaid: number;
  pending: number;
  gradedQuantity: number;
  bestGrade: number | null;
};

type AuctionAllocation = { lot: WorkingLot; grade: number; quantity: number };

/**
 * Results are scoped to the supplied set of box sources; events without a
 * corresponding eligible source remain unattributed instead of being invented.
 * A graded sale cannot consume a raw copy or a DIFFERENT VCS grade.
 */
export function allocateBoxLedger(
  lots: readonly BoxSourceLot[],
  sales: readonly BoxSaleEvent[],
  auctions: readonly BoxAuctionEvent[],
  gradingLinks: readonly BoxGradeLink[] = [],
  priceForGrade: (bookCents: number, grade: number) => number = defaultValueForGrade,
): Map<string, BoxLedgerEntry> {
  const working = new Map<string, WorkingLot>();
  const byCard = new Map<number, WorkingLot[]>();

  for (const data of lots) {
    const lot: WorkingLot = {
      data,
      at: time(data.firstPulledAt),
      boxesAt: time(data.boxCreatedAt),
      available: new Map([[0, units(data.quantity)]]),
      sold: 0, realized: 0, listed: new Map(),
      feePaid: 0, pending: 0, gradedQuantity: 0, bestGrade: null,
    };
    working.set(sourceKey(data.ripBoxId, data.cardId), lot);
    const list = byCard.get(data.cardId) ?? [];
    list.push(lot);
    byCard.set(data.cardId, list);
  }
  for (const list of byCard.values()) {
    list.sort((a,b) => b.boxesAt-a.boxesAt || b.data.ripBoxId-a.data.ripBoxId);
  }

  for (const link of gradingLinks) {
    const lot = working.get(sourceKey(link.ripBoxId, link.cardId));
    if (!lot) continue;
    const linked = Math.min(units(link.quantity), lot.available.get(0) ?? 0);
    lot.available.set(0, (lot.available.get(0) ?? 0) - linked);
    // Fees are actual cash fees (grading credits are not charged again).
    lot.feePaid += Math.round(units(link.feePaidCents));
    lot.gradedQuantity += linked;
    if (!link.revealed) {
      lot.pending += linked;
    } else {
      let left = linked;
      for (const result of link.results) {
        if (left <= 0) break;
        const q = Math.min(left, units(result.quantity));
        if (q <= 0 || result.grade < 6 || result.grade > 10) continue;
        lot.available.set(result.grade, (lot.available.get(result.grade) ?? 0) + q);
        lot.bestGrade = Math.max(lot.bestGrade ?? 0, result.grade);
        left -= q;
      }
      // If results are incomplete, keep that copy pending rather than
      // inventing a grade or treating it as a raw sale.
      lot.pending += left;
    }
  }

  const saleByAuction = new Map<number, BoxSaleEvent>();
  const saleEvents: BoxSaleEvent[] = [];
  for (const sale of sales) {
    if (sale.auctionId != null && sale.saleType === "AUCTION") saleByAuction.set(sale.auctionId, sale);
    else saleEvents.push(sale);
  }
  const reservations = new Map<number, AuctionAllocation[]>();
  type Event = { kind: "sale" | "reserve" | "collect"; at: number; id: number; sale?: BoxSaleEvent; auction?: BoxAuctionEvent };
  const events: Event[] = [];
  for (const sale of saleEvents) events.push({ kind: "sale", at: time(sale.createdAt), id: sale.id, sale });
  for (const auction of auctions) {
    events.push({ kind: "reserve", at: time(auction.createdAt), id: auction.id, auction });
    if (auction.collectedAt != null || auction.status === "COLLECTED") {
      events.push({ kind: "collect", at: time(auction.collectedAt ?? auction.createdAt), id: auction.id, auction });
    }
  }
  for (const sale of sales) {
    if (sale.saleType === "AUCTION" && sale.auctionId != null && !auctions.some(a => a.id === sale.auctionId)) {
      events.push({ kind: "sale", at: time(sale.createdAt), id: sale.id, sale });
    }
  }
  const priority = { reserve: 0, sale: 1, collect: 2 };
  events.sort((a,b) => a.at-b.at || priority[a.kind]-priority[b.kind] || a.id-b.id);

  function allocate(cardId: number, grade: number, qty: number, when: number): AuctionAllocation[] {
    const allocated: AuctionAllocation[] = [];
    let remaining = units(qty);
    for (const lot of byCard.get(cardId) ?? []) {
      if (remaining === 0) break;
      if (lot.at > when || !Number.isFinite(lot.at)) continue; // never attribute to a future rip
      const available = lot.available.get(grade) ?? 0;
      if (available <= 0) continue;
      const take = Math.min(remaining, available);
      lot.available.set(grade, available-take);
      allocated.push({ lot, grade, quantity: take });
      remaining -= take;
    }
    return allocated;
  }

  function distributeSale(allocations: AuctionAllocation[], cents: number) {
    const qty = allocations.reduce((s, a) => s+a.quantity, 0);
    let left = Math.max(0, Math.round(cents));
    let remainingQty = qty;
    for (const allocation of allocations) {
      const share = remainingQty === allocation.quantity
        ? left
        : Math.round((Math.max(0, Math.round(cents)) * allocation.quantity) / Math.max(1, qty));
      allocation.lot.sold += allocation.quantity;
      allocation.lot.realized += share;
      left -= share;
      remainingQty -= allocation.quantity;
    }
  }

  for (const event of events) {
    if (event.kind === "sale" && event.sale) {
      const sale = event.sale;
      const chosen = allocate(sale.cardId, sale.grade, sale.quantity, event.at);
      const covered = chosen.reduce((s,a) => s+a.quantity, 0);
      // Sale price should be attributed proportionally if a purchased copy
      // has no box source. Unattributed revenue stays outside box profit.
      const attributedCents = Math.round(sale.salePriceCents * covered / Math.max(1,units(sale.quantity)));
      distributeSale(chosen, attributedCents);
    }
    if (event.kind === "reserve" && event.auction) {
      const a = event.auction;
      const chosen = allocate(a.cardId, a.grade, a.quantity, event.at);
      reservations.set(a.id, chosen);
      for (const item of chosen) item.lot.listed.set(item.grade, (item.lot.listed.get(item.grade) ?? 0) + item.quantity);
    }
    if (event.kind === "collect" && event.auction) {
      const a = event.auction;
      const chosen = reservations.get(a.id) ?? [];
      const sale = saleByAuction.get(a.id);
      for (const item of chosen) {
        item.lot.listed.set(item.grade, Math.max(0,(item.lot.listed.get(item.grade) ?? 0)-item.quantity));
        if (!sale) {
          item.lot.available.set(item.grade, (item.lot.available.get(item.grade) ?? 0)+item.quantity);
        }
      }
      if (sale) {
        const q = chosen.reduce((s,x)=>s+x.quantity,0);
        distributeSale(chosen, Math.round(sale.salePriceCents * q / Math.max(1,units(sale.quantity))));
      }
    }
  }

  const out = new Map<string, BoxLedgerEntry>();
  for (const [key, lot] of working) {
    let availableValueCents = 0;
    let listedValueCents = 0;
    let rawHeld = lot.available.get(0) ?? 0;
    let gradedHeld = 0;
    const gradedHeldByGrade: Record<number,number> = {};
    for (const [grade,qty] of lot.available) {
      availableValueCents += priceForGrade(lot.data.bookValueCents,grade)*qty;
      if (grade>0) { gradedHeld+=qty; gradedHeldByGrade[grade]=qty; }
    }
    for (const [grade,qty] of lot.listed) {
      listedValueCents += priceForGrade(lot.data.bookValueCents,grade)*qty;
      if (grade===0) rawHeld += qty;
      else { gradedHeld+=qty; gradedHeldByGrade[grade]=(gradedHeldByGrade[grade]??0)+qty; }
    }
    const pendingGradingValueCents = lot.pending*lot.data.bookValueCents;
    const listedQuantity=[...lot.listed.values()].reduce((s,n)=>s+n,0);
    const remainingPulledQuantity=Math.max(0,units(lot.data.quantity)-lot.sold);
    out.set(key,{
      ripBoxId:lot.data.ripBoxId,cardId:lot.data.cardId,
      quantityPulled:lot.data.quantity,soldQuantity:lot.sold,realizedCents:lot.realized,
      listedQuantity,pendingGradingQuantity:lot.pending,gradedQuantity:lot.gradedQuantity,
      gradedHeldByGrade,rawHeld,
      remainingPulledQuantity,
      availableValueCents,listedValueCents,pendingGradingValueCents,
      remainingValueCents:availableValueCents+listedValueCents+pendingGradingValueCents,
      feePaidCents:lot.feePaid,bestGrade:lot.bestGrade,
    });
  }
  return out;
}
