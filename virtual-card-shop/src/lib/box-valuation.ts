/**
 * Selling the box is different from owning it at VCS book value.
 *
 * Starting assumptions (Nov 2026, the collector's own VCS settled sales):
 * median raw Shop sale ≈70% of recorded value basis (55 observations),
 * median raw Auction ≈83% (1,550 observations).
 * They are heuristic payout rates CONDITIONAL ON A SALE, not bid forecasts,
 * liquidity guarantees, or a promise that every card can be sold.
 *
 * The unsold portion uses Shop for available/pending cards and Auction for
 * already listed cards. Pending grading retains raw value until revealed;
 * actual graded valuations come from calculateGradedValueCents upstream.
 * The two all-channel scenarios are shown only as optional comparison.
 */
export const BOX_CASH_MODEL = {
  shopRate: 0.70,
  auctionRate: 0.83,
  label: "Shop 70% · Auction 83% of VCS value",
} as const;

export type BoxCashInput = {
  availableValueCents: number;
  listedValueCents: number;
  pendingGradingValueCents: number;
  realizedCents: number;
  purchasePriceCents: number;
  gradingFeeCents: number;
};

const money = (amount: number) => Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));

export function projectBoxCashOut(input: BoxCashInput) {
  const available = money(input.availableValueCents);
  const listed = money(input.listedValueCents);
  const pending = money(input.pendingGradingValueCents);
  const book = available + listed + pending;
  const realized = money(input.realizedCents);
  const sunkCost = money(input.purchasePriceCents) + money(input.gradingFeeCents);

  const estimatedRemainingCashCents = Math.round(
    (available + pending) * BOX_CASH_MODEL.shopRate +
    listed * BOX_CASH_MODEL.auctionRate,
  );
  const shopOnlyRemainingCents = Math.round(book * BOX_CASH_MODEL.shopRate);
  const auctionOnlyRemainingCents = Math.round(book * BOX_CASH_MODEL.auctionRate);
  const estimatedCashPositionCents = realized + estimatedRemainingCashCents;
  const estimatedCashProfitCents = estimatedCashPositionCents - sunkCost;

  return {
    estimatedRemainingCashCents,
    estimatedCashPositionCents,
    estimatedCashProfitCents,
    shopOnlyRemainingCents,
    auctionOnlyRemainingCents,
    cashRecoveredCents: realized,
    // Grade fees and box purchase are paid costs, not another percentage fee.
    cashStillNeededCents: Math.max(0, sunkCost - realized),
  };
}
