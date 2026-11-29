"use client";

// src/app/analytics/boxes/[boxId]/box-detail-client.tsx
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AnalyticsTabs from "@/components/analytics/AnalyticsTabs";

type SortKey =
  | "position"
  | "value"
  | "cash"
  | "book"
  | "qty"
  | "held"
  | "sold"
  | "graded"
  | "owned"
  | "player"
  | "number"
  | "set";

type CardStatus =
  | "HOLDING"
  | "PARTIAL"
  | "SOLD_OUT"
  | "GRADED"
  | "GRADED_PARTIAL"
  | "GRADED_SOLD_OUT";

type BoxCard = {
  id: number;
  cardNumber: string;
  player: string;
  team: string | null;
  position: string | null;
  subset: string | null;
  variant: string | null;
  frontImageUrl: string | null;
  productSetName: string | null;
  isInsert: boolean;
  quantityPulled: number;
  soldQuantity: number;
  listedQuantity: number;
  listedValueCents: number;
  availableValueCents: number;
  pendingGradingValueCents: number;
  remainingPulledQuantity: number;
  realizedCents: number;
  rawOwned: number;
  gradedOwned: number;
  totalOwned: number;
  gradedFromBox: number;
  gradingFeeCents: number;
  bestGrade: number | null;
  pendingGradingQuantity: number;
  revealedGradingQuantity: number;
  status: CardStatus;
  bookValueCents: number;
  totalValueCents: number;
  remainingValueCents: number;
  totalPositionCents: number;
  firstPulledAt: string;
};

type ApiData = {
  ok: boolean;
  error?: string;
  box: {
    id: number;
    productName: string;
    purchasePriceCents: number;
    packsPurchased: number;
    packsOpened: number;
    isClosed: boolean;
    createdAt: string;
    totalPulledCards: number;
    totalUniqueCards: number;
    totalPullValueCents: number;
    remainingInventoryValueCents: number;
    realizedCents: number;
    gradingFeeCents: number;
    soldCards: number;
    listedCards: number;
    listedValueCents: number;
    availableValueCents: number;
    pendingGradingValueCents: number;
    cashStillNeededCents: number;
    estimatedRemainingCashCents: number;
    estimatedCashPositionCents: number;
    estimatedCashProfitCents: number;
    shopOnlyRemainingCents: number;
    auctionOnlyRemainingCents: number;
    totalPositionCents: number;
    profitCents: number;
    roiPct: number | null;
  };
  cards: BoxCard[];
};

const colors = {
  text: "#f2eee5",
  muted: "#b2b4aa",
  border: "#41483e",
  borderStrong: "#4e584a",
  gold: "#d7bb7e",
  goldSoft: "#393629",
  green: "#a5d5b0",
  greenSoft: "#293b2d",
  red: "#efa69c",
  blue: "#b4c8d3",
  blueSoft: "#29383e",
  purple: "#cdb4df",
};

function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function pct(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function subtitle(card: BoxCard) {
  return [card.team, card.subset, card.variant].filter(Boolean).join(" · ");
}

function setLabel(card: BoxCard) {
  return card.productSetName || (card.isInsert ? "Insert" : "Base");
}

function statusMeta(status: CardStatus) {
  if (status === "SOLD_OUT") return { label: "Sold", cls: "sold" };
  if (status === "PARTIAL") return { label: "Partial", cls: "partial" };
  if (status === "GRADED") return { label: "Graded", cls: "graded" };
  if (status === "GRADED_PARTIAL") return { label: "Graded + Partial", cls: "gradedPartial" };
  if (status === "GRADED_SOLD_OUT") return { label: "Graded + Sold", cls: "gradedSold" };
  return { label: "Holding", cls: "holding" };
}

export default function BoxDetailClient({ boxId }: { boxId: string }) {
  const [data, setData] = useState<ApiData | null>(null);
  const [error, setError] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("position");
  const [rowFilter, setRowFilter] = useState<"all" | "sold" | "listed" | "grading">("all");
  const [busy, setBusy] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const res = await fetch(`/api/analytics/boxes/${boxId}`, { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as ApiData | null;

      if (cancelled) return;

      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Failed to load box.");
        return;
      }

      setData(json);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [boxId]);

  const cards = useMemo(() => {
    const rows = [...(data?.cards ?? [])];

    rows.sort((a, b) => {
      if (sortKey === "value") return b.totalValueCents - a.totalValueCents;
      if (sortKey === "cash") return b.realizedCents - a.realizedCents;
      if (sortKey === "book") return b.bookValueCents - a.bookValueCents;
      if (sortKey === "qty") return b.quantityPulled - a.quantityPulled;
      if (sortKey === "held") return b.remainingPulledQuantity - a.remainingPulledQuantity;
      if (sortKey === "sold") return b.soldQuantity - a.soldQuantity || b.realizedCents - a.realizedCents;
      if (sortKey === "graded") return b.gradedFromBox - a.gradedFromBox;
      if (sortKey === "owned") return b.totalOwned - a.totalOwned;
      if (sortKey === "player") return a.player.localeCompare(b.player);
      if (sortKey === "number") {
        return a.cardNumber.localeCompare(b.cardNumber, undefined, { numeric: true });
      }
      if (sortKey === "set") {
        return setLabel(a).localeCompare(setLabel(b));
      }

      return b.totalPositionCents - a.totalPositionCents;
    });

    if (rowFilter === "sold") return rows.filter(card => card.soldQuantity > 0);
    if (rowFilter === "listed") return rows.filter(card => card.listedQuantity > 0);
    if (rowFilter === "grading") return rows.filter(card => card.gradedFromBox > 0);
    return rows;
  }, [data?.cards, sortKey, rowFilter]);

  const topPulls = useMemo(() => {
    return [...(data?.cards ?? [])]
      .sort((a, b) => {
        const byBook = b.bookValueCents - a.bookValueCents;
        if (byBook !== 0) return byBook;
        return b.totalValueCents - a.totalValueCents;
      })
      .slice(0, 5);
  }, [data?.cards]);

  async function getOffer(cardId: number) {
    setBusy(`offer-${cardId}`);

    try {
      const res = await fetch("/api/shop/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.ok) {
        throw new Error(json?.error ?? "Offer failed.");
      }

      alert(json.reused ? "Existing active offer found." : "Shop offer created.");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Offer failed.");
    } finally {
      setBusy("");
    }
  }

  async function submitToGrading(cardId: number) {
    if (busy) return;
    setBusy("grade-" + cardId);
    try {
      const quoteRes = await fetch("/api/grading/credits?cardId=" + encodeURIComponent(String(cardId)), {
        cache: "no-store",
      });
      const quote = await quoteRes.json();
      if (!quoteRes.ok || !quote?.ok) {
        throw new Error(quote?.error || "Unable to verify grading fee and set credits");
      }
      const creditAppliedCents = quote.creditCount > 0 ? quote.creditPerCopyCents : 0;
      const cashDueCents = quote.feePerCopyCents - creditAppliedCents;
      const dollars = (cents: number) => "$" + (cents / 100).toFixed(2);
      const confirmed = window.confirm([
        "Submit one card for VCS grading?",
        "",
        (quote.productName || "") + " · " + (quote.productSetName || "Product set"),
        "Standard grading fee: " + dollars(quote.feePerCopyCents),
        "Available set credits: " + (quote.creditCount || 0),
        "Prestige credit applied: -" + dollars(creditAppliedCents),
        "Cash due: " + dollars(cashDueCents),
        "",
        "Grades stay hidden until you reveal the order.",
      ].join("\n"));
      if (!confirmed) return;
      const res = await fetch("/api/grading/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId, quantity: 1, useSetCredits: true,
          expectedFeeCents: quote.feePerCopyCents }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Grading submission failed.");
      }
      alert("Submitted one raw copy for grading. Cash paid: " +
        dollars(json.cashFeeCents) + ". Set credits used: " + (json.creditsUsed || 0) + ".");
      window.dispatchEvent(new Event("vcs:collection-changed"));
      window.dispatchEvent(new Event("vcs:economy-changed"));
    } catch (e) {
      alert(e instanceof Error ? e.message : "Grading submission failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="boxDetailPage">
      <style>{`
        .boxDetailPage {
          min-height: 100vh;
          color: ${colors.text};
          background: #181a19;
          color-scheme: dark;
        }

        .boxDetailWrap {
          max-width: 1220px;
          margin: 0 auto;
          padding: 22px clamp(13px,3vw,32px) 45px;
        }

        .boxDetailTitle {
          margin: 7px 0 3px;
          font-size: clamp(30px,7vw,40px);
          line-height: 1;
          letter-spacing: -.045em;
          font-weight: 500;
          font-family: Georgia, "Times New Roman", serif;
          color: #f2eee5;
        }

        .boxDetailProduct {
          color: ${colors.muted};
          font-size: 12.5px;
          font-weight: 800;
        }

        .boxSummary {
          margin-top: 11px;
          display: grid;
          grid-template-columns: repeat(6,minmax(0,1fr));
          border: 1px solid ${colors.borderStrong};
          border-radius: 15px;
          overflow: hidden;
          background: #222622;
        }

        .boxSummaryCell {
          min-width: 0;
          padding: 9px 10px;
          border-left: 1px solid ${colors.border};
        }

        .boxSummaryCell:first-child {
          border-left: 0;
        }

        .boxLabel {
          color: ${colors.muted};
          font-size: 9px;
          font-weight: 950;
          text-transform: uppercase;
          letter-spacing: .04em;
          white-space: nowrap;
        }

        .boxSummaryValue {
          margin-top: 3px;
          font-size: 16px;
          line-height: 1.05;
          font-weight: 1000;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .boxSection {
          margin-top: 11px;
          border: 1px solid ${colors.borderStrong};
          background: #222622;
          border-radius: 16px;
          overflow: hidden;
        }

        .boxSectionHeader {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          align-items: center;
          padding: 10px 11px;
          border-bottom: 1px solid ${colors.border};
          background: #292e27;
        }

        .boxSectionTitle {
          font-size: 16px;
          line-height: 1.1;
          font-weight: 1000;
        }

        .boxSectionSub {
          margin-top: 2px;
          color: ${colors.muted};
          font-size: 10.5px;
          font-weight: 750;
        }

        .boxSectionBody {
          padding: 9px 10px 10px;
        }

        .topPullGrid {
          display: grid;
          grid-template-columns: repeat(5,minmax(0,1fr));
          gap: 8px;
        }

        .topPullCard {
          min-width: 0;
          display: grid;
          gap: 5px;
          text-decoration: none;
          color: inherit;
        }

        .topPullImage {
          width: 100%;
          aspect-ratio: 2.5 / 3.5;
          object-fit: contain;
          border-radius: 9px;
          border: 1px solid ${colors.border};
          background: #171d18;
        }

        .topPullMissing {
          width: 100%;
          aspect-ratio: 2.5 / 3.5;
          border-radius: 9px;
          border: 1px solid ${colors.border};
          background: #202620;
          display: grid;
          place-items: center;
          text-align: center;
          padding: 6px;
          color: ${colors.muted};
          font-size: 9px;
          font-weight: 900;
        }

        .topPullName {
          font-size: 11px;
          line-height: 1.15;
          font-weight: 1000;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .topPullValue {
          color: ${colors.gold};
          font-size: 10.5px;
          font-weight: 1000;
        }

        .boxSort {
          border: 1px solid ${colors.borderStrong};
          border-radius: 10px;
          background: #222822;
          padding: 7px 9px;
          color: ${colors.text};
          font-size: 11px;
          font-weight: 900;
        }

        .desktopLedger {
          overflow-x: auto;
        }

        .desktopLedger table {
          width: 100%;
          border-collapse: collapse;
          min-width: 1080px;
        }

        .desktopLedger th {
          text-align: left;
          color: ${colors.muted};
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: .03em;
          padding: 7px 8px;
          border-bottom: 1px solid ${colors.border};
        }

        .desktopLedger td {
          padding: 8px;
          border-bottom: 1px solid #41483e;
          font-size: 12px;
          font-weight: 750;
        }

        .cardLink {
          color: ${colors.text};
          text-decoration: none;
          font-weight: 1000;
        }

        .cardLink:hover {
          color: ${colors.gold};
        }

        .statusPill {
          display: inline-flex;
          align-items: center;
          border-radius: 999px;
          padding: 3px 6px;
          font-size: 9px;
          font-weight: 950;
          white-space: nowrap;
        }

        .holding { background: ${colors.blueSoft}; color: ${colors.blue}; }
        .partial { background: ${colors.goldSoft}; color: ${colors.gold}; }
        .sold { background: ${colors.greenSoft}; color: ${colors.green}; }
        .graded { background: #34303d; color: ${colors.purple}; }
        .gradedPartial { background: #393525; color: #d7bb7e; }
        .gradedSold { background: #293c33; color: #a5d5b0; }

        .ledgerActions {
          display: flex;
          gap: 5px;
          justify-content: flex-end;
        }

        .ledgerButton {
          border: 1px solid ${colors.borderStrong};
          border-radius: 9px;
          padding: 6px 8px;
          background: #fff;
          color: ${colors.text};
          font-size: 10.5px;
          font-weight: 950;
          cursor: pointer;
        }

        .ledgerButton.primary {
          background: #d7bb7e;
          color: #1c241d;
          border-color: #d7bb7e;
        }

        .ledgerButton:disabled {
          opacity: .45;
          cursor: not-allowed;
        }

        .mobileLedger {
          display: none;
        }

        @media (max-width: 760px) {
          .boxDetailWrap {
            padding: 14px 12px 32px;
          }

          .boxDetailTitle {
            font-size: 29px;
          }

          .boxDetailProduct {
            font-size: 11.5px;
          }

          .boxSummary {
            grid-template-columns: repeat(2,minmax(0,1fr));
          }

          .boxSummaryCell {
            padding: 7px 6px;
          }

          .boxSummaryCell:nth-child(odd) { border-left: 0; }
          .boxSummaryCell:nth-child(n+3) { border-top: 1px solid ${colors.border}; }

          .boxSummaryValue { font-size: 15px; white-space: normal; overflow-wrap: anywhere; }

          .boxSection {
            margin-top: 9px;
            border-radius: 14px;
          }

          .boxSectionHeader {
            padding: 8px 9px;
            align-items: stretch;
            flex-direction: column;
          }

          .boxSectionTitle {
            font-size: 14px;
          }

          .boxSectionSub {
            font-size: 9.5px;
          }

          .boxSort {
            width: 100%;
          }

          .boxSectionBody {
            padding: 8px;
          }

          .topPullGrid {
            grid-template-columns: repeat(5,92px);
            overflow-x: auto;
            gap: 7px;
            padding-bottom: 3px;
          }

          .topPullName {
            font-size: 10px;
          }

          .topPullValue {
            font-size: 10px;
          }

          .desktopLedger {
            display: none;
          }

          .mobileLedger {
            display: grid;
            gap: 6px;
          }

          .mobilePullRow {
            border: 1px solid ${colors.border};
            border-radius: 12px;
            background: #fff;
            padding: 8px;
          }

          .mobilePullTop {
            display: grid;
            grid-template-columns: minmax(0,1fr) auto;
            gap: 8px;
            align-items: start;
          }

          .mobilePullName {
            font-size: 13.5px;
            line-height: 1.1;
            font-weight: 1000;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .mobilePullSub {
            margin-top: 2px;
            color: ${colors.muted};
            font-size: 9.5px;
            line-height: 1.2;
            font-weight: 750;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .mobilePosition {
            text-align: right;
            font-size: 13px;
            font-weight: 1000;
            white-space: nowrap;
          }

          .mobilePullInfo {
            margin-top: 6px;
            display: grid;
            grid-template-columns: repeat(2,minmax(0,1fr));
            border: 1px solid ${colors.border};
            border-radius: 9px;
            overflow: hidden;
          }

          .mobilePullMetric {
            min-width: 0;
            padding: 5px 5px;
            border-left: 1px solid ${colors.border};
          }

          .mobilePullMetric:first-child {
            border-left: 0;
          }

          .mobilePullMetricValue {
            margin-top: 1px;
            font-size: 10.5px;
            line-height: 1.05;
            font-weight: 1000;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .mobilePullFooter {
            margin-top: 9px;
            display: grid;
            grid-template-columns: repeat(3,minmax(0,1fr));
            gap: 5px;
            align-items: center;
          }

          .mobileStatusLine {
            grid-column: 1/-1;
            min-width: 0;
            display: flex;
            gap: 4px;
            align-items: center;
            overflow: hidden;
          }

          .mobileStatusLine .statusPill {
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .mobilePullFooter .ledgerButton,
          .mobilePullFooter a.ledgerButton {
            min-width: 0;
            min-height: 40px;
            padding: 9px 7px;
            font-size: 11px;
            text-decoration: none;
            text-align: center;
          }
        }

        /* Box accounting: compact financial clarity, not nested cards. */
        .boxAccounting { margin-top: 8px; border: 1px solid #41483e; border-radius: 8px; background: #202620; padding: 9px 12px; }
        .boxAccountingLine { display: flex; flex-wrap: wrap; gap: 6px 18px; color: #adb9ad; font-size: 11px; font-variant-numeric: tabular-nums; }
        .boxAccountingLine strong { color: #efe8db; font-weight: 700; }
        .boxAccountingFoot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 15px; padding-top: 7px; margin-top: 7px; border-top: 1px solid #354036; font-size: 10px; color: #9aa79c; line-height: 1.4; }
        .boxAccountingFoot b { color: #d7bb7e; font-variant-numeric: tabular-nums; font-size: 12px; }
        .boxLedgerFilters { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; padding: 9px 10px 1px; }
        .boxLedgerFilters button { background: transparent; border: 1px solid #455348; color: #adbaae; border-radius: 4px; min-height: 31px; padding: 6px 10px; font: 650 10px/1.2 Arial, sans-serif; cursor: pointer; }
        .boxLedgerFilters button.is-selected { background: #33382d; border-color: #b3a37f; color: #f6e6c3; }
        .boxLedgerFilters button:focus-visible { outline: 2px solid #d7bb7e; outline-offset: 2px; }
        .boxTableListed { margin-top: 4px; color: #d7bb7e; font-size: 10px; }
        .boxAuctionTag { color: #d7bb7e; font-size: 10px; white-space: nowrap; }
        .mobilePullStrip { display: flex; flex-wrap: wrap; gap: 5px 12px; border-top: 1px solid #384238; border-bottom: 1px solid #384238; margin-top: 7px; padding: 7px 0; }
        .mobilePullStrip span { color: #9ca89d; font-size: 10px; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .mobilePullStrip strong { color: #e6eadf; font-weight: 725; }
        .mobilePullStrip .boxListed, .mobilePullStrip .boxListed strong { color: #e0c894; }
        .mobilePullStrip .boxSold, .mobilePullStrip .boxSold strong { color: #abd6b4; }
        .boxSection { border-radius: 10px; }
        .boxSectionHeader { background: #262b26; }
        .boxSort { border-radius: 5px; font-weight: 650; }
        .statusPill { border-radius: 3px; font-weight: 670; }
        .ledgerButton { border-radius: 5px; background: #303931; font-weight: 665; }
        .mobileLedger:empty::before { content: "No cards match this filter."; display: block; padding: 20px 10px; color: #aab5a9; font-size: 12px; }
        @media(max-width:760px) {
          .boxDetailWrap { padding: 12px 12px 28px; }
          .boxSummary { grid-template-columns: repeat(3,minmax(0,1fr)); border-radius: 8px; margin-top: 10px; }
          .boxSummaryCell { padding: 9px 8px; border-top: 0 !important; border-left: 1px solid #41483e; }
          .boxSummaryCell:nth-child(3n+1) { border-left: 0; }
          .boxSummaryCell:nth-child(n+4) { border-top: 1px solid #41483e !important; }
          .boxSummaryValue { font-size: 13.5px; white-space: nowrap; overflow-wrap: normal; }
          .boxLabel { font-size: 8px; letter-spacing: .03em; }
          .boxAccounting { padding: 9px 10px; }
          .boxAccountingLine { justify-content: space-between; gap: 7px; }
          .boxAccountingFoot { font-size: 9px; }
          .boxSection { margin-top: 10px; border-radius: 9px; }
          .boxSectionHeader { padding: 10px 11px; }
          .boxSectionSub { font-size: 10px; font-weight: 480; line-height: 1.4; }
          .boxSectionBody { padding: 7px 10px; }
          .topPullGrid { grid-template-columns: repeat(5,85px); gap: 8px; }
          .topPullName { font-size: 10px; font-weight: 650; }
          .topPullValue { font-size: 11px; font-weight: 705; }
          .mobileLedger { display: block; }
          .mobilePullRow { border: 0; border-bottom: 1px solid #3c463c; border-radius: 0; background: transparent; padding: 10px 2px 9px; }
          .mobilePullRow:first-child { padding-top: 4px; }
          .mobilePullRow:last-child { border-bottom: 0; }
          .mobilePullName { font-size: 13px; font-weight: 725; }
          .mobilePullSub { font-size: 10px; font-weight: 470; line-height: 1.25; }
          .mobilePosition { font-size: 13px; font-weight: 735; }
          .mobilePullFooter { display: flex; align-items: center; justify-content: space-between; gap: 5px; margin-top: 5px; }
          .mobileStatusLine { flex: 1 1 auto; grid-column: auto; gap: 4px; min-width: 0; }
          .mobilePullFooter .ledgerButton, .mobilePullFooter a.ledgerButton { flex: 0 0 auto; min-height: 30px; padding: 6px 7px; font-size: 10px; border-radius: 4px; }
        }
        @media(max-width:355px) {
          .boxSummary { grid-template-columns: repeat(2,minmax(0,1fr)); }
          .boxSummaryCell:nth-child(odd) { border-left: 0; }
          .boxSummaryCell:nth-child(even) { border-left: 1px solid #41483e; }
          .boxSummaryCell:nth-child(n+3) { border-top: 1px solid #41483e !important; }
        }


        .boxCashOut {
          margin-top: 8px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
          border:1px solid #77725b;background:linear-gradient(100deg,#272a22,#242a24);
          border-radius:8px;overflow:hidden
        }
        .boxCashOut>div{display:grid;gap:3px;padding:11px 13px;min-width:0}
        .boxCashOut>div+div{border-left:1px solid #454b3d}
        .boxCashOut span{font-size:9px;text-transform:uppercase;letter-spacing:.075em;color:#dbcfb1}
        .boxCashOut strong{color:#f3e5bd;font-size:clamp(17px,2.5vw,25px);line-height:1.2;font-variant-numeric:tabular-nums;font-weight:690}
        .boxCashOut strong.boxCashPositive{color:#a5d5b0}
        .boxCashOut strong.boxCashNegative{color:#efa69c}
        .boxCashOut small{font-size:10px;line-height:1.4;color:#aebbae}
        .boxEstimateDetails{margin-top:5px;padding:1px 2px;color:#aeb9ac;font-size:10px}
        .boxEstimateDetails summary{padding:7px 0;cursor:pointer;font-weight:650;color:#d5bf8c}
        .boxEstimateDetails p{margin:5px 0 8px;line-height:1.55}
        .boxEstimateScenarios{display:flex;flex-wrap:wrap;gap:6px 15px}
        .boxEstimateScenarios b{color:#e7ecde;font-variant-numeric:tabular-nums}
        @media(max-width:760px){
          .boxCashOut>div{padding:9px 10px}
          .boxCashOut span{font-size:8px}
          .boxCashOut strong{font-size:16px}
          .boxCashOut small{font-size:9px;line-height:1.35}
        }


        /* 2026 box economics: editorial financial hierarchy, not nested pills. */
        .boxDetailPage .vcs-back-link {
          display: inline-flex;
          align-items: center;
          width: auto;
          min-height: 30px;
          margin: 0 0 4px;
          padding: 2px 0;
          border: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
          color: #cfb57e;
          font-size: 11px;
          font-weight: 650;
          text-decoration: none;
        }
        .boxDetailPage .vcs-back-link:hover {
          color: #f1dba7;
          background: transparent;
          text-decoration: underline;
          text-underline-offset: 4px;
        }
        .boxDetailPage .boxDetailProduct {
          font-weight: 490;
          letter-spacing: .005em;
        }
        .boxFinances {
          margin-top: 13px;
          padding-top: 12px;
          border-top: 1px solid #536052;
          color: #f2eee5;
          font-variant-numeric: tabular-nums;
        }
        .boxFinanceEyebrow {
          margin-bottom: 9px;
          font-size: 9px;
          font-weight: 720;
          letter-spacing: .14em;
          color: #c8b17d;
        }
        .boxCostRow {
          display: grid;
          grid-template-columns: minmax(0, .95fr) minmax(0, 1.55fr);
          align-items: end;
          gap: 14px;
          padding: 0 0 12px;
          border-bottom: 1px solid #3f493f;
        }
        .boxCostTotal {
          display: grid;
          gap: 2px;
          min-width: 0;
        }
        .boxCostTotal > span,
        .boxCostParts span,
        .boxFinanceMetrics span {
          display: block;
          color: #a7b0a5;
          text-transform: uppercase;
          letter-spacing: .055em;
          font-weight: 630;
          font-size: 9px;
          line-height: 1.35;
        }
        .boxCostTotal > strong {
          font-size: clamp(22px, 3.5vw, 29px);
          font-weight: 700;
          letter-spacing: -.035em;
          line-height: 1.12;
          white-space: nowrap;
        }
        .boxCostParts {
          display: grid;
          grid-template-columns: repeat(2, minmax(0,1fr));
          gap: 11px;
          align-items: end;
        }
        .boxCostParts > div {
          min-width: 0;
          padding-left: 12px;
          border-left: 1px solid #485249;
          display: grid;
          gap: 5px;
        }
        .boxCostParts strong {
          display: block;
          white-space: nowrap;
          font-size: 15px;
          letter-spacing: -.015em;
          font-weight: 670;
          color: #e2e5da;
        }
        .boxFinances .boxCashOut {
          margin: 12px 0 0;
          border: 0;
          border-left: 2px solid #c5aa70;
          border-radius: 0;
          background: linear-gradient(90deg, rgba(215,187,126,.065), transparent 72%);
          grid-template-columns: repeat(2, minmax(0,1fr));
          overflow: visible;
        }
        .boxFinances .boxCashOut > div {
          display: grid;
          grid-template-rows: auto auto;
          gap: 4px;
          align-content: center;
          min-width: 0;
          padding: 9px 12px;
        }
        .boxFinances .boxCashOut > div + div {
          border-left: 1px solid #424b40;
        }
        .boxFinances .boxCashOut span {
          color: #cbbd9b;
          letter-spacing: .045em;
          font-size: 9px;
          font-weight: 680;
          text-transform: uppercase;
        }
        .boxFinances .boxCashOut strong {
          font-size: clamp(18px,2.8vw,25px);
          font-weight: 715;
          letter-spacing: -.025em;
          color: #eedbb3;
        }
        .boxCashOutHint {
          margin: 3px 0 0;
          padding: 2px 0 11px;
          font-size: 10px;
          line-height: 1.35;
          color: #9aa79c;
        }
        .boxFinanceMetrics {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
          padding: 10px 0;
          border-top: 1px solid #3f493f;
          border-bottom: 1px solid #3f493f;
        }
        .boxFinanceMetrics > div {
          min-width: 0;
          display: grid;
          gap: 3px;
        }
        .boxFinanceMetrics strong {
          color: #dbe3d6;
          font-size: 14px;
          font-weight: 670;
          letter-spacing: -.014em;
          white-space: nowrap;
        }
        .boxFinanceActivity {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 4px 16px;
          padding: 9px 0 1px;
          color: #a1ada1;
          font-size: 10.5px;
          line-height: 1.5;
          font-variant-numeric: tabular-nums;
        }
        .boxFinanceActivity b {
          color: #dfe6d9;
          font-weight: 690;
        }
        .boxDetailPage .boxEstimateDetails {
          margin: 4px 0 13px;
          padding: 0 0 8px;
          border-bottom: 1px solid #3f493f;
          color: #b2bcb0;
        }
        .boxDetailPage .boxEstimateDetails summary {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 0;
          font-size: 11px;
          font-weight: 630;
          letter-spacing: .01em;
          color: #cdb780;
          list-style: none;
          cursor: pointer;
        }
        .boxDetailPage .boxEstimateDetails summary::-webkit-details-marker { display: none; }
        .boxDetailPage .boxEstimateDetails summary::after {
          content: "+";
          color: #bdae8b;
          font-size: 15px;
          font-weight: 400;
          line-height: 1;
        }
        .boxDetailPage .boxEstimateDetails[open] summary::after { content: "−"; }
        .boxBookBreakdown {
          display: grid;
          grid-template-columns: repeat(3, minmax(0,1fr));
          gap: 9px;
          padding: 8px 0 7px;
        }
        .boxBookBreakdown > div {
          display: grid;
          gap: 4px;
          min-width: 0;
        }
        .boxBookBreakdown span {
          color: #a7b1a5;
          font-size: 9px;
          text-transform: uppercase;
          letter-spacing: .06em;
        }
        .boxBookBreakdown strong {
          font-size: 14px;
          font-weight: 675;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
          color: #e0e8dd;
        }
        .boxBookBreakdown strong.boxCashPositive { color: #a5d5b0; }
        .boxBookBreakdown strong.boxCashNegative { color: #efa69c; }

        /* Use one seamless page for the card gallery and pull ledger. */
        .boxDetailPage .boxSection {
          margin-top: 16px;
          border: 0;
          border-top: 1px solid #465045;
          border-radius: 0;
          background: transparent;
          overflow: visible;
          padding-top: 12px;
        }
        .boxDetailPage .boxSectionHeader {
          padding: 0 0 10px;
          border: 0;
          background: transparent;
        }
        .boxDetailPage .boxSectionTitle {
          font-weight: 710;
          letter-spacing: -.012em;
        }
        .boxDetailPage .boxSectionSub {
          font-weight: 480;
          line-height: 1.4;
          color: #a4afa3;
        }
        .boxDetailPage .boxSectionBody { padding: 2px 0 0; }
        .boxDetailPage .topPullImage,
        .boxDetailPage .topPullMissing { border-radius: 4px; }
        .boxDetailPage .boxLedgerFilters {
          padding: 5px 0 8px;
          border-bottom: 1px solid #3d483e;
          gap: 10px;
        }
        .boxDetailPage .boxLedgerFilters button {
          min-height: 30px;
          padding: 6px 1px;
          border: 0;
          border-bottom: 2px solid transparent;
          border-radius: 0;
          background: transparent;
          font-size: 11px;
          color: #a9b7ab;
        }
        .boxDetailPage .boxLedgerFilters button.is-selected {
          color: #ecd8a9;
          border-bottom-color: #c7af77;
          background: transparent;
        }
        .boxDetailPage .boxSort { border-radius: 4px; }
        .boxDetailPage .statusPill {
          background: transparent;
          border: 0;
          border-radius: 0;
          padding: 0;
          font-weight: 640;
        }
        @media (max-width: 760px) {
          .boxFinances { margin-top: 12px; padding-top: 10px; }
          .boxCostRow { grid-template-columns: minmax(0, .85fr) minmax(0, 1.55fr); gap: 8px; }
          .boxCostTotal > strong { font-size: 22px; }
          .boxCostParts { gap: 7px; }
          .boxCostParts > div { padding-left: 8px; }
          .boxCostParts strong { font-size: 13px; }
          .boxCostParts span,
          .boxFinanceMetrics span { font-size: 8px; letter-spacing: .03em; }
          .boxFinances .boxCashOut strong { font-size: 19px; }
          .boxFinances .boxCashOut > div { padding: 9px 8px; }
          .boxFinances .boxCashOut span { font-size: 8px; }
          .boxCashOutHint { font-size: 9px; }
          .boxFinanceMetrics { gap: 6px; }
          .boxFinanceMetrics strong { font-size: 12.5px; }
          .boxFinanceActivity { gap: 3px 12px; font-size: 10px; }
          .boxDetailPage .boxSectionHeader {
            align-items: flex-start;
            gap: 5px;
          }
          .boxDetailPage .boxSection { margin-top: 14px; }
        }
        @media (max-width: 360px) {
          .boxCostRow { grid-template-columns: minmax(0, .84fr) minmax(0, 1.65fr); gap: 4px; }
          .boxCostParts strong { font-size: 11px; }
          .boxCostTotal > strong { font-size: 19px; }
          .boxFinanceMetrics strong { font-size: 11px; }
        }

      `}</style>

      <div className="boxDetailWrap">
        <AnalyticsTabs />
        <Link href="/analytics/boxes" className="vcs-back-link">
          ← Box Portfolio
        </Link>

        {error ? (
          <div className="boxSection" style={{ padding: 10, color: colors.red, fontWeight: 900 }}>
            {error}
          </div>
        ) : !data ? (
          <div className="boxSection" style={{ padding: 10, fontWeight: 900 }}>
            Loading box…
          </div>
        ) : (
          <>
            <h1 className="boxDetailTitle">Box #{data.box.id}</h1>
            <div className="boxDetailProduct">
              {data.box.productName} · {data.box.packsOpened}/{data.box.packsPurchased} packs opened
            </div>

            <section className="boxFinances" aria-label="Box cost and resale estimate">
              <div className="boxFinanceEyebrow">BOX ECONOMICS</div>
              <div className="boxCostRow">
                <div className="boxCostTotal">
                  <span>Total spent</span>
                  <strong>{money(data.box.purchasePriceCents + data.box.gradingFeeCents)}</strong>
                </div>
                <div className="boxCostParts" aria-label="Total cost breakdown">
                  <div>
                    <span>Box purchase</span>
                    <strong>{money(data.box.purchasePriceCents)}</strong>
                  </div>
                  <div>
                    <span>Grading fees paid</span>
                    <strong>{money(data.box.gradingFeeCents)}</strong>
                  </div>
                </div>
              </div>

              <div className="boxCashOut" aria-label="Estimated resale outcome">
                <div className="boxCashOutPrimary">
                  <span>Estimated cash if sold</span>
                  <strong>{money(data.box.estimatedCashPositionCents)}</strong>
                </div>
                <div className="boxCashOutProfit">
                  <span>Estimated net profit</span>
                  <strong className={data.box.estimatedCashProfitCents >= 0 ? "boxCashPositive" : "boxCashNegative"}>
                    {data.box.estimatedCashProfitCents > 0 ? "+" : ""}{money(data.box.estimatedCashProfitCents)}
                  </strong>
                </div>
              </div>
              <p className="boxCashOutHint">
                Includes actual sales and estimated proceeds from remaining cards.
                Profit subtracts box purchase and grading fees.
              </p>

              <div className="boxFinanceMetrics" aria-label="Current financial position">
                <div>
                  <span>Cash earned</span>
                  <strong>{money(data.box.realizedCents)}</strong>
                </div>
                <div>
                  <span>Unsold book value</span>
                  <strong>{money(data.box.remainingInventoryValueCents)}</strong>
                </div>
                <div>
                  <span>Cash to break even</span>
                  <strong>{money(data.box.cashStillNeededCents)}</strong>
                </div>
              </div>
              <div className="boxFinanceActivity" aria-label="Box inventory activity">
                <span><b>{data.box.soldCards}</b> sold</span>
                <span><b>{data.box.listedCards}</b> at auction</span>
                <span><b>{money(data.box.availableValueCents)}</b> available to sell</span>
                {data.box.pendingGradingValueCents > 0 ? (
                  <span><b>{money(data.box.pendingGradingValueCents)}</b> book value in grading</span>
                ) : null}
              </div>
            </section>

            <details className="boxEstimateDetails">
              <summary>Book-value figures &amp; valuation assumptions</summary>
              <div className="boxBookBreakdown" aria-label="Book-value performance">
                <div><span>Book position</span><strong>{money(data.box.totalPositionCents)}</strong></div>
                <div><span>Book profit</span><strong className={data.box.profitCents >= 0 ? "boxCashPositive" : "boxCashNegative"}>
                  {data.box.profitCents > 0 ? "+" : ""}{money(data.box.profitCents)}
                </strong></div>
                <div><span>Book ROI</span><strong className={data.box.profitCents >= 0 ? "boxCashPositive" : "boxCashNegative"}>
                  {pct(data.box.roiPct)}
                </strong></div>
              </div>
              <p>
                Book figures use full VCS card values and aren't guaranteed sale prices.
                The cash estimate uses historical median sale-to-value ratios: about 70%
                through the shop and 83% through auctions. Listed cards use the auction
                rate; unlisted cards use the shop rate.
              </p>
              <div className="boxEstimateScenarios">
                <span>Shop-only remaining <b>{money(data.box.shopOnlyRemainingCents)}</b></span>
                <span>Auction-only remaining <b>{money(data.box.auctionOnlyRemainingCents)}</b></span>
              </div>
              <p>
                Actual sales are counted at the realized amount. Cards awaiting grading
                remain at raw value; revealed grades update their valuation automatically.
                Estimates assume a successful sale and exclude uncertain future costs.
              </p>
            </details>

            <section className="boxSection">
              <div className="boxSectionHeader">
                <div>
                  <div className="boxSectionTitle">Top Pulls</div>
                  <div className="boxSectionSub">Best five cards by raw book value.</div>
                </div>
              </div>

              <div className="boxSectionBody">
                {topPulls.length === 0 ? (
                  <div style={{ color: colors.muted, fontWeight: 850, fontSize: 11.5 }}>
                    Open tracked packs from this box to populate the showcase.
                  </div>
                ) : (
                  <div className="topPullGrid">
                    {topPulls.map((card) => (
                      <Link href={`/cards/${card.id}`} className="topPullCard" key={card.id}>
                        {card.frontImageUrl ? (
                          <img
                            className="topPullImage"
                            src={card.frontImageUrl}
                            alt={`${card.player} #${card.cardNumber}`}
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <div className="topPullMissing">
                            {card.player}
                            <br />#{card.cardNumber}
                          </div>
                        )}

                        <div className="topPullName">
                          {card.player} #{card.cardNumber}
                        </div>
                        <div className="topPullValue">{money(card.bookValueCents)}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="boxSection">
              <div className="boxSectionHeader">
                <div>
                  <div className="boxSectionTitle">Pull Ledger</div>
                  <div className="boxSectionSub">
                    Sales are assigned to the newest eligible box; graded sales require a matching grade.
                  </div>
                </div>

                <select
                  className="boxSort"
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
                >
                  <option value="position">Total Position</option>
                  <option value="value">Total Pull Value</option>
                  <option value="cash">Cash Realized</option>
                  <option value="book">Card Value</option>
                  <option value="qty">Quantity Pulled</option>
                  <option value="held">Unsold From Box</option>
                  <option value="owned">Total Owned</option>
                  <option value="sold">Quantity Sold</option>
                  <option value="graded">Quantity Graded</option>
                  <option value="player">Player A-Z</option>
                  <option value="number">Card #</option>
                  <option value="set">Product Set</option>
                </select>
              </div>

              <div className="boxLedgerFilters" role="group" aria-label="Filter box cards">
                {([
                  ["all", "All pulls"], ["sold", "Sold"], ["listed", "At auction"], ["grading", "Grading"],
                ] as const).map(([value, label]) => (
                  <button type="button" key={value}
                    aria-pressed={rowFilter === value}
                    className={rowFilter === value ? "is-selected" : ""}
                    onClick={() => setRowFilter(value)}>
                    {label}
                    {value === "sold" ? " · " + data.box.soldCards :
                      value === "listed" ? " · " + data.box.listedCards : ""}
                  </button>
                ))}
              </div>

              <div className="boxSectionBody">
                <div className="desktopLedger">
                  <table>
                    <thead>
                      <tr>
                        <th>Card</th>
                        <th>Set</th>
                        <th>Pulled</th>
                        <th>Unsold</th>
                        <th title="All copies owned across VCS, not just this box">Owned overall</th>
                        <th>Sold</th>
                        <th>Graded</th>
                        <th>Cash</th>
                        <th>Total Value</th>
                        <th>Position</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {cards.map((card) => {
                        const meta = statusMeta(card.status);

                        return (
                          <tr key={card.id}>
                            <td>
                              <Link href={`/cards/${card.id}`} className="cardLink">
                                {card.player} #{card.cardNumber}
                              </Link>
                              <div style={{ color: colors.muted, fontSize: 10.5 }}>
                                {subtitle(card) || "—"}
                              </div>
                              <div style={{ marginTop: 3 }}>
                                <span className={`statusPill ${meta.cls}`}>{meta.label}</span>
                                {card.bestGrade ? (
                                  <span className="statusPill graded" style={{ marginLeft: 4 }}>
                                    Best {card.bestGrade}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td>{setLabel(card)}</td>
                            <td>{card.quantityPulled}</td>
                            <td>{card.remainingPulledQuantity}</td>
                            <td>{card.totalOwned}</td>
                            <td>{card.soldQuantity}{card.listedQuantity > 0 ? <div className="boxTableListed">At auction {card.listedQuantity}</div> : null}</td>
                            <td>{card.gradedFromBox}</td>
                            <td style={{ color: card.realizedCents > 0 ? colors.green : colors.text }}>
                              {money(card.realizedCents)}
                            </td>
                            <td>{money(card.totalValueCents)}</td>
                            <td style={{ fontWeight: 1000 }}>{money(card.totalPositionCents)}</td>
                            <td>
                              <div className="ledgerActions">
                                <button
                                  className="ledgerButton"
                                  disabled={card.totalOwned <= 0 || busy !== ""}
                                  onClick={() => getOffer(card.id)}
                                >
                                  Offer
                                </button>
                                <button
                                  className="ledgerButton primary"
                                  disabled={card.rawOwned <= 0 || busy !== ""}
                                  onClick={() => submitToGrading(card.id)}
                                >
                                  Grade
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mobileLedger">
                  {cards.map((card) => {
                    const meta = statusMeta(card.status);

                    return (
                      <div className="mobilePullRow" key={card.id}>
                        <div className="mobilePullTop">
                          <div style={{ minWidth: 0 }}>
                            <Link href={`/cards/${card.id}`} className="cardLink mobilePullName">
                              {card.player} #{card.cardNumber}
                            </Link>
                            <div className="mobilePullSub">
                              {setLabel(card)}
                              {subtitle(card) ? ` · ${subtitle(card)}` : ""}
                            </div>
                          </div>

                          <div className="mobilePosition">{money(card.totalPositionCents)}</div>
                        </div>

                        <div className="mobilePullStrip">
                          <span>From box <strong>{card.quantityPulled}</strong></span>
                          <span>Unsold <strong>{card.remainingPulledQuantity}</strong></span>
                          {card.listedQuantity > 0 ? <span className="boxListed">At auction <strong>{card.listedQuantity}</strong></span> : null}
                          {card.soldQuantity > 0 ? <span className="boxSold">Sold <strong>{card.soldQuantity}</strong></span> : null}
                          {card.gradedFromBox > 0 ? <span>Graded <strong>{card.gradedFromBox}</strong></span> : null}
                          {card.realizedCents > 0 ? <span className="boxSold">Cash <strong>{money(card.realizedCents)}</strong></span> : null}
                        </div>

                        <div className="mobilePullFooter">
                          <div className="mobileStatusLine">
                            {card.soldQuantity > 0 || card.gradedFromBox > 0 || card.listedQuantity > 0 ? (
                              <span className={`statusPill ${meta.cls}`}>{meta.label}</span>
                            ) : null}
                            {card.listedQuantity > 0 ? <span className="boxAuctionTag">Auction reserved · {card.listedQuantity}</span> : null}
                            {card.gradedFromBox > 0 ? (
                              <span className="statusPill graded">
                                Graded {card.gradedFromBox}
                                {card.bestGrade ? ` · Best ${card.bestGrade}` : ""}
                              </span>
                            ) : null}
                          </div>

                          <Link href={`/cards/${card.id}`} className="ledgerButton">
                            Details
                          </Link>

                          <button
                            className="ledgerButton"
                            disabled={card.totalOwned <= 0 || busy !== ""}
                            onClick={() => getOffer(card.id)}
                          >
                            Offer
                          </button>

                          <button
                            className="ledgerButton primary"
                            disabled={card.rawOwned <= 0 || busy !== ""}
                            onClick={() => submitToGrading(card.id)}
                          >
                            Grade
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function MobileMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "green";
}) {
  return (
    <div className="mobilePullMetric">
      <div className="boxLabel">{label}</div>
      <div
        className="mobilePullMetricValue"
        style={{ color: tone === "green" ? colors.green : colors.text }}
      >
        {value}
      </div>
    </div>
  );
}
