// src/app/open-pack/[productId]/open-pack-client.tsx
"use client";

import Link from "next/link";
import { binderHref } from "@/lib/collection/set-view-links";
import SubmitForGradingButton from "@/components/grading/SubmitForGradingButton";
import {
  PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type Card = {
  id: number;
  productSetId: string | null;
  productSetName: string | null;
  productSetOddsPerPack: number | null;
  cardNumber: string;
  player: string;
  team: string | null;
  subset: string | null;
  variant: string | null;
  frontImageUrl: string | null;
  backImageUrl: string | null;
  isInsert: boolean;
  bookValue: number;
  ownedAfter: number;
  collectionAfter?: number;
  auctionAfter?: number;
  gradingAfter?: number;
  rawReadyAfter?: number;

  prestigeTargetLevel: number | null;
  isNeededForNextPrestige: boolean;
  hitNextPrestigeWithThisCard: boolean;
};

type OpenResult = {
  ok: boolean;
  productId: string;
  packImageUrl: string | null;
  packPriceCents: number;
  cardsPerPack: number;
  ripBoxId: number | null;
  cards: Card[];
};

type PackMeta = {
  ok: boolean;
  productId: string;
  displayName: string;
  packImageUrl: string | null;
};

type SummaryAction = "auction" | "offer";
type SummaryActionFeedback = {
  auctions: number;
  gradingSubmitted: number;
  offerActive: boolean;
  message: string;
  error: boolean;
};
type CardMotion = "next" | "prev" | null;
type SwipeCommit = "next" | "prev" | null;

// Optional: serve legacy R2 development URLs through an R2 custom domain.
// Only rewrites R2 development URLs, and only after the new HTTPS origin is
// explicitly configured in Vercel. Card IDs and database URLs stay unchanged.
const r2CdnBase = process.env.NEXT_PUBLIC_R2_CDN_BASE_URL?.trim();

function cardImageUrl(url: string | null): string | null {
  if (!url || !r2CdnBase) return url;

  try {
    const original = new URL(url);
    const cdn = new URL(r2CdnBase);

    if (
      original.protocol !== "https:" ||
      !original.hostname.endsWith(".r2.dev") ||
      cdn.protocol !== "https:" ||
      cdn.hostname.endsWith(".r2.dev") ||
      cdn.pathname !== "/" ||
      cdn.search ||
      cdn.hash
    ) {
      return url;
    }

    return cdn.origin + original.pathname + original.search + original.hash;
  } catch {
    return url;
  }
}

type PointerGesture = {
  pointerId: number | null;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  axis: "horizontal" | "vertical" | null;
  moved: boolean;
};

const RIP_MODE_EVENT = "vcs:rip-mode";

// One dark VCS palette for every pack-rip state; don't mix with old light tokens.
const colors = {
  bg: "#181a19",
  card: "#222622",
  border: "#41483e",
  borderStrong: "#566050",
  text: "#f2eee5",
  subtext: "#b9c1b5",
  accent: "#d7bb7e",
  muted: "#282e27",
  soft: "#222822",
  warnBg: "#383123",
  warnBorder: "#988451",
  errBg: "#352623",
  errBorder: "#89574f",
  okBg: "#283729",
  okBorder: "#5c7357",
  posBg: "#29392b",
  posBorder: "#586e53",
  negBg: "#382825",
  negBorder: "#84574f",
  neutralBg: "#252923",
  neutralBorder: "#444b41",
};

function money(v: number | null | undefined) {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return `$${n.toFixed(2)}`;
}

function centsToDollars(cents: number | null | undefined) {
  const n =
    typeof cents === "number" && Number.isFinite(cents) ? cents : 0;
  return n / 100;
}

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function getInsertLabel(card: Card | null) {
  if (!card?.isInsert) return null;
  return card.productSetName?.trim() || "Insert";
}

function getInsertOddsLabel(card: Card | null) {
  if (!card?.isInsert) return null;

  const odds = card.productSetOddsPerPack;
  if (!odds || odds <= 0) return null;

  return `1:${odds} packs`;
}

function getPrestigeProgressLabel(card: Card | null) {
  if (!card?.isNeededForNextPrestige || !card.prestigeTargetLevel) {
    return null;
  }

  return `Needed for Prestige x${card.prestigeTargetLevel}`;
}

function getPrestigeBannerLabel(card: Card | null) {
  if (!card?.hitNextPrestigeWithThisCard || !card.prestigeTargetLevel) {
    return null;
  }

  return `Prestige x${card.prestigeTargetLevel} complete`;
}

function OrientedCardImage({
  src,
  alt,
  loading = "eager",
  priority = "auto",
}: {
  src: string;
  alt: string;
  loading?: "eager" | "lazy";
  priority?: "high" | "low" | "auto";
}) {
  // Tie load/orientation state to the URL so a newly opened card never
  // momentarily displays the previous card's image.
  const [loadState, setLoadState] = useState<{
    src: string;
    status: "loaded" | "failed";
    isLandscape: boolean;
  } | null>(null);

  const state = loadState?.src === src ? loadState : null;
  const ready = state?.status === "loaded";
  const failed = state?.status === "failed";
  const isLandscape = ready && state.isLandscape;

  return (
    <div className="vcs-rip-image-stage">
      {!ready && (
        <div
          className={cx("vcs-rip-image-placeholder", failed && "is-failed")}
          role={alt ? "status" : undefined}
          aria-label={alt ? (failed ? "Card image unavailable" : "Loading card image") : undefined}
          aria-hidden={!alt}
        >
          <span className="vcs-rip-image-symbol" aria-hidden="true">VCS</span>
          <span>{failed ? "IMAGE UNAVAILABLE" : "LOADING CARD"}</span>
        </div>
      )}
      <img
        src={src}
        alt={alt}
        loading={loading}
        fetchPriority={priority}
        decoding="async"
        draggable={false}
        onLoad={(event) => {
          const image = event.currentTarget;
          setLoadState({
            src,
            status: "loaded",
            isLandscape: image.naturalWidth > image.naturalHeight,
          });
        }}
        onError={() => {
          setLoadState({ src, status: "failed", isLandscape: false });
        }}
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          width: isLandscape ? "140%" : "100%",
          height: isLandscape ? "71.4286%" : "100%",
          objectFit: "contain",
          display: "block",
          background: "transparent",
          opacity: ready ? 1 : 0,
          transform: isLandscape
            ? "translate(-50%, -50%) rotate(90deg)"
            : "translate(-50%, -50%)",
          transformOrigin: "center",
          pointerEvents: "none",
          userSelect: "none",
        }}
      />
    </div>
  );
}

export default function OpenPackClient({
  productId,
}: {
  productId: string;
}) {
  const [loading, setLoading] = useState(false);
  const [metaLoading, setMetaLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [meta, setMeta] = useState<PackMeta | null>(null);
  const [data, setData] = useState<OpenResult | null>(null);
  const [summaryBusy, setSummaryBusy] = useState<{ cardId: number; action: SummaryAction } | null>(null);
  const [summaryFeedback, setSummaryFeedback] = useState<Record<number, SummaryActionFeedback>>({});
  const summaryBusyRef = useRef(false);
  const [gradingCardId, setGradingCardId] = useState<number | null>(null);
  const [gradingAvailable, setGradingAvailable] = useState<number | null>(null);
  const [gradingBookValue, setGradingBookValue] = useState<number | null>(null);
  const [gradingLoading, setGradingLoading] = useState(false);
  const [gradingError, setGradingError] = useState("");
  const [gradingSubmitting, setGradingSubmitting] = useState(false);
  const gradingFetchRef = useRef<AbortController | null>(null);
  useEffect(() => () => gradingFetchRef.current?.abort(), []);

  const [opened, setOpened] = useState(false);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [cardMotion, setCardMotion] = useState<CardMotion>(null);
  const [swipeCommit, setSwipeCommit] = useState<SwipeCommit>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const gestureRef = useRef<PointerGesture>({
    pointerId: null,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0,
    axis: null,
    moved: false,
  });

  const motionTimerRef = useRef<number | null>(null);
  const swipeTimerRef = useRef<number | null>(null);

  const cards = data?.cards ?? [];
  const current = cards[idx] ?? null;
  const prevCard = idx > 0 ? cards[idx - 1] : null;
  const nextCard = idx < cards.length - 1 ? cards[idx + 1] : null;

  const currentInsertLabel = getInsertLabel(current);
  const currentInsertOddsLabel = getInsertOddsLabel(current);
  const currentPrestigeProgressLabel =
    getPrestigeProgressLabel(current);
  const currentPrestigeBannerLabel = getPrestigeBannerLabel(current);

  const canNext = opened && idx < cards.length - 1;
  const canPrev = opened && idx > 0;

  useEffect(() => {
    let cancelled = false;

    async function loadMeta() {
      if (!productId) return;

      setMetaLoading(true);

      try {
        const res = await fetch(
          `/api/open-pack/meta/${encodeURIComponent(productId)}`,
          {
            cache: "no-store",
          }
        );

        const raw = await res.text();
        let j: unknown = {};

        try {
          j = raw ? JSON.parse(raw) : {};
        } catch {
          throw new Error(
            `Meta returned non-JSON (${res.status}): ${raw.slice(0, 140)}`
          );
        }

        const parsed = j as { error?: string };

        if (!res.ok) {
          throw new Error(
            parsed?.error ?? `Failed to load pack meta (${res.status})`
          );
        }

        if (!cancelled) {
          setMeta(j as PackMeta);
        }
      } catch {
        if (!cancelled) {
          setMeta(null);
        }
      } finally {
        if (!cancelled) {
          setMetaLoading(false);
        }
      }
    }

    loadMeta();

    return () => {
      cancelled = true;
    };
  }, [productId]);

  useEffect(() => {
    return () => {
      if (motionTimerRef.current) {
        window.clearTimeout(motionTimerRef.current);
      }
      if (swipeTimerRef.current) {
        window.clearTimeout(swipeTimerRef.current);
      }
    };
  }, []);

  // The entire mobile open-pack route is an immersive rip experience,
  // including the sealed-pack screen before the user taps Open.
  useEffect(() => {
    const activate = () => {
      window.dispatchEvent(
        new CustomEvent(RIP_MODE_EVENT, {
          detail: true,
        })
      );
    };

    activate();
    const t = window.setTimeout(activate, 0);

    return () => {
      window.clearTimeout(t);
      window.dispatchEvent(
        new CustomEvent(RIP_MODE_EVENT, {
          detail: false,
        })
      );
    };
  }, []);

  const titleText = meta?.displayName ?? productId;
  const packImageUrl =
    cardImageUrl(meta?.packImageUrl ?? data?.packImageUrl ?? null);
  const packPrice = centsToDollars(data?.packPriceCents);

  const progressText = useMemo(() => {
    if (!opened || !cards.length) return "";

    const expected = data?.cardsPerPack ?? cards.length;

    return `${idx + 1} / ${cards.length} (expected ${expected})`;
  }, [opened, cards.length, idx, data?.cardsPerPack]);

  const mobileProgressText = useMemo(() => {
    if (!opened || !cards.length) return "";
    return `${idx + 1}/${cards.length}`;
  }, [opened, cards.length, idx]);

  const mismatch = useMemo(() => {
    if (!opened || !data) return false;
    return data.cardsPerPack !== data.cards.length;
  }, [opened, data]);

  const stack = useMemo(() => {
    if (!opened) return [];

    const openedCards = cards.slice(0, idx);
    return openedCards.slice(-4);
  }, [opened, cards, idx]);

  const revealedCards = useMemo(() => {
    if (!opened || !cards.length) return [];
    return cards.slice(0, idx + 1);
  }, [opened, cards, idx]);

  const revealedValue = useMemo(() => {
    return revealedCards.reduce(
      (sum, card) => sum + (card.bookValue ?? 0),
      0
    );
  }, [revealedCards]);

  const packDelta = useMemo(() => {
    return revealedValue - packPrice;
  }, [revealedValue, packPrice]);

  const valueTone = useMemo(() => {
    if (!opened) return "neutral";
    if (packDelta > 0.0001) return "positive";
    if (packDelta < -0.0001) return "negative";
    return "neutral";
  }, [opened, packDelta]);

  function closeGradingPanel() {
    if (gradingSubmitting) return;
    gradingFetchRef.current?.abort();
    setGradingCardId(null);
    setGradingAvailable(null);
    setGradingBookValue(null);
    setGradingLoading(false);
    setGradingError("");
  }

  // The rip-time "Own" count includes copies no longer available.
  // Look up the current raw, unlocked balance before opening the grading form.
  async function openGradingPanel(cardId: number) {
    if (gradingSubmitting || summaryBusyRef.current) return;
    gradingFetchRef.current?.abort();
    const controller = new AbortController();
    gradingFetchRef.current = controller;
    setGradingCardId(cardId);
    setGradingAvailable(null);
    setGradingBookValue(null);
    setGradingLoading(true);
    setGradingError("");
    try {
      const response = await fetch(
        "/api/cards/" + encodeURIComponent(String(cardId)) + "/population",
        { signal: controller.signal, cache: "no-store" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        card?: { bookValue?: number };
        myOwnership?: {
          gradeBreakdown?: Array<{
            grade: number;
            quantity?: number;
            auctionLockedQuantity?: number;
            availableQuantity?: number;
          }>;
        };
      };
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || "Unable to check available raw copies.");
      }
      const raw = payload.myOwnership?.gradeBreakdown?.find(row => row.grade === 0);
      const available = Math.max(0, Math.floor(
        raw?.availableQuantity ??
        Math.max(0, (raw?.quantity ?? 0) - (raw?.auctionLockedQuantity ?? 0))
      ));
      if (!controller.signal.aborted) {
        setGradingAvailable(available);
        setGradingBookValue(
          typeof payload.card?.bookValue === "number" ? payload.card.bookValue : null
        );
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setGradingError(error instanceof Error ? error.message : "Unable to load raw copies.");
      }
    } finally {
      if (!controller.signal.aborted) setGradingLoading(false);
    }
  }

  function handleGradingSubmitted(cardId: number, quantity: number) {
    setSummaryFeedback(previous => ({
      ...previous,
      [cardId]: {
        auctions: previous[cardId]?.auctions ?? 0,
        gradingSubmitted: (previous[cardId]?.gradingSubmitted ?? 0) + quantity,
        offerActive: previous[cardId]?.offerActive ?? false,
        message: "Sent " + quantity + " to grading.",
        error: false,
      },
    }));
    window.dispatchEvent(new Event("vcs:economy-changed"));
    window.dispatchEvent(new Event("vcs:collection-changed"));
    setGradingCardId(null);
    setGradingAvailable(null);
    setGradingBookValue(null);
    setGradingError("");
  }

  function collectionCount(card: Card | null) {
    if (!card) return 0;
    const newlyListed = summaryFeedback[card.id]?.auctions ?? 0;
    return Math.max(0, (card.collectionAfter ?? card.ownedAfter) - newlyListed);
  }

  function auctionCount(card: Card) {
    return (card.auctionAfter ?? 0) + (summaryFeedback[card.id]?.auctions ?? 0);
  }

  function gradingCount(card: Card) {
    return (card.gradingAfter ?? 0) + (summaryFeedback[card.id]?.gradingSubmitted ?? 0);
  }

  // Work directly on the result screen without navigating away from this pack.
  async function runSummaryAction(cardId: number, action: SummaryAction) {
    if (summaryBusyRef.current || gradingSubmitting) return;
    closeGradingPanel();
    summaryBusyRef.current = true;
    setSummaryBusy({ cardId, action });
    try {
      const response = await fetch(
        action === "auction" ? "/api/auctions/create" : "/api/shop/singles/offers",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action === "auction" ? { cardId, grade: 0 } : { cardId }),
        }
      );
      const result = (await response.json().catch(() => ({}))) as { error?: string; reused?: boolean };
      if (!response.ok) {
        throw new Error(result.error || (action === "auction" ? "Auction creation failed." : "Offer request failed."));
      }
      setSummaryFeedback((previous) => {
        const existing = previous[cardId];
        const auctions = (existing?.auctions ?? 0) + (action === "auction" ? 1 : 0);
        return {
          ...previous,
          [cardId]: {
            auctions,
            gradingSubmitted: existing?.gradingSubmitted ?? 0,
            offerActive: action === "offer" ? true : (existing?.offerActive ?? false),
            message: action === "auction"
              ? "Auction created. One raw copy is reserved."
              : result.reused ? "Shop offer already active." : "Shop offer requested.",
            error: false,
          },
        };
      });
      window.dispatchEvent(new CustomEvent("vcs:economy-changed"));
    } catch (error) {
      setSummaryFeedback((previous) => ({
        ...previous,
        [cardId]: {
          auctions: previous[cardId]?.auctions ?? 0,
          gradingSubmitted: previous[cardId]?.gradingSubmitted ?? 0,
          offerActive: previous[cardId]?.offerActive ?? false,
          message: error instanceof Error ? error.message : "Action failed.",
          error: true,
        },
      }));
    } finally {
      summaryBusyRef.current = false;
      setSummaryBusy(null);
    }
  }

  async function openPack() {
    if (gradingSubmitting || summaryBusyRef.current) return;
    gradingFetchRef.current?.abort();
    setGradingCardId(null);
    setGradingAvailable(null);
    setGradingBookValue(null);
    setGradingLoading(false);
    setGradingError("");
    setLoading(true);
    setError(null);
    setData(null);
    setSummaryFeedback({});
    setSummaryBusy(null);
    setOpened(false);
    setIdx(0);
    setFlipped(false);
    setDragX(0);
    setIsDragging(false);
    setCardMotion(null);
    setSwipeCommit(null);

    try {
      const res = await fetch("/api/rip/open", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ productId }),
      });

      const raw = await res.text();
      let j: unknown = {};

      try {
        j = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(
          `Open returned non-JSON (${res.status}): ${raw.slice(0, 140)}`
        );
      }

      const parsed = j as { error?: string };

      if (!res.ok) {
        throw new Error(
          parsed?.error ?? `Open failed (${res.status})`
        );
      }

      const result = j as OpenResult;

      setData({
        ...result,
        packImageUrl: cardImageUrl(result.packImageUrl),
        cards: result.cards.map((card) => ({
          ...card,
          frontImageUrl: cardImageUrl(card.frontImageUrl),
          backImageUrl: cardImageUrl(card.backImageUrl),
        })),
      });
      setOpened(true);
      setCardMotion("next");

      setTimeout(() => {
        containerRef.current?.focus();
        window.scrollTo({ top: 0, behavior: "auto" });
      }, 0);

      motionTimerRef.current = window.setTimeout(() => {
        setCardMotion(null);
      }, 320);
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err?.message ?? "Open pack failed");
    } finally {
      setLoading(false);
    }
  }

  function triggerMotion(direction: Exclude<CardMotion, null>) {
    if (motionTimerRef.current) {
      window.clearTimeout(motionTimerRef.current);
    }

    setCardMotion(direction);

    motionTimerRef.current = window.setTimeout(() => {
      setCardMotion(null);
    }, 320);
  }

  function next() {
    if (!canNext || swipeCommit) return;

    setFlipped(false);
    setDragX(0);
    setIsDragging(false);
    triggerMotion("next");

    setIdx((v) => Math.min(v + 1, cards.length - 1));
  }

  function prev() {
    if (!canPrev || swipeCommit) return;

    setFlipped(false);
    setDragX(0);
    setIsDragging(false);
    triggerMotion("prev");

    setIdx((v) => Math.max(v - 1, 0));
  }

  function resetGesture() {
    gestureRef.current = {
      pointerId: null,
      startX: 0,
      startY: 0,
      dx: 0,
      dy: 0,
      axis: null,
      moved: false,
    };

    if (!swipeCommit) {
      setDragX(0);
      setIsDragging(false);
    }
  }

  function commitSwipe(direction: Exclude<SwipeCommit, null>) {
    if (swipeCommit) return;
    if (direction === "next" && !canNext) return;
    if (direction === "prev" && !canPrev) return;


    if (motionTimerRef.current) {
      window.clearTimeout(motionTimerRef.current);
    }
    if (swipeTimerRef.current) {
      window.clearTimeout(swipeTimerRef.current);
    }

    setFlipped(false);
    setCardMotion(null);
    setIsDragging(false);
    setSwipeCommit(direction);

    const viewportWidth =
      typeof window !== "undefined" ? window.innerWidth : 390;
    const exitX =
      direction === "next"
        ? -Math.max(viewportWidth * 1.08, 430)
        : Math.max(viewportWidth * 1.08, 430);

    setDragX(exitX);

    swipeTimerRef.current = window.setTimeout(() => {
      setIdx((v) =>
        direction === "next"
          ? Math.min(v + 1, cards.length - 1)
          : Math.max(v - 1, 0)
      );
      setDragX(0);
      setSwipeCommit(null);
      setIsDragging(false);
    }, 185);
  }

  function handleCardPointerDown(
    e: ReactPointerEvent<HTMLDivElement>
  ) {
    if (!opened || !current || swipeCommit) return;

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      axis: null,
      moved: false,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is a convenience, not a requirement.
    }
  }

  function handleCardPointerMove(
    e: ReactPointerEvent<HTMLDivElement>
  ) {
    const gesture = gestureRef.current;

    if (gesture.pointerId !== e.pointerId || swipeCommit) return;

    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;

    gesture.dx = dx;
    gesture.dy = dy;

    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (!gesture.axis && (absX > 8 || absY > 8)) {
      if (absX > absY * 1.15) {
        gesture.axis = "horizontal";
        gesture.moved = true;
        setIsDragging(true);
      } else if (absY > absX) {
        gesture.axis = "vertical";
      }
    }

    if (gesture.axis !== "horizontal") return;

    e.preventDefault();

    let visualDx = dx;

    if (dx > 0 && !canPrev) {
      visualDx *= 0.2;
    }

    if (dx < 0 && !canNext) {
      visualDx *= 0.2;
    }

    const viewportWidth =
      typeof window !== "undefined" ? window.innerWidth : 390;
    const isMobileViewport = viewportWidth <= 560;
    const maxDrag = isMobileViewport
      ? Math.max(viewportWidth * 0.92, 330)
      : 105;

    setDragX(clamp(visualDx, -maxDrag, maxDrag));
  }

  function finishCardGesture(
    e: ReactPointerEvent<HTMLDivElement>,
    cancelled = false
  ) {
    const gesture = gestureRef.current;

    if (gesture.pointerId !== e.pointerId || swipeCommit) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released.
    }

    const absX = Math.abs(gesture.dx);
    const absY = Math.abs(gesture.dy);

    if (
      !cancelled &&
      gesture.axis === "horizontal" &&
      absX >= 52 &&
      absX > absY
    ) {
      const isMobileViewport =
        typeof window !== "undefined" && window.innerWidth <= 560;

      if (gesture.dx < 0 && canNext) {
        if (isMobileViewport) {
          commitSwipe("next");
          gestureRef.current.pointerId = null;
        } else {
          next();
          resetGesture();
        }
        return;
      }

      if (gesture.dx > 0 && canPrev) {
        if (isMobileViewport) {
          commitSwipe("prev");
          gestureRef.current.pointerId = null;
        } else {
          prev();
          resetGesture();
        }
        return;
      }
    }

    const shouldFlip =
      !cancelled &&
      gesture.axis !== "vertical" &&
      absX < 10 &&
      absY < 10;

    resetGesture();

    if (shouldFlip) {
      setFlipped((x) => !x);
    }
  }

  function handleCardPointerUp(
    e: ReactPointerEvent<HTMLDivElement>
  ) {
    finishCardGesture(e, false);
  }

  function handleCardPointerCancel(
    e: ReactPointerEvent<HTMLDivElement>
  ) {
    finishCardGesture(e, true);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!opened) return;

      if (e.code === "Space") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowRight") {
        next();
      } else if (e.key === "ArrowLeft") {
        prev();
      } else if (e.key.toLowerCase() === "f") {
        setFlipped((x) => !x);
      }
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [opened, cards.length, idx, canNext, canPrev, swipeCommit]);

  const cardFront = current?.frontImageUrl ?? null;
  const cardBack = current?.backImageUrl ?? null;

  const cardTitle = useMemo(() => {
    if (!current) return "—";
    return `#${current.cardNumber} — ${current.player}`;
  }, [current]);

  const subline = useMemo(() => {
    if (!current) return "—";

    const parts = [
      current.team ?? "—",
      current.isInsert && current.productSetName
        ? `• ${current.productSetName}`
        : "",
      current.subset ? `• ${current.subset}` : "",
      current.variant ? `• ${current.variant}` : "",
    ].filter(Boolean);

    return parts.join(" ").replace(/\s+/g, " ").trim();
  }, [current]);

  const isDone = opened && !canNext;

  const currentHasPrestigeProgress = Boolean(
    current?.isNeededForNextPrestige
  );

  const currentHitPrestige = Boolean(
    current?.hitNextPrestigeWithThisCard
  );

  const currentIsSpecial = Boolean(
    current?.isInsert ||
      current?.isNeededForNextPrestige ||
      current?.hitNextPrestigeWithThisCard
  );

  const dragRotation = dragX * 0.018;

  const underCard = useMemo(() => {
    if (!opened) return null;

    if (swipeCommit === "prev") return prevCard;
    if (swipeCommit === "next") return nextCard;

    if (dragX > 8 && prevCard) return prevCard;
    if (dragX < -8 && nextCard) return nextCard;

    return nextCard ?? prevCard;
  }, [opened, swipeCommit, dragX, prevCard, nextCard]);

  const underProgress = useMemo(() => {
    if (swipeCommit) return 1;
    return clamp(Math.abs(dragX) / 180, 0, 1);
  }, [dragX, swipeCommit]);

  const underScale = 0.985 + underProgress * 0.015;
  const underTranslateY = 4 - underProgress * 4;

  return (
    <main
      className={cx(
        "vcs-pack-root",
        opened && "is-opened",
        isDone && "is-done",
        loading && "is-opening",
        currentHasPrestigeProgress && "has-prestige-need",
        currentHitPrestige && "has-prestige-hit",
        isDone && "is-summary-open"
      )}
    >
      <style jsx global>{`
        .vcs-pack-root {
          background:
            radial-gradient(
              circle at 50% 12%,
              rgba(184, 146, 59, 0.055),
              transparent 34%
            ),
            ${colors.bg};
          min-height: calc(100vh - 80px);
          padding: 18px;
          color: ${colors.text};
          font-family:
            system-ui,
            -apple-system,
            BlinkMacSystemFont,
            "Segoe UI",
            sans-serif;
        }

        .vcs-pack-root *,
        .vcs-pack-root *::before,
        .vcs-pack-root *::after {
          box-sizing: border-box;
        }

        .vcs-pack-wrap {
          max-width: 1160px;
          margin: 0 auto;
        }

        .vcs-pack-hero {
          background: #20251f;
          border: 1px solid ${colors.border};
          border-radius: 10px;
          padding: 14px 17px;
          box-shadow: none;
          display: flex;
          gap: 12px;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
        }

        .vcs-pack-title {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 260px;
        }

        .vcs-pack-title h1 {
          margin: 0;
          font-size: clamp(18px, 2.1vw, 23px);
          font-weight: 650;
          line-height: 1.18;
          letter-spacing: -0.025em;
          color: #f2eee5;
        }

        .vcs-pack-title .sub {
          color: #bdc4b9;
          font-size: 12px;
          line-height: 1.45;
          font-weight: 450;
        }

        .vcs-pack-actions {
          display: flex;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
        }

        .btn {
          border: 1px solid ${colors.border};
          background: ${colors.muted};
          color: ${colors.text};
          border-radius: 7px;
          padding: 9px 12px;
          font-weight: 620;
          font-size: 12px;
          min-height: 40px;
          cursor: pointer;
          transition:
            transform 120ms ease,
            box-shadow 120ms ease,
            opacity 120ms ease,
            background 120ms ease;
          box-shadow: 0 1px 0 rgba(0, 0, 0, 0.03);
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          user-select: none;
          -webkit-tap-highlight-color: transparent;
        }

        .btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.06);
        }

        .btn:active {
          transform: translateY(0);
          box-shadow: 0 1px 0 rgba(0, 0, 0, 0.03);
        }

        .btn.primary {
          background: ${colors.accent};
          border-color: rgba(0, 0, 0, 0.08);
          color: #222620;
          box-shadow: none;
        }

        .btn.primary:hover {
          box-shadow: 0 16px 34px rgba(47, 111, 237, 0.26);
        }

        .btn.ghost {
          background: transparent;
        }

        .btn:disabled {
          opacity: 0.42;
          cursor: not-allowed;
          transform: none;
          box-shadow: 0 1px 0 rgba(0, 0, 0, 0.03);
        }

        .pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 10px;
          border-radius: 7px;
          border: 1px solid #505849;
          background: #282c25;
          font-weight: 620;
          font-size: 12px;
          color: #e6e1d4;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }

        .hint {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          color: #b9c1b5;
          font-size: 12px;
          line-height: 1.5;
          font-weight: 450;
        }

        .hint kbd {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 22px;
          min-height: 22px;
          border: 1px solid #646d5e;
          background: #30362f;
          border-bottom-width: 2px;
          border-radius: 5px;
          padding: 2px 6px;
          font-family: inherit;
          font-size: 11px;
          line-height: 1.2;
          font-weight: 650;
          color: #f2eee5;
          box-shadow: 0 1px 0 #131813;
        }

        .vcs-pack-stage {
          margin-top: 12px;
          background: #1c201c;
          border: 1px solid #424a40;
          border-radius: 12px;
          padding: 14px;
          box-shadow: 0 16px 38px rgba(0, 0, 0, .13);
        }

        .preopen-shell {
          display: grid;
          gap: 12px;
        }

        .preopen-body {
          display: flex;
          gap: 14px;
          align-items: center;
          flex-wrap: wrap;
        }

        .preopen-pack-panel {
          width: 300px;
        }

        .preopen-ready-panel {
          flex: 1 1 260px;
        }

        .preopen-copy {
          color: ${colors.subtext};
          font-size: 13px;
          font-weight: 750;
          line-height: 1.45;
        }

        .alert {
          border-radius: 14px;
          padding: 12px;
          border: 1px solid;
          font-weight: 850;
          font-size: 13px;
        }

        .alert.err {
          background: ${colors.errBg};
          border-color: ${colors.errBorder};
        }

        .alert.warn {
          background: ${colors.warnBg};
          border-color: ${colors.warnBorder};
        }

        .open-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, .90fr) minmax(0, .85fr);
          gap: 14px;
          align-items: start;
        }

        .panel {
          border: 1px solid #424a40;
          background: #222622;
          border-radius: 10px;
          padding: 12px;
        }

        .panel-title {
          font-size: 12px;
          line-height: 1.35;
          color: #bfc6ba;
          font-weight: 600;
          letter-spacing: 0.01em;
          margin-bottom: 10px;
        }

        .value-box {
          border-radius: 16px;
          border: 1px solid ${colors.neutralBorder};
          background: ${colors.neutralBg};
          padding: 12px;
          margin-bottom: 12px;
        }

        .value-box.positive {
          background: ${colors.posBg};
          border-color: ${colors.posBorder};
        }

        .value-box.negative {
          background: ${colors.negBg};
          border-color: ${colors.negBorder};
        }

        .value-box.neutral {
          background: ${colors.neutralBg};
          border-color: ${colors.neutralBorder};
        }

        .value-grid {
          display: grid;
          gap: 6px;
        }

        .value-head {
          font-size: 12px;
          font-weight: 550;
          color: #bfc6b9;
        }

        .value-main {
          font-size: 23px;
          font-weight: 680;
          letter-spacing: -0.025em;
          color: #f3eee3;
          font-variant-numeric: tabular-nums;
        }

        .value-sub {
          font-size: 12px;
          font-weight: 500;
          color: #c5c9bf;
        }

        .value-positive {
          color: #1e7a35;
        }

        .value-negative {
          color: #b42318;
        }

        .value-neutral {
          color: ${colors.text};
        }

        .mobile-rip-hud {
          display: none;
        }

        .mobile-current-meta {
          display: none;
        }

        .mobile-summary-actions {
          display: none;
        }

        .mobile-swipe-hint {
          display: none;
        }

        .card-presentation {
          position: relative;
          isolation: isolate;
        }

        .card-presentation::before {
          content: "";
          position: absolute;
          z-index: -2;
          left: 8%;
          right: 8%;
          bottom: -14px;
          height: 46px;
          border-radius: 50%;
          background: rgba(36, 31, 24, 0.17);
          filter: blur(20px);
          opacity: 0.55;
          transform: scaleX(0.92);
          pointer-events: none;
        }

        .card-presentation::after {
          content: "";
          position: absolute;
          z-index: -3;
          inset: 5% 7% 0;
          border-radius: 40%;
          background:
            radial-gradient(
              circle at 50% 42%,
              rgba(255, 255, 255, 0.95),
              rgba(255, 255, 255, 0.42) 46%,
              transparent 74%
            );
          pointer-events: none;
        }

        .flip-wrap {
          width: 100%;
          max-width: 420px;
          margin: 0 auto;
          cursor: pointer;
          user-select: none;
          -webkit-user-select: none;
          touch-action: pan-y;
          -webkit-tap-highlight-color: transparent;
          position: relative;
        }

        .flip-scene {
          position: relative;
          width: 100%;
          aspect-ratio: 2.5 / 3.5;
        }

        .under-card-shell {
          display: none;
          position: absolute;
          inset: 0;
          z-index: 0;
          pointer-events: none;
          will-change: transform;
          transform-origin: 50% 78%;
          transition:
            transform 130ms ease,
            opacity 130ms ease;
        }

        .under-card {
          position: absolute;
          inset: 0;
          overflow: hidden;
          border-radius: 17px;
          background: #171d18;
          box-shadow:
            0 18px 34px rgba(38, 31, 22, 0.12),
            0 4px 10px rgba(38, 31, 22, 0.08);
        }

        .under-card img {
          width: 100%;
          height: 100%;
          display: block;
          object-fit: contain;
          background: #171d18;
        }

        .under-card::after {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          box-shadow: inset 0 0 0 1px rgba(39, 33, 24, 0.12);
          pointer-events: none;
        }

        .card-drag-shell {
          position: absolute;
          inset: 0;
          z-index: 2;
          will-change: transform;
          transform-origin: 50% 82%;
        }

        .card-drag-shell.dragging {
          transition: none;
        }

        .card-drag-shell.committing {
          transition:
            transform 185ms cubic-bezier(0.35, 0.72, 0.22, 1),
            opacity 185ms ease;
          opacity: 0.94;
        }

        .card-drag-shell:not(.dragging):not(.committing) {
          transition:
            transform 220ms cubic-bezier(0.22, 0.8, 0.28, 1),
            opacity 180ms ease;
        }

        .card-drag-shell.motion-next {
          animation: cardArriveNext 280ms
            cubic-bezier(0.19, 0.75, 0.24, 1);
        }

        .card-drag-shell.motion-prev {
          animation: cardArrivePrev 280ms
            cubic-bezier(0.19, 0.75, 0.24, 1);
        }

        .flip-celebration {
          position: absolute;
          inset: -14px;
          border-radius: 26px;
          pointer-events: none;
          opacity: 0;
          transition: opacity 180ms ease;
        }

        .flip-celebration.active {
          opacity: 1;
          background:
            radial-gradient(
              circle at 50% 50%,
              rgba(255, 219, 77, 0.28) 0%,
              rgba(255, 219, 77, 0.14) 35%,
              rgba(255, 219, 77, 0.05) 58%,
              rgba(255, 219, 77, 0) 74%
            ),
            radial-gradient(
              circle at 50% 50%,
              rgba(255, 170, 0, 0.18) 0%,
              rgba(255, 170, 0, 0.06) 42%,
              rgba(255, 170, 0, 0) 70%
            );
          filter: blur(6px);
          animation: prestigePulse 1.8s ease-in-out infinite;
        }

        .insert-aura {
          position: absolute;
          inset: -9px;
          border-radius: 24px;
          opacity: 0;
          pointer-events: none;
          transition: opacity 180ms ease;
          z-index: -1;
        }

        .insert-aura.active {
          opacity: 1;
          background:
            radial-gradient(
              circle at 28% 18%,
              rgba(71, 119, 210, 0.12),
              transparent 45%
            ),
            radial-gradient(
              circle at 75% 82%,
              rgba(184, 146, 59, 0.12),
              transparent 48%
            );
          filter: blur(8px);
        }

        .flip-banner {
          position: absolute;
          top: -12px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 5;
          background: linear-gradient(
            135deg,
            #ffe082 0%,
            #ffca28 45%,
            #f59e0b 100%
          );
          color: #3b2a00;
          border: 1px solid rgba(120, 81, 0, 0.2);
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 12px;
          font-weight: 950;
          letter-spacing: 0.2px;
          box-shadow: 0 12px 28px rgba(245, 158, 11, 0.28);
          white-space: nowrap;
        }

        .flip-card {
          position: absolute;
          inset: 0;
          border-radius: 17px;
          background: ${colors.muted};
          box-shadow:
            0 28px 52px rgba(38, 31, 22, 0.17),
            0 8px 16px rgba(38, 31, 22, 0.12),
            0 2px 4px rgba(38, 31, 22, 0.08);
          overflow: hidden;
          transform: translateZ(0);
        }

        .flip-card::after {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          box-shadow: inset 0 0 0 1px rgba(39, 33, 24, 0.12);
          pointer-events: none;
          z-index: 4;
        }

        .flip-card.prestige-hit {
          box-shadow:
            0 0 0 2px rgba(255, 209, 102, 0.52),
            0 30px 58px rgba(116, 77, 11, 0.22),
            0 10px 20px rgba(245, 158, 11, 0.17);
        }

        .face {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          background: #171d18;
          opacity: 0;
          transition:
            opacity 185ms ease,
            transform 185ms ease;
          transform: scale(0.995);
        }

        .flip-card .face.front {
          opacity: 1;
          transform: scale(1);
        }

        .flip-card.is-flipped .face.front {
          opacity: 0;
          transform: scale(0.992);
        }

        .flip-card.is-flipped .face.back {
          opacity: 1;
          transform: scale(1);
        }

        .face img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          background: #171d18;
          pointer-events: none;
          user-select: none;
          -webkit-user-drag: none;
        }

        /* The card face is never blank while an R2 image is in flight. */
        .vcs-rip-image-stage {
          position: absolute;
          inset: 0;
          overflow: hidden;
          background: #20241f;
        }

        .vcs-rip-image-placeholder {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-direction: column;
          gap: 8px;
          background:
            linear-gradient(110deg, transparent 25%, rgba(255,255,255,.07) 45%, transparent 65%),
            radial-gradient(circle at 50% 25%, #414735, #1d211e 72%);
          background-size: 240% 100%, 100% 100%;
          animation: vcs-image-glint 2.2s ease-in-out infinite;
          color: #c3c7b6;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: .12em;
          text-align: center;
          pointer-events: none;
        }

        .vcs-rip-image-placeholder.is-failed {
          animation: none;
          background: #232723;
          color: #f1b9a4;
        }

        .vcs-rip-image-symbol {
          display: grid;
          place-items: center;
          width: 48px;
          height: 48px;
          border: 1px solid rgba(222, 201, 134, .4);
          border-radius: 7px;
          color: #d8c68f;
          font-size: 14px;
          font-weight: 950;
          letter-spacing: -.06em;
        }

        @keyframes vcs-image-glint {
          0% { background-position: 130% 0, 0 0; }
          100% { background-position: -130% 0, 0 0; }
        }

        @media (prefers-reduced-motion: reduce) {
          .vcs-rip-image-placeholder { animation: none; }
        }

        .img-missing {
          height: 100%;
          width: 100%;
          display: grid;
          place-items: center;
          color: ${colors.subtext};
          font-weight: 900;
          font-size: 12px;
          text-align: center;
          padding: 14px;
          background: ${colors.soft};
        }

        .controls-row {
          display: flex;
          gap: 10px;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          margin-bottom: 12px;
        }

        .controls-left {
          display: flex;
          gap: 10px;
          align-items: center;
          flex-wrap: wrap;
        }

        .nav-buttons {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
        }

        .stat-title {
          font-size: clamp(17px, 1.7vw, 21px);
          font-weight: 650;
          letter-spacing: -0.02em;
          line-height: 1.22;
          margin: 0;
          color: #f2eee5;
        }

        .stat-sub {
          margin-top: 6px;
          color: #bdc4b8;
          font-size: 12px;
          font-weight: 500;
          line-height: 1.4;
        }

        .kv {
          display: grid;
          gap: 10px;
          margin-top: 13px;
          font-size: 12px;
          font-weight: 500;
          color: #e4e8df;
        }

        .kv b {
          font-weight: 640;
          color: #f2eee5;
        }

        .kv-type-line {
          display: grid;
          gap: 4px;
          padding-bottom: 10px;
          border-bottom: 1px solid #434b40;
        }

        .kv-label {
          display: block;
          color: #b8c1b5;
          font-size: 10px;
          font-weight: 620;
          letter-spacing: .07em;
          line-height: 1.3;
        }

        .kv-type-value {
          font-size: 13px;
          line-height: 1.45;
          font-weight: 570;
          color: #edece4;
          overflow-wrap: anywhere;
        }

        .kv-owned-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
        }

        .kv-owned-grid > div {
          display: grid;
          align-content: start;
          gap: 5px;
          padding: 11px 10px;
          background: #2a3029;
          border: 1px solid #454f43;
          border-radius: 7px;
        }

        .kv-owned-grid strong {
          font-size: clamp(15px, 1.55vw, 19px);
          font-weight: 660;
          line-height: 1.18;
          letter-spacing: -.015em;
          color: #f2eee5;
          font-variant-numeric: tabular-nums;
        }

        .prestige-progress-box {
          margin-top: 12px;
          border-radius: 8px;
          border: 1px solid #657659;
          background: #293428;
          padding: 12px;
        }

        .prestige-progress-box.hit {
          border-color: #aa8f54;
          background: linear-gradient(130deg, #3e3726, #302d23);
          box-shadow: 0 5px 17px rgba(0, 0, 0, .14);
        }

        .prestige-progress-title {
          font-size: 12px;
          font-weight: 650;
          color: #e5d3a1;
          margin-bottom: 4px;
          text-transform: uppercase;
          letter-spacing: 0.35px;
        }

        .prestige-progress-main {
          font-size: 15px;
          font-weight: 680;
          color: #f2eee5;
          line-height: 1.35;
        }

        .prestige-progress-sub {
          margin-top: 4px;
          font-size: 12px;
          font-weight: 500;
          color: #c5cbbc;
          line-height: 1.4;
        }

        .pack-art {
          margin-top: 12px;
          display: grid;
          gap: 8px;
        }

        .pack-img {
          display: block;
          width: 220px;
          max-width: 100%;
          height: auto;
          object-fit: contain;
          padding: 9px;
          border: 1px solid #50594b;
          border-radius: 8px;
          background: #272e27;
        }

        .stack-mini {
          display: grid;
          gap: 10px;
        }

        .stack-top {
          display: grid;
          place-items: center;
          min-height: 104px;
          border: 1px solid #465046;
          border-radius: 8px;
          overflow: hidden;
          background: #181e19;
          box-shadow: inset 0 2px 8px rgba(0,0,0,.16);
        }

        .stack-top img {
          width: 100%;
          max-height: 340px;
          height: auto;
          display: block;
          background: #181e19;
          object-fit: contain;
        }

        .stack-placeholder {
          display: grid;
          place-items: center;
          gap: 7px;
          min-height: 104px;
          width: 100%;
          padding: 16px 12px;
          color: #b9c3b6;
          font-weight: 520;
          font-size: 12px;
          line-height: 1.4;
          background: #1a211b;
          text-align: center;
        }

        .stack-empty-icon {
          display: grid;
          place-items: center;
          width: 34px;
          height: 34px;
          border: 1px solid #566454;
          border-radius: 7px;
          color: #d7bb7e;
          background: #283128;
          font-size: 19px;
          line-height: 1;
        }

        .stack-fan {
          position: relative;
          height: 92px;
        }

        .stack-chip {
          position: absolute;
          width: 122px;
          height: 76px;
          border-radius: 12px;
          border: 1px solid ${colors.border};
          background: #293028;
          display: grid;
          place-items: center;
          color: #c9d1c6;
          font-weight: 550;
          font-size: 11px;
          box-shadow: 0 5px 13px rgba(0, 0, 0, 0.14);
        }

        .summary {
          margin-top: 16px;
          border-radius: 20px;
          border: 1px solid #d9e8dc;
          background:
            linear-gradient(
              180deg,
              rgba(249, 255, 250, 0.98),
              rgba(242, 250, 244, 0.98)
            );
          padding: 18px;
          box-shadow: 0 14px 34px rgba(40, 72, 49, 0.065);
        }

        .summary-heading-row {
          display: flex;
          align-items: start;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .summary-eyebrow {
          font-size: 10px;
          line-height: 1;
          font-weight: 950;
          color: #39714a;
          letter-spacing: 0.12em;
          text-transform: uppercase;
        }

        .summary h3 {
          margin: 5px 0 0;
          font-size: 22px;
          line-height: 1.15;
          font-weight: 670;
          letter-spacing: -0.025em;
        }

        .summary-count {
          margin-top: 5px;
          color: ${colors.subtext};
          font-size: 12px;
          line-height: 1.5;
          font-weight: 500;
        }

        .summary-totals {
          display: flex;
          gap: 12px;
          align-items: center;
          flex-wrap: wrap;
          padding: 8px 11px;
          border-radius: 999px;
          background: #293029;
          border: 1px solid #485247;
          font-size: 12px;
          font-weight: 850;
        }

        .summary-total-item {
          display: flex;
          gap: 4px;
          align-items: baseline;
          white-space: nowrap;
        }

        .summary-total-label {
          color: ${colors.subtext};
          font-size: 10px;
          font-weight: 850;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .summary-total-value {
          font-weight: 1000;
          color: ${colors.text};
        }

        .summary-total-value.positive {
          color: #1e7a35;
        }

        .summary-total-value.negative {
          color: #a73b2f;
        }

        /* Summary actions sit beside the row link, not inside it. */
        .summary-card-item { position: relative; min-width: 0; }
        .summary-card-item:has(.summary-card-menu[open]) { z-index: 30; }
        .summary-card-item .summary-card-value { padding-bottom: 24px; }
        .summary-card-menu {
          position: absolute;
          right: 12px;
          top: 58px;
          z-index: 5;
        }
        .summary-card-menu[open] { z-index: 31; }
        .summary-card-menu > summary {
          list-style: none;
          cursor: pointer;
          display: grid;
          place-items: center;
          width: 36px;
          height: 32px;
          border: 1px solid transparent;
          border-radius: 7px;
          background: transparent;
          color: #d7bb7e;
          font-size: 18px;
          font-weight: 850;
          line-height: 1;
          user-select: none;
        }
        .summary-card-menu > summary::-webkit-details-marker { display: none; }
        .summary-card-menu > summary:hover,
        .summary-card-menu[open] > summary,
        .summary-card-menu > summary:focus-visible {
          background: #343c33;
          border-color: #526050;
          outline-offset: 2px;
        }
        .summary-card-menu-options {
          position: absolute;
          right: 0;
          top: calc(100% + 4px);
          min-width: 190px;
          padding: 5px;
          border-radius: 10px;
          border: 1px solid #546050;
          background: #283028;
          box-shadow: 0 12px 28px rgba(0, 0, 0, .48);
          display: grid;
          z-index: 32;
        }
        .summary-card-menu.align-up .summary-card-menu-options {
          top: auto;
          bottom: calc(100% + 4px);
        }
        .summary-card-menu-options a,
        .summary-card-menu-options button {
          display: block;
          box-sizing: border-box;
          width: 100%;
          padding: 12px 10px;
          min-height: 42px;
          border: 0;
          border-radius: 6px;
          background: transparent;
          color: #f1eee5;
          font: inherit;
          font-size: 13px;
          font-weight: 600;
          text-align: left;
          text-decoration: none;
          cursor: pointer;
        }
        .summary-card-menu-options a:hover,
        .summary-card-menu-options button:not(:disabled):hover,
        .summary-card-menu-options a:focus-visible,
        .summary-card-menu-options button:focus-visible { background: #3b4639; }
        .summary-card-menu-options button:disabled {
          opacity: .50;
          cursor: not-allowed;
        }
        .summary-card-feedback {
          margin: 5px 4px 0;
          padding: 0 6px;
          font-size: 11px;
          font-weight: 650;
          color: #b6d8ad;
        }
        .summary-card-feedback.error { color: #f0b3a4; }
        .summary-card-presence {
          margin-top: 4px;
          color: #d4bd86;
          font-size: 10px;
          font-weight: 650;
          line-height: 1.25;
        }
        .summary-grading-panel {
          margin: 7px 0 10px;
          padding: 10px;
          background: #1e241f;
          color: #eeeae1;
          border: 1px solid #52604e;
          border-radius: 10px;
        }
        .summary-grading-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 9px;
          margin-bottom: 9px;
        }
        .summary-grading-top strong {
          font-size: 12px;
          color: #e6d3a4;
          line-height: 1.4;
        }
        .summary-grading-close,
        .summary-grading-retry {
          min-height: 36px;
          padding: 6px 11px;
          border-radius: 7px;
          border: 1px solid #55614f;
          background: #30382e;
          color: #f1eee6;
          font: inherit;
          font-size: 12px;
          cursor: pointer;
        }
        .summary-grading-close:disabled { opacity: .5; cursor: not-allowed; }
        .summary-grading-status {
          margin: 4px 0;
          color: #d4d7ca;
          font-size: 12px;
          line-height: 1.5;
        }
        .summary-grading-status.error { color: #f0b3a4; }
        @media (max-width: 560px) {
          .summary-card-menu { top: 43px; right: 9px; }
          .summary-card-item .summary-card-value { padding-bottom: 20px; }
        }

        .summary-list {
          list-style: none;
          padding: 0;
          margin: 14px 0 0;
          display: grid;
          gap: 8px;
        }

        .summary-card-link {
          text-decoration: none;
          color: inherit;
          display: block;
          border-radius: 15px;
          outline: none;
        }

        .summary-card-row {
          display: grid;
          grid-template-columns: 58px minmax(0, 1fr) auto;
          gap: 11px;
          align-items: center;
          padding: 9px 10px;
          border-radius: 15px;
          background: #272e27;
          border: 1px solid #444e44;
          box-shadow: 0 3px 10px rgba(37, 66, 45, 0.025);
          transition:
            transform 140ms ease,
            box-shadow 140ms ease,
            border-color 140ms ease,
            background 140ms ease;
        }

        .summary-card-link:hover .summary-card-row {
          transform: translateY(-1px);
          box-shadow: 0 9px 24px rgba(37, 66, 45, 0.075);
          border-color: rgba(153, 191, 164, 0.95);
          background: #30382f;
        }

        .summary-card-thumb {
          position: relative;
          width: 58px;
          height: 80px;
          border-radius: 9px;
          overflow: hidden;
          border: 1px solid ${colors.border};
          background: #1b211b;
          box-shadow: 0 5px 13px rgba(31, 29, 25, 0.07);
          flex-shrink: 0;
        }

        .summary-card-thumb img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
          background: #1b211b;
        }

        .summary-card-main {
          min-width: 0;
        }

        .summary-card-title {
          font-size: 14px;
          line-height: 1.3;
          font-weight: 650;
          letter-spacing: -0.01em;
          color: ${colors.text};
        }

        .summary-card-sub {
          margin-top: 3px;
          min-width: 0;
          font-size: 11px;
          line-height: 1.3;
          font-weight: 750;
          color: ${colors.subtext};
        }

        .summary-card-note {
          margin-top: 4px;
          font-size: 11px;
          line-height: 1.25;
          font-weight: 900;
          color: #b3d9ad;
        }

        .summary-card-note.hit {
          color: #e5c889;
        }

        .summary-card-value {
          display: grid;
          justify-items: end;
          align-content: center;
          gap: 2px;
          padding-left: 8px;
        }

        .summary-card-value-main {
          font-size: 15px;
          line-height: 1.2;
          font-weight: 670;
          letter-spacing: -0.02em;
        }

        .summary-card-value-sub {
          font-size: 10px;
          line-height: 1.35;
          font-weight: 520;
          color: ${colors.subtext};
          white-space: nowrap;
        }

        .summary-card-chevron {
          margin-top: 3px;
          font-size: 11px;
          font-weight: 950;
          color: #d7bb7e;
        }

        .summary-actions {
          margin-top: 14px;
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .footer-tip {
          margin-top: 10px;
          color: ${colors.subtext};
          font-size: 12px;
          font-weight: 750;
        }

        @keyframes prestigePulse {
          0% {
            transform: scale(0.985);
            opacity: 0.72;
          }
          50% {
            transform: scale(1.015);
            opacity: 1;
          }
          100% {
            transform: scale(0.985);
            opacity: 0.72;
          }
        }

        @keyframes cardArriveNext {
          0% {
            opacity: 0.35;
            transform: translateX(24px) rotate(0.7deg) scale(0.988);
          }
          100% {
            opacity: 1;
            transform: translateX(0) rotate(0) scale(1);
          }
        }

        @keyframes cardArrivePrev {
          0% {
            opacity: 0.35;
            transform: translateX(-24px) rotate(-0.7deg) scale(0.988);
          }
          100% {
            opacity: 1;
            transform: translateX(0) rotate(0) scale(1);
          }
        }

        /* One consistent accessible interaction treatment across desktop and mobile. */
        .vcs-pack-root :is(button, a, [tabindex]):focus-visible {
          outline: 2px solid #e8d09b;
          outline-offset: 3px;
        }

        .vcs-pack-root .details-panel,
        .vcs-pack-root .stack-panel {
          min-width: 0;
        }

        .vcs-pack-root .kv-card-details .kv-owned-grid strong,
        .vcs-pack-root .value-main {
          font-variant-numeric: tabular-nums;
        }

        @media (prefers-reduced-motion: reduce) {
          .card-drag-shell.motion-next,
          .card-drag-shell.motion-prev,
          .flip-celebration.active {
            animation: none;
          }

          .btn,
          .summary-card-row,
          .face,
          .card-drag-shell,
          .under-card-shell {
            transition: none;
          }
        }

        @media (max-width: 980px) {
          .open-grid {
            grid-template-columns: 1fr;
          }

          .flip-wrap {
            max-width: 520px;
          }

          .pack-img {
            width: 200px;
          }
        }

        @media (max-width: 560px) {
          .vcs-pack-root {
            padding: 0 8px 12px;
            margin-top: -52px;
            min-height: calc(100svh - 52px);
            overflow-x: hidden;
            background:
              radial-gradient(
                circle at 50% 18%,
                rgba(255, 255, 255, 0.96),
                transparent 31%
              ),
              radial-gradient(
                circle at 50% 27%,
                rgba(184, 146, 59, 0.055),
                transparent 48%
              ),
              ${colors.bg};
          }

          .vcs-pack-root.is-opened:not(.is-done) {
            height: calc(100svh - 52px);
            min-height: 0;
            overflow: hidden;
          }

          .vcs-pack-wrap {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            height: 100%;
            overflow-x: hidden;
          }

          .vcs-pack-root.is-opened:not(.is-done) .vcs-pack-wrap {
            display: grid;
            grid-template-rows: 1fr;
          }

          .vcs-pack-hero {
            padding: 6px 8px;
            border-radius: 0 0 14px 14px;
            gap: 4px;
            box-shadow: none;
            background: #252b24;
            border-top: 0;
          }

          .vcs-pack-root.is-opened .vcs-pack-hero {
            display: none;
          }

          .vcs-pack-title {
            min-width: 0;
            width: 100%;
            gap: 1px;
          }

          .vcs-pack-title > div:first-child {
            justify-content: space-between;
            gap: 6px !important;
          }

          .vcs-pack-title > div:first-child .btn {
            padding: 5px 8px;
            min-height: 30px;
            font-size: 10.5px;
            border-radius: 10px;
          }

          .vcs-pack-title > div:first-child .pill {
            padding: 4px 8px;
            font-size: 9px;
          }

          .vcs-pack-title h1 {
            font-size: 14px;
            line-height: 1.1;
            margin-top: 1px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .vcs-pack-title .sub {
            display: none;
          }

          .vcs-pack-actions {
            display: none;
          }

          .vcs-pack-stage {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            padding: 4px 2px 8px;
            margin-top: 4px;
            border-radius: 18px;
            overflow-x: hidden;
            background: transparent;
            border-color: transparent;
            box-shadow: none;
          }

          .vcs-pack-root.is-opened:not(.is-done) .vcs-pack-stage {
            height: 100%;
            min-height: 0;
            margin-top: 0;
            padding-top: 4px;
            overflow: hidden;
          }

          .preopen-shell {
            gap: 6px;
            height: calc(100svh - 112px);
            min-height: 0;
          }

          .preopen-copy {
            display: none;
          }

          .preopen-body {
            min-height: 0;
            height: 100%;
            display: grid;
            grid-template-rows: minmax(0, 1fr) auto;
            gap: 8px;
            align-items: stretch;
          }

          .preopen-pack-panel {
            width: 100% !important;
            min-height: 0;
            padding: 6px !important;
            border: 0 !important;
            background: transparent !important;
            display: grid;
            grid-template-rows: auto minmax(0, 1fr);
            justify-items: center;
          }

          .preopen-pack-panel .panel-title {
            width: 100%;
            margin-bottom: 3px;
            font-size: 10px;
            opacity: 0.72;
          }

          .preopen-pack-panel .pack-img {
            width: auto;
            height: 100%;
            max-height: min(61svh, 520px);
            max-width: min(88vw, 440px);
            object-fit: contain;
            border: 0;
            border-radius: 16px;
            box-shadow: 0 18px 36px rgba(38, 31, 22, 0.12);
          }

          .preopen-ready-panel {
            width: 100%;
            flex: none;
            padding: 7px !important;
            border-radius: 14px !important;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          }

          .preopen-ready-panel > .panel-title,
          .preopen-ready-copy,
          .preopen-ready-panel .hint {
            display: none;
          }

          .preopen-ready-panel > div:last-child {
            margin-top: 0 !important;
            width: 100%;
          }

          .preopen-ready-panel .btn.primary {
            width: 100%;
            min-height: 46px;
            justify-content: center;
            border-radius: 14px;
            font-size: 15px;
          }

          .mobile-rip-hud {
            position: relative;
            z-index: 20;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0;
            width: fit-content;
            max-width: 100%;
            margin: 0 auto 4px;
            min-height: 29px;
            padding: 2px 4px;
            border: 1px solid rgba(218, 211, 201, 0.92);
            border-radius: 999px;
            background: #252b24;
            backdrop-filter: blur(10px);
            box-shadow: 0 5px 15px rgba(40, 33, 24, 0.045);
          }

          .mobile-hud-item {
            display: flex;
            align-items: baseline;
            gap: 4px;
            min-width: 0;
            padding: 0 7px;
          }

          .mobile-hud-item + .mobile-hud-item {
            border-left: 1px solid rgba(219, 212, 202, 0.82);
          }

          .mobile-hud-label {
            font-size: 7.5px;
            line-height: 1;
            font-weight: 900;
            color: #827b70;
            text-transform: uppercase;
            letter-spacing: 0.045em;
          }

          .mobile-hud-value {
            font-size: 11.5px;
            line-height: 1;
            font-weight: 1000;
            color: ${colors.text};
          }

          .mobile-hud-value.positive {
            color: #1e7a35;
          }

          .mobile-hud-value.negative {
            color: #b42318;
          }

          .mobile-hud-card {
            margin-left: 3px;
            border-radius: 999px;
            padding: 5px 8px;
            background: #efede8;
            text-align: center;
            font-weight: 1000;
            font-size: 10.5px;
            line-height: 1;
            color: ${colors.text};
            white-space: nowrap;
          }

          .controls-row {
            display: none;
          }

          .desktop-value {
            display: none;
          }

          .open-grid {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 3px;
            overflow-x: hidden;
          }

          .vcs-pack-root.is-opened:not(.is-done) .open-grid {
            height: calc(100svh - 91px);
            min-height: 0;
            overflow: hidden;
          }

          .panel {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            border-radius: 16px;
            padding: 8px;
            overflow-wrap: anywhere;
          }

          .card-panel {
            order: 1;
            padding: 0 2px 2px;
            overflow: visible;
            background: transparent;
            border: 0;
            border-radius: 0;
          }

          .vcs-pack-root.is-opened:not(.is-done) .card-panel {
            height: 100%;
            min-height: 0;
            display: grid;
            grid-template-rows: minmax(0, 1fr) auto auto;
            align-content: stretch;
          }

          .details-panel {
            order: 2;
            overflow: hidden;
            padding: 0;
            border: 0;
            background: transparent;
          }

          .stack-panel {
            order: 3;
            display: none;
          }

          .stack-panel.done {
            display: none;
          }

          .panel-title {
            font-size: 12px;
            margin-bottom: 8px;
          }

          .card-panel .panel-title {
            display: none;
          }

          .card-presentation {
            width: 100%;
            min-height: 0;
            padding: 0 7px 3px;
            display: grid;
            align-items: center;
          }

          .card-presentation::before {
            left: 12%;
            right: 12%;
            bottom: -3px;
            height: 30px;
            filter: blur(15px);
            opacity: 0.58;
          }

          .card-presentation::after {
            inset: 3% 3% -2%;
          }

          .flip-wrap {
            width: min(
              calc((100svh - 220px) * 0.7142857),
              calc(100vw - 28px),
              440px
            );
            max-width: 100%;
            min-width: 0;
            margin-left: auto;
            margin-right: auto;
          }

          .flip-scene {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            aspect-ratio: 2.5 / 3.5;
          }

          .flip-card,
          .under-card {
            border-radius: 16px;
          }

          .flip-card {
            box-shadow:
              0 25px 42px rgba(40, 32, 21, 0.17),
              0 8px 16px rgba(40, 32, 21, 0.1),
              0 2px 5px rgba(40, 32, 21, 0.07);
          }

          .under-card-shell {
            display: block;
            opacity: 0.98;
          }

          .flip-banner {
            top: -7px;
            font-size: 9px;
            padding: 5px 9px;
          }

          .insert-aura {
            inset: -6px;
          }

          .mobile-swipe-hint {
            display: block;
            position: absolute;
            left: 50%;
            bottom: 7px;
            transform: translateX(-50%);
            z-index: 8;
            margin: 0;
            padding: 4px 8px;
            border-radius: 999px;
            text-align: center;
            color: rgba(255, 255, 255, 0.92);
            background: rgba(24, 21, 17, 0.42);
            backdrop-filter: blur(5px);
            font-size: 8px;
            line-height: 1;
            font-weight: 850;
            letter-spacing: 0.02em;
            white-space: nowrap;
            pointer-events: none;
            opacity: 0.8;
          }

          .mobile-current-meta {
            display: grid;
            width: calc(100% - 14px);
            max-width: 440px;
            min-width: 0;
            margin: 3px auto 0;
            padding: 6px 8px 5px;
            border-radius: 11px;
            background: #272e27;
            border: 1px solid #505a4d;
            box-shadow: 0 3px 10px rgba(40, 32, 21, 0.025);
            overflow: hidden;
          }

          .mobile-current-title {
            min-width: 0;
            font-size: 14px;
            font-weight: 1000;
            line-height: 1.08;
            letter-spacing: -0.025em;
            overflow-wrap: anywhere;
            display: -webkit-box;
            -webkit-line-clamp: 1;
            -webkit-box-orient: vertical;
            overflow: hidden;
          }

          .mobile-current-sub {
            min-width: 0;
            margin-top: 1px;
            color: ${colors.subtext};
            font-size: 10px;
            font-weight: 780;
            line-height: 1.15;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .mobile-current-bottom {
            min-width: 0;
            margin-top: 4px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
          }

          .mobile-current-tags {
            min-width: 0;
            display: flex;
            gap: 5px;
            align-items: center;
            overflow: hidden;
          }

          .mobile-current-type {
            display: inline-flex;
            align-items: center;
            min-width: 0;
            max-width: 160px;
            padding: 3px 6px;
            border-radius: 999px;
            background: #30382e;
            color: #d0d8c9;
            font-size: 8.5px;
            line-height: 1;
            font-weight: 900;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .mobile-current-type.special {
            background: #303b3c;
            color: #c0d7da;
          }

          .mobile-current-stats {
            display: flex;
            gap: 7px;
            align-items: baseline;
            flex-shrink: 0;
            color: ${colors.text};
            font-size: 9.5px;
            line-height: 1;
            font-weight: 820;
          }

          .mobile-current-stats b {
            font-size: 11.5px;
            font-weight: 1000;
          }

          .mobile-prestige-note {
            margin-top: 4px;
            padding-top: 4px;
            border-top: 1px solid rgba(226, 219, 207, 0.8);
            color: #6d531c;
            font-size: 8.5px;
            line-height: 1.15;
            font-weight: 900;
          }

          .mobile-card-controls {
            width: calc(100% - 14px);
            max-width: 440px;
            margin: 4px auto 0;
            display: grid !important;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 5px !important;
          }

          .mobile-card-controls .btn {
            min-height: 36px;
            justify-content: center;
            padding: 5px 7px;
            border-radius: 10px;
            background: #30372f;
            border-color: #4b564b;
            box-shadow: none;
            font-size: 11px;
          }

          .mobile-card-controls .btn.flip-control {
            background: #333a30;
          }

          .details-panel .stat-title,
          .details-panel .stat-sub,
          .details-panel .kv,
          .details-panel .prestige-progress-box,
          .details-panel .pack-art,
          .details-panel > .panel-title {
            display: none;
          }

          .pack-art {
            display: none;
          }

          .value-main {
            font-size: 20px;
          }

          .btn {
            padding: 9px 11px;
            border-radius: 13px;
          }

          .summary {
            margin: 10px 2px 0;
            padding: 13px 10px 11px;
            border-radius: 18px;
          }

          .summary-heading-row {
            display: grid;
            gap: 9px;
          }

          .summary h3 {
            font-size: 20px;
            margin-top: 4px;
          }

          .summary-count {
            margin-top: 4px;
          }

          .summary-totals {
            width: 100%;
            justify-content: space-between;
            gap: 5px;
            padding: 7px 9px;
          }

          .summary-total-item {
            gap: 3px;
          }

          .summary-total-label {
            font-size: 8px;
          }

          .summary-total-value {
            font-size: 11px;
          }

          .summary-list {
            margin-top: 10px;
            gap: 6px;
          }

          .summary-card-row {
            grid-template-columns: 48px minmax(0, 1fr) auto;
            gap: 8px;
            padding: 7px 8px;
            border-radius: 13px;
          }

          .summary-card-thumb {
            width: 48px;
            height: 67px;
            border-radius: 8px;
          }

          .summary-card-title {
            font-size: 12px;
            line-height: 1.15;
          }

          .summary-card-sub {
            margin-top: 2px;
            font-size: 9px;
            line-height: 1.2;
          }

          .summary-card-note {
            margin-top: 3px;
            font-size: 9px;
          }

          .summary-card-value {
            padding-left: 3px;
          }

          .summary-card-value-main {
            font-size: 13px;
          }

          .summary-card-value-sub {
            font-size: 8px;
          }

          .summary-card-chevron {
            font-size: 9px;
          }

          .summary-actions {
            margin-top: 10px;
          }

          .summary-actions .btn {
            flex: 1 1 auto;
            justify-content: center;
            min-height: 40px;
            font-size: 11px;
          }

          .mobile-summary-actions {
            display: contents;
          }

          .footer-tip {
            display: none;
          }
        }

        @media (max-width: 560px) and (max-height: 720px) {
          .flip-wrap {
            width: min(
              calc((100svh - 205px) * 0.7142857),
              calc(100vw - 34px),
              410px
            );
          }

          .mobile-current-meta {
            padding-top: 5px;
            padding-bottom: 4px;
          }

          .mobile-card-controls .btn {
            min-height: 34px;
          }
        }

        /* =========================================================
           VCS PREMIUM MOBILE RIP V2
           Card-first, zero-scroll, collector-intelligence HUD
           ========================================================= */

        /* Inserts communicate through their card art, name, odds and
           value. Reserve enhanced visual language for collection state. */
        .insert-aura {
          display: none !important;
        }

        /* Sealed pack gets a quick tactile cue without slowing the rip. */
        .vcs-pack-root.is-opening .preopen-pack-panel .pack-img {
          animation: vcsPackOpenCue 360ms cubic-bezier(.2,.75,.28,1) both;
          transform-origin: 50% 78%;
        }

        @keyframes vcsPackOpenCue {
          0% {
            transform: translateY(0) rotate(0deg) scale(1);
            filter: brightness(1);
          }
          48% {
            transform: translateY(-5px) rotate(-.65deg) scale(.992);
            filter: brightness(1.035);
          }
          100% {
            transform: translateY(3px) rotate(.45deg) scale(.985);
            filter: brightness(.98);
          }
        }

        /* Prestige completion is a brief premium light event.
           The banner remains after the light falls away. */
        .flip-celebration.active {
          opacity: 0;
          background:
            radial-gradient(
              circle at 50% 48%,
              rgba(224, 196, 126, .45) 0%,
              rgba(205, 170, 91, .21) 34%,
              rgba(184, 146, 59, .08) 54%,
              transparent 72%
            ) !important;
          filter: blur(7px);
          animation:
            vcsPrestigeArrival 1120ms cubic-bezier(.18,.78,.22,1) 1 both !important;
        }

        @keyframes vcsPrestigeArrival {
          0% {
            opacity: 0;
            transform: scale(.94);
          }
          18% {
            opacity: .96;
            transform: scale(1.025);
          }
          52% {
            opacity: .58;
            transform: scale(1.055);
          }
          100% {
            opacity: 0;
            transform: scale(1.085);
          }
        }

        .flip-banner {
          background: linear-gradient(
            135deg,
            #29271f 0%,
            #393222 52%,
            #26251f 100%
          ) !important;
          color: #f2e3b9 !important;
          border: 1px solid #d7bb7e !important;
          border-radius: 6px !important;
          box-shadow:
            0 12px 28px rgba(38, 31, 19, .24),
            inset 0 1px 0 rgba(255,255,255,.08) !important;
          text-transform: uppercase;
          letter-spacing: .08em !important;
        }

        .vcs-pack-root.has-prestige-need:not(.has-prestige-hit) .flip-card {
          box-shadow:
            0 0 0 2px rgba(159, 133, 70, .48),
            0 26px 46px rgba(40, 32, 21, .18),
            0 8px 16px rgba(40, 32, 21, .1);
        }

        .vcs-pack-root.has-prestige-hit .flip-card {
          box-shadow:
            0 0 0 2px rgba(215, 187, 126, .78),
            0 0 0 6px rgba(215, 187, 126, .09),
            0 30px 58px rgba(70, 53, 21, .24) !important;
        }

        @media (max-width: 560px) {
          /*
           * The active rip remains a viewport, not a document.
           * The ordinary summary is allowed to scroll only after
           * the user explicitly taps Review pack.
           */
          .vcs-pack-root.is-opened.is-done:not(.is-summary-open) {
            height: calc(100svh - 52px);
            min-height: 0;
            overflow: hidden;
          }

          .vcs-pack-root.is-opened.is-done:not(.is-summary-open)
            .vcs-pack-wrap {
            height: 100%;
            display: grid;
            grid-template-rows: 1fr;
            min-height: 0;
          }

          .vcs-pack-root.is-opened.is-done:not(.is-summary-open)
            .vcs-pack-stage {
            height: 100%;
            min-height: 0;
            margin-top: 0;
            padding-top: 4px;
            overflow: hidden;
          }

          .vcs-pack-root.is-opened.is-done:not(.is-summary-open)
            .open-grid {
            height: calc(100svh - 91px);
            min-height: 0;
            overflow: hidden;
          }

          .vcs-pack-root.is-opened.is-done:not(.is-summary-open)
            .card-panel {
            height: 100%;
            min-height: 0;
            display: grid;
            grid-template-rows: minmax(0, 1fr) auto auto;
            align-content: stretch;
          }

          .vcs-pack-root.is-opened.is-done:not(.is-summary-open)
            .summary {
            display: none;
          }

          /* Collector HUD: tiny, dense, legible. */
          .mobile-rip-hud {
            min-height: 31px;
            margin-bottom: 5px;
            padding: 2px 4px;
            border-color: rgba(78, 84, 72, .92);
            background: rgba(29, 32, 28, .94);
            box-shadow:
              0 8px 24px rgba(24, 22, 16, .10),
              inset 0 1px 0 rgba(255,255,255,.035);
          }

          .mobile-hud-item {
            padding: 0 9px;
          }

          .mobile-hud-item + .mobile-hud-item {
            border-left: 1px solid rgba(110, 115, 101, .28);
          }

          .mobile-hud-label {
            color: #8f9488 !important;
            font-size: 7px !important;
            font-weight: 750 !important;
            letter-spacing: .075em;
            text-transform: uppercase;
          }

          .mobile-hud-value {
            color: #f2eee5 !important;
            font-weight: 750 !important;
          }

          .mobile-hud-value.positive {
            color: #c5dcbf !important;
          }

          .mobile-hud-value.negative {
            color: #e1b3a8 !important;
          }

          .mobile-hud-card {
            color: #d7bb7e !important;
            font-weight: 800 !important;
          }

          /* Let the card claim as much of the viewport as is safe. */
          .flip-wrap {
            width: min(
              calc((100svh - 205px) * .7142857),
              calc(100vw - 26px),
              440px
            );
          }

          .card-presentation::before {
            background: rgba(29, 27, 22, .21);
            filter: blur(17px);
          }

          /*
           * Collector intelligence strip.
           * Everything stays; hierarchy improves.
           */
          .mobile-current-meta {
            margin-top: 4px;
            padding: 7px 9px 6px;
            border: 1px solid rgba(211, 204, 191, .88);
            border-radius: 9px;
            background: rgba(249, 247, 241, .94);
            box-shadow:
              0 4px 13px rgba(40, 32, 21, .035),
              inset 0 1px 0 rgba(255,255,255,.75);
          }

          .mobile-current-title {
            color: #201f1a;
            font-size: 14px;
            font-weight: 780;
            letter-spacing: -.018em;
          }

          .mobile-current-sub {
            margin-top: 2px;
            color: #6b6a62;
            font-size: 9.5px;
            font-weight: 620;
          }

          .mobile-current-type {
            padding: 3px 6px;
            border: 1px solid rgba(91, 91, 80, .08);
            background: #eeece5;
            color: #626159;
            font-size: 8px;
            font-weight: 760;
          }

          .mobile-current-type.special {
            background: #ecebe5;
            color: #4f514b;
          }

          .mobile-current-stats {
            color: #4f504a;
            font-size: 9px;
            font-weight: 650;
          }

          .mobile-current-stats b {
            color: #20211d;
            font-size: 11.5px;
            font-weight: 800;
          }

          /*
           * Prestige-needed cards are unmistakable without being loud.
           */
          .mobile-prestige-note {
            margin: 6px -2px -1px;
            padding: 6px 8px 6px 9px;
            border-top: 0;
            border-left: 3px solid #9f8546;
            border-radius: 4px;
            background: rgba(178, 151, 84, .10);
            color: #5e4c25;
            font-size: 9px;
            line-height: 1.2;
            font-weight: 800;
            letter-spacing: .005em;
          }

          .mobile-prestige-note.hit {
            border-left-color: #d7bb7e;
            background:
              linear-gradient(
                90deg,
                #2c2b23 0%,
                #383326 100%
              );
            color: #f0e1b7;
            box-shadow: 0 5px 14px rgba(43, 37, 23, .11);
          }

          /*
           * Navigation is still available, but swipe/tap now feel primary.
           */
          .mobile-card-controls {
            grid-template-columns: 42px minmax(0, 1fr) 42px !important;
            gap: 6px !important;
            margin-top: 5px;
          }

          .mobile-card-controls .btn {
            min-height: 34px;
            padding: 4px 6px;
            border-radius: 8px;
            border-color: rgba(205, 199, 189, .78);
            background: rgba(247, 245, 239, .66);
            color: #66645d;
            box-shadow: none;
          }

          .mobile-card-controls .btn:first-child,
          .mobile-card-controls .btn:last-child {
            font-size: 0;
          }

          .mobile-card-controls .btn:first-child::before {
            content: "‹";
            font-size: 20px;
            font-weight: 500;
            line-height: 1;
          }

          .mobile-card-controls .btn:last-child::before {
            content: "›";
            font-size: 20px;
            font-weight: 500;
            line-height: 1;
          }

          .mobile-card-controls .btn.flip-control {
            background: transparent;
            color: #55554f;
            font-size: 10px;
            font-weight: 720;
          }

          /*
           * On the last card the right-hand affordance becomes
           * Review pack instead of immediately dropping into summary.
           */
          .mobile-card-controls .complete-control {
            grid-column: 3;
            width: auto;
            min-width: 42px;
            padding: 4px 7px;
            border-color: #a88e52;
            background: #302e25;
            color: #eee0b8;
            font-size: 0 !important;
          }

          .mobile-card-controls .complete-control::before {
            content: "✓" !important;
            font-size: 14px !important;
            font-weight: 800;
          }

          .mobile-card-controls .complete-control::after {
            content: "Review";
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0 0 0 0);
          }

          .mobile-swipe-hint {
            padding: 3px 7px;
            background: rgba(23, 22, 18, .34);
            font-size: 7.5px;
            opacity: .62;
          }

          /* Summary is intentionally a document again. */
          .vcs-pack-root.is-summary-open {
            height: auto;
            min-height: calc(100svh - 52px);
            overflow: visible;
          }

          .vcs-pack-root.is-summary-open .summary {
            animation: vcsSummaryIn 220ms ease-out both;
          }

          @keyframes vcsSummaryIn {
            from {
              opacity: 0;
              transform: translateY(6px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        }

        @media (max-width: 560px) and (max-height: 720px) {
          .flip-wrap {
            width: min(
              calc((100svh - 198px) * .7142857),
              calc(100vw - 32px),
              410px
            );
          }

          .mobile-current-meta {
            padding-top: 5px;
            padding-bottom: 4px;
          }

          .mobile-prestige-note {
            margin-top: 4px;
            padding-top: 4px;
            padding-bottom: 4px;
          }
        }


        /* =========================================================
           VCS RIP SHOP VISUAL SYSTEM V4
           Premium physical-card-shop presentation
           ========================================================= */

        .vcs-pack-root {
          --vcs-rip-bg: #181a19;
          --vcs-rip-panel: #20231f;
          --vcs-rip-panel-2: #252823;
          --vcs-rip-border: #3b4038;
          --vcs-rip-border-hi: #51574a;
          --vcs-rip-text: #f2eee5;
          --vcs-rip-muted: #9ea398;
          --vcs-rip-faint: #747a71;
          --vcs-rip-gold: #d7bb7e;

          color: var(--vcs-rip-text) !important;
          background:
            radial-gradient(
              circle at 50% 18%,
              rgba(215, 187, 126, .075),
              transparent 31%
            ),
            linear-gradient(180deg, #1d201d 0%, #181a19 68%) !important;
        }

        .vcs-pack-stage {
          border-color: var(--vcs-rip-border) !important;
          background: #1c1f1c !important;
          box-shadow:
            0 22px 48px rgba(0,0,0,.24),
            inset 0 1px 0 rgba(255,255,255,.02) !important;
        }

        .panel {
          border-color: var(--vcs-rip-border) !important;
          background: var(--vcs-rip-panel) !important;
          color: var(--vcs-rip-text) !important;
          box-shadow: none !important;
        }

        .btn {
          border-color: #454a41 !important;
          background: #242722 !important;
          color: #c9cdc1 !important;
          box-shadow: none !important;
          font-weight: 650 !important;
        }

        .btn:hover:not(:disabled) {
          border-color: #62685a !important;
          background: #2d302a !important;
        }

        .btn.primary {
          border-color: var(--vcs-rip-gold) !important;
          background: var(--vcs-rip-gold) !important;
          color: #23241f !important;
        }

        .pill {
          border-color: #525b4c !important;
          background: #292e28 !important;
          color: #e4e6dc !important;
          font-weight: 620 !important;
        }

        .panel-title,
        .hint,
        .stat-sub,
        .footer-tip {
          color: #bdc5b8 !important;
        }

        .stat-title {
          color: var(--vcs-rip-text) !important;
          font-family: inherit;
          font-weight: 650 !important;
        }

        .value-box,
        .value-box.neutral {
          border-color: var(--vcs-rip-border) !important;
          background: #252823 !important;
        }

        .value-box.positive {
          border-color: #51664c !important;
          background: #253025 !important;
        }

        .value-box.negative {
          border-color: #684b43 !important;
          background: #302522 !important;
        }

        .value-head {
          color: var(--vcs-rip-muted) !important;
        }

        .value-main,
        .value-neutral {
          color: var(--vcs-rip-text) !important;
        }

        .value-positive {
          color: #bfd8b7 !important;
        }

        .value-negative {
          color: #e0aca1 !important;
        }

        .summary {
          border: 1px solid var(--vcs-rip-border) !important;
          background:
            linear-gradient(
              180deg,
              #21241f,
              #1c1f1c
            ) !important;
          color: var(--vcs-rip-text) !important;
          box-shadow: 0 18px 44px rgba(0,0,0,.25) !important;
        }

        .summary-eyebrow {
          color: var(--vcs-rip-gold) !important;
        }

        .summary h3 {
          color: var(--vcs-rip-text) !important;
          font-family: inherit;
          font-weight: 650 !important;
        }

        .summary-count {
          color: var(--vcs-rip-muted) !important;
        }

        .summary-totals {
          border-color: #41463e !important;
          background: #282b26 !important;
        }

        .summary-total-label {
          color: #b9c2b6 !important;
        }

        .summary-total-value {
          color: #eee9de !important;
        }

        .summary-card-row {
          border-color: #414a40 !important;
          background: #232922 !important;
          box-shadow: none !important;
        }

        .summary-card-link:hover .summary-card-row {
          border-color: #555b4e !important;
          background: #292d27 !important;
        }

        .summary-card-title {
          color: #f0ece2 !important;
        }

        .summary-card-sub,
        .summary-card-value-sub {
          color: #b8c1b5 !important;
        }

        .summary-card-value-main {
          color: #eee9df !important;
        }

        .summary-card-chevron {
          color: var(--vcs-rip-gold) !important;
        }

        @media (max-width: 560px) {
          .vcs-pack-root {
            background:
              radial-gradient(
                circle at 50% 30%,
                rgba(215,187,126,.065),
                transparent 43%
              ),
              #181a19 !important;
          }

          .vcs-pack-stage,
          .vcs-pack-root.is-opened .vcs-pack-stage {
            background: transparent !important;
            border: 0 !important;
            box-shadow: none !important;
          }

          .card-panel {
            background: transparent !important;
          }

          /*
           * Keep the actual card visually dominant. The surrounding
           * interface should disappear into the dark shop environment.
           */
          .flip-card,
          .under-card {
            border-radius: 10px !important;
            box-shadow:
              0 30px 60px rgba(0,0,0,.42),
              0 8px 20px rgba(0,0,0,.28) !important;
          }

          .card-presentation::after {
            background:
              radial-gradient(
                circle at 50% 44%,
                rgba(255,255,255,.065),
                rgba(215,187,126,.025) 45%,
                transparent 72%
              ) !important;
          }

          /*
           * Top HUD — same restrained brass / charcoal vocabulary
           * as the Shop.
           */
          .mobile-rip-hud {
            border: 1px solid #42473e !important;
            background: rgba(29,32,28,.96) !important;
            box-shadow:
              0 8px 22px rgba(0,0,0,.18),
              inset 0 1px 0 rgba(255,255,255,.025) !important;
          }

          .mobile-hud-label {
            color: #858b81 !important;
          }

          .mobile-hud-value {
            color: #f0ece2 !important;
          }

          .mobile-hud-card {
            background: rgba(215,187,126,.12) !important;
            color: #ddc78f !important;
          }

          /*
           * Collector intelligence strip: no more big white form-card.
           * It reads like a museum/collector placard beneath the card.
           */
          .mobile-current-meta {
            border: 1px solid #3b4038 !important;
            border-radius: 7px !important;
            background:
              linear-gradient(
                180deg,
                rgba(35,38,34,.98),
                rgba(30,33,29,.98)
              ) !important;
            box-shadow:
              0 8px 20px rgba(0,0,0,.16),
              inset 0 1px 0 rgba(255,255,255,.02) !important;
          }

          .mobile-current-title {
            color: #f2eee5 !important;
            font-weight: 650 !important;
            letter-spacing: -.018em !important;
          }

          .mobile-current-sub {
            color: #9da298 !important;
            font-weight: 500 !important;
          }

          .mobile-current-type,
          .mobile-current-type.special {
            border: 1px solid #444940 !important;
            background: #292d27 !important;
            color: #b6bbae !important;
          }

          .mobile-current-stats {
            color: #979c92 !important;
          }

          .mobile-current-stats b {
            color: #f0ece2 !important;
          }

          /*
           * Prestige gets the brass treatment. Inserts do not.
           */
          .mobile-prestige-note {
            border-left-color: #b79a59 !important;
            background: rgba(215,187,126,.08) !important;
            color: #dfca96 !important;
          }

          .mobile-prestige-note.hit {
            border-left-color: var(--vcs-rip-gold) !important;
            background:
              linear-gradient(
                90deg,
                #332f24,
                #272920
              ) !important;
            color: #f1dfac !important;
          }

          /*
           * Controls should feel like hardware controls, not giant
           * form buttons.
           */
          .mobile-card-controls {
            margin-top: 6px !important;
          }

          .mobile-card-controls .btn {
            min-height: 32px !important;
            border: 1px solid #3d423a !important;
            border-radius: 6px !important;
            background: #20231f !important;
            color: #9fa59a !important;
          }

          .mobile-card-controls .btn.flip-control {
            background: #252823 !important;
            color: #d4d7cf !important;
          }

          .mobile-card-controls .btn:disabled {
            opacity: .25 !important;
          }

          .mobile-swipe-hint {
            border: 1px solid rgba(255,255,255,.08);
            background: rgba(17,19,17,.60) !important;
            color: #d1d4cc !important;
          }

          .summary {
            margin-top: 14px !important;
            border-radius: 8px !important;
          }

          .summary-card-row {
            border-radius: 6px !important;
          }
        }


        /* =========================================================
           VCS PRESTIGE NEEDED V2
           Collection significance belongs on the card itself.
           ========================================================= */

        .prestige-needed-plaque {
          position: absolute;
          z-index: 9;
          top: 10px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 6px 9px;
          border: 1px solid rgba(215, 187, 126, .72);
          border-radius: 5px;
          background: rgba(27, 29, 24, .94);
          color: #e8d6a7;
          box-shadow:
            0 8px 22px rgba(0,0,0,.30),
            inset 0 1px 0 rgba(255,255,255,.045);
          backdrop-filter: blur(9px);
          pointer-events: none;
          white-space: nowrap;
          animation: vcsPrestigeNeedPlaqueIn 520ms cubic-bezier(.18,.78,.22,1) both;
        }

        .prestige-needed-plaque span {
          font-size: 8px;
          line-height: 1;
          font-weight: 650;
          letter-spacing: .1em;
        }

        .prestige-needed-plaque strong {
          padding-left: 7px;
          border-left: 1px solid rgba(215,187,126,.34);
          color: #f1e3bc;
          font-size: 8px;
          line-height: 1;
          font-weight: 850;
          letter-spacing: .12em;
        }

        .vcs-pack-root.has-prestige-need:not(.has-prestige-hit)
          .card-drag-shell .flip-card {
          box-shadow:
            0 0 0 2px rgba(215,187,126,.82),
            0 0 0 7px rgba(215,187,126,.085),
            0 30px 62px rgba(0,0,0,.43),
            0 8px 20px rgba(0,0,0,.27) !important;

          animation:
            vcsPrestigeNeedCardIn 680ms cubic-bezier(.16,.8,.24,1) both;
        }

        .vcs-pack-root.has-prestige-need:not(.has-prestige-hit)
          .card-presentation::after {
          background:
            radial-gradient(
              circle at 50% 46%,
              rgba(215,187,126,.16),
              rgba(215,187,126,.055) 44%,
              transparent 70%
            ) !important;
        }

        @keyframes vcsPrestigeNeedCardIn {
          0% {
            transform: scale(.985);
            filter: brightness(.94);
          }
          40% {
            transform: scale(1.008);
            filter: brightness(1.045);
          }
          100% {
            transform: scale(1);
            filter: brightness(1);
          }
        }

        @keyframes vcsPrestigeNeedPlaqueIn {
          0% {
            opacity: 0;
            transform: translate(-50%, -6px);
          }
          100% {
            opacity: 1;
            transform: translate(-50%, 0);
          }
        }

        @media (max-width: 560px) {
          .prestige-needed-plaque {
            top: 7px;
            padding: 5px 8px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .prestige-needed-plaque,
          .vcs-pack-root.has-prestige-need:not(.has-prestige-hit)
            .card-drag-shell .flip-card {
            animation: none !important;
          }
        }


        /* =========================================================
           VCS PRESTIGE MILESTONES V5
           Needed card != actual Prestige advancement
           ========================================================= */

        .prestige-needed-plaque {
          position: absolute;
          z-index: 9;
          top: 9px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 6px 9px;
          border: 1px solid rgba(215, 187, 126, .70);
          border-radius: 5px;
          background: rgba(25, 28, 23, .94);
          color: #dfca95;
          backdrop-filter: blur(10px);
          box-shadow:
            0 8px 24px rgba(0,0,0,.30),
            inset 0 1px 0 rgba(255,255,255,.04);
          pointer-events: none;
          white-space: nowrap;
          animation:
            vcsPrestigeNeededIn 500ms cubic-bezier(.18,.78,.22,1) both;
        }

        .prestige-needed-plaque span {
          font-size: 8px;
          line-height: 1;
          font-weight: 650;
          letter-spacing: .10em;
        }

        .prestige-needed-plaque strong {
          padding-left: 7px;
          border-left: 1px solid rgba(215,187,126,.32);
          color: #f0e1b8;
          font-size: 8px;
          line-height: 1;
          font-weight: 850;
          letter-spacing: .12em;
        }

        .vcs-pack-root.has-prestige-need:not(.has-prestige-hit)
          .card-drag-shell .flip-card {
          box-shadow:
            0 0 0 2px rgba(215,187,126,.78),
            0 0 0 7px rgba(215,187,126,.07),
            0 30px 62px rgba(0,0,0,.42),
            0 8px 20px rgba(0,0,0,.26) !important;
        }

        .vcs-pack-root.has-prestige-need:not(.has-prestige-hit)
          .card-presentation::after {
          background:
            radial-gradient(
              circle at 50% 46%,
              rgba(215,187,126,.15),
              rgba(215,187,126,.05) 44%,
              transparent 70%
            ) !important;
        }

        /*
         * ACTUAL LEVEL-UP:
         * This is intentionally a separate visual language from
         * merely receiving a needed card.
         */
        .vcs-pack-root.has-prestige-hit .card-drag-shell .flip-card {
          box-shadow:
            0 0 0 2px rgba(235,211,151,.96),
            0 0 0 7px rgba(215,187,126,.18),
            0 0 38px rgba(215,187,126,.22),
            0 34px 68px rgba(0,0,0,.46) !important;
        }

        .vcs-pack-root.has-prestige-hit .card-presentation::after {
          background:
            radial-gradient(
              circle at 50% 48%,
              rgba(230,204,140,.25),
              rgba(215,187,126,.09) 42%,
              transparent 72%
            ) !important;
        }

        .prestige-level-up-moment {
          position: absolute;
          z-index: 14;
          top: 50%;
          left: 50%;
          width: min(78%, 280px);
          transform: translate(-50%, -50%);
          display: grid;
          justify-items: center;
          gap: 4px;
          padding: 15px 18px 14px;
          border: 1px solid rgba(230,204,140,.92);
          border-radius: 7px;
          background:
            linear-gradient(
              145deg,
              rgba(29,30,24,.97),
              rgba(54,48,34,.97)
            );
          color: #f1e2b9;
          text-align: center;
          pointer-events: none;
          backdrop-filter: blur(12px);
          box-shadow:
            0 24px 55px rgba(0,0,0,.48),
            0 0 40px rgba(215,187,126,.18),
            inset 0 1px 0 rgba(255,255,255,.06);

          animation:
            vcsPrestigeLevelUp 1900ms cubic-bezier(.16,.78,.24,1) both;
        }

        .prestige-level-up-moment span {
          font-size: 9px;
          line-height: 1;
          font-weight: 750;
          letter-spacing: .18em;
        }

        .prestige-level-up-moment strong {
          margin-top: 2px;
          color: #f3dfaa;
          font-family: Georgia, "Times New Roman", serif;
          font-size: 42px;
          line-height: .95;
          font-weight: 500;
          letter-spacing: -.04em;
        }

        .prestige-level-up-moment small {
          margin-top: 3px;
          color: #bdb7a8;
          font-size: 8px;
          line-height: 1.2;
          font-weight: 600;
          letter-spacing: .04em;
        }

        /*
         * The top badge remains after the main milestone animation
         * finishes, so the completed state doesn't disappear.
         */
        .vcs-pack-root.has-prestige-hit .flip-banner {
          border-color: #e0c98e !important;
          background:
            linear-gradient(
              135deg,
              #312f27,
              #443b27
            ) !important;
          color: #f2dfaa !important;
          box-shadow:
            0 12px 30px rgba(0,0,0,.32),
            0 0 18px rgba(215,187,126,.12) !important;
        }

        @keyframes vcsPrestigeNeededIn {
          0% {
            opacity: 0;
            transform: translate(-50%, -7px);
          }

          100% {
            opacity: 1;
            transform: translate(-50%, 0);
          }
        }

        @keyframes vcsPrestigeLevelUp {
          0% {
            opacity: 0;
            transform: translate(-50%, -44%) scale(.92);
          }

          14% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.025);
          }

          25% {
            transform: translate(-50%, -50%) scale(1);
          }

          72% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
          }

          100% {
            opacity: 0;
            transform: translate(-50%, -54%) scale(.985);
          }
        }

        @media (max-width: 560px) {
          .prestige-needed-plaque {
            top: 7px;
            padding: 5px 8px;
          }

          .prestige-level-up-moment {
            width: min(74%, 250px);
            padding: 13px 15px 12px;
          }

          .prestige-level-up-moment strong {
            font-size: 38px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .prestige-needed-plaque {
            animation: none !important;
          }

          .prestige-level-up-moment {
            animation: none !important;
            opacity: 1;
          }
        }


        /* =========================================================
           VCS MOBILE CARD DEPTH V6
           Make the card feel physically elevated from the surface.
           Prestige keeps its own brass significance treatment.
           ========================================================= */

        @media (max-width: 560px) {
          /*
           * Ambient pool behind the card.
           * This is intentionally neutral rather than gold so it does
           * not compete with Prestige states.
           */
          .card-presentation {
            position: relative;
            isolation: isolate;
          }

          .card-presentation::after {
            content: "";
            position: absolute;
            z-index: -3;
            top: 5%;
            right: 3%;
            bottom: 1%;
            left: 3%;
            border-radius: 28px;
            background:
              radial-gradient(
                ellipse at 50% 48%,
                rgba(255,255,255,.105) 0%,
                rgba(255,255,255,.045) 38%,
                rgba(255,255,255,.014) 58%,
                transparent 74%
              ) !important;
            filter: blur(3px);
            pointer-events: none;
          }

          /*
           * Contact shadow directly underneath the card.
           * A tight shadow makes it feel like a physical object rather
           * than an image painted onto the background.
           */
          .card-presentation::before {
            content: "";
            position: absolute;
            z-index: -2;
            left: 10%;
            right: 10%;
            bottom: 0;
            height: 38px;
            border-radius: 50%;
            background: rgba(0,0,0,.52) !important;
            filter: blur(17px) !important;
            opacity: .78 !important;
            transform: translateY(7px) scaleX(.94);
            pointer-events: none;
          }

          /*
           * Standard cards get layered depth:
           * - fine light edge
           * - tight contact shadow
           * - broad soft shadow
           *
           * Prestige cards are excluded because they already receive
           * stronger milestone-specific framing.
           */
          .vcs-pack-root:not(.has-prestige-need):not(.has-prestige-hit)
            .card-drag-shell .flip-card {
            box-shadow:
              0 0 0 1px rgba(255,255,255,.20),
              0 2px 4px rgba(0,0,0,.38),
              0 10px 18px rgba(0,0,0,.34),
              0 28px 54px rgba(0,0,0,.40),
              0 45px 80px rgba(0,0,0,.17) !important;
          }

          /*
           * Crisp physical edge across every card. The scans themselves
           * often have dark borders, so this edge keeps them separated
           * from the charcoal environment.
           */
          .flip-card::after {
            box-shadow:
              inset 0 0 0 1px rgba(255,255,255,.18),
              inset 0 0 0 2px rgba(0,0,0,.07) !important;
          }

          /*
           * Make the card underneath read more clearly as an actual
           * second card in a stack, without increasing clutter.
           */
          .under-card {
            filter: brightness(.84) saturate(.90);
            box-shadow:
              0 0 0 1px rgba(255,255,255,.10),
              0 12px 24px rgba(0,0,0,.34),
              0 24px 46px rgba(0,0,0,.25) !important;
          }

          /*
           * Slight lift on arrival. Very small—this should register as
           * physical motion rather than an animation effect.
           */
          .card-drag-shell.motion-next .flip-card,
          .card-drag-shell.motion-prev .flip-card {
            animation: vcsPhysicalCardSettle 320ms
              cubic-bezier(.16,.78,.24,1);
          }

          @keyframes vcsPhysicalCardSettle {
            0% {
              filter: brightness(.96);
            }

            55% {
              filter: brightness(1.025);
            }

            100% {
              filter: brightness(1);
            }
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .card-drag-shell.motion-next .flip-card,
          .card-drag-shell.motion-prev .flip-card {
            animation: none !important;
          }
        }


        /* =========================================================
           VCS MOBILE META STACKING FIX V7
           Keep card depth without allowing it to obscure metadata.
           ========================================================= */

        @media (max-width: 560px) {
          /*
           * Card remains visually elevated, but its presentation layer
           * stays beneath the collector information that follows it.
           */
          .card-presentation {
            position: relative;
            z-index: 1;
          }

          .flip-wrap,
          .flip-scene {
            position: relative;
            z-index: 2;
          }

          /*
           * The active card MUST remain an absolute layer over the
           * under-card. Making this relative causes the under-card image
           * to show through while metadata remains tied to the current card,
           * and also breaks the physical swipe-away animation.
           */
          .card-drag-shell {
            position: absolute;
            inset: 0;
            z-index: 2;
          }

          /*
           * The metadata placard must always paint above the card,
           * its stack, and its large drop shadows.
           */
          .mobile-current-meta {
            position: relative;
            z-index: 20;
            isolation: isolate;
          }

          /*
           * Give the metadata a tiny physical separation from the
           * bottom edge of the card while keeping the screen compact.
           */
          .mobile-current-meta {
            margin-top: 7px !important;
          }

          /*
           * Prevent the decorative ambient/card-depth layers from
           * extending their paint over the information panel.
           */
          .card-presentation::before,
          .card-presentation::after {
            z-index: -1 !important;
          }

          /*
           * Preserve the strong card shadow, but pull its deepest
           * vertical reach back slightly so it reads as depth rather
           * than covering the text beneath it.
           */
          .vcs-pack-root:not(.has-prestige-need):not(.has-prestige-hit)
            .card-drag-shell .flip-card {
            box-shadow:
              0 0 0 1px rgba(255,255,255,.20),
              0 2px 4px rgba(0,0,0,.38),
              0 9px 17px rgba(0,0,0,.34),
              0 22px 42px rgba(0,0,0,.37),
              0 34px 60px rgba(0,0,0,.14) !important;
          }
        }


        /* =========================================================
           VCS MOBILE CONTROLS + META V8
           Restore metadata stacking fix + refine rip controls.
           ========================================================= */

        @media (max-width: 560px) {
          /*
           * Keep the physical card and its shadows underneath the
           * collector information panel.
           */
          .card-presentation {
            position: relative;
            z-index: 1;
          }

          .flip-wrap,
          .flip-scene {
            position: relative;
            z-index: 2;
          }

          /*
           * The active card MUST remain an absolute layer over the
           * under-card. Making this relative causes the under-card image
           * to show through while metadata remains tied to the current card,
           * and also breaks the physical swipe-away animation.
           */
          .card-drag-shell {
            position: absolute;
            inset: 0;
            z-index: 2;
          }

          .mobile-current-meta {
            position: relative;
            z-index: 20;
            isolation: isolate;
            margin-top: 7px !important;
          }

          .card-presentation::before,
          .card-presentation::after {
            z-index: -1 !important;
          }

          /*
           * Slightly contain the deepest shadow so it still gives
           * physical depth without painting over the player name.
           */
          .vcs-pack-root:not(.has-prestige-need):not(.has-prestige-hit)
            .card-drag-shell .flip-card {
            box-shadow:
              0 0 0 1px rgba(255,255,255,.20),
              0 2px 4px rgba(0,0,0,.38),
              0 9px 17px rgba(0,0,0,.34),
              0 22px 42px rgba(0,0,0,.37),
              0 34px 60px rgba(0,0,0,.14) !important;
          }

          /*
           * Controls:
           * Bigger directional arrows, quieter/smaller Flip control.
           */
          .mobile-card-controls {
            grid-template-columns: 44px minmax(0, 1fr) 44px !important;
            align-items: center;
          }

          .mobile-card-controls .btn:first-child::before,
          .mobile-card-controls .btn:last-child::before {
            font-size: 24px !important;
            font-weight: 600 !important;
            line-height: .9 !important;
          }

          .mobile-card-controls .btn.flip-control {
            justify-self: center;
            width: min(76%, 180px);
            min-height: 30px !important;
            padding: 3px 16px !important;
            font-size: 9px !important;
            font-weight: 650 !important;
          }
        }



        /* =========================================================
           VCS RIP / MOBILE EDITORIAL FINISH
           Card artwork is the primary surface; other elements are labels,
           hairlines, and quiet controls, not nested UI boxes.
           ========================================================= */
        @media (max-width: 560px) {
          .vcs-pack-root.is-opened {
            background:
              radial-gradient(ellipse 65% 55% at 50% 40%, rgba(183, 163, 120, .055), transparent 75%),
              #181a19 !important;
          }

          /* An edge-aligned collector readout instead of a floating pill. */
          .mobile-rip-hud {
            width: calc(100% - 22px) !important;
            max-width: 440px;
            min-height: 31px;
            height: 33px;
            box-sizing: border-box;
            margin: 0 auto 4px !important;
            padding: 0 3px 5px !important;
            display: flex;
            justify-content: flex-start;
            align-items: center;
            gap: 0;
            border: none !important;
            border-radius: 0 !important;
            background: transparent !important;
            backdrop-filter: none !important;
            box-shadow: none !important;
            position: relative;
          }

          .mobile-hud-item {
            padding: 0 12px 0 0 !important;
            gap: 5px;
            align-items: baseline;
          }
          .mobile-hud-item + .mobile-hud-item {
            border-left: 1px solid rgba(202, 192, 167, .23) !important;
            padding: 0 0 0 12px !important;
          }
          .mobile-hud-label {
            color: #898e84 !important;
            font-size: 9px !important;
            font-weight: 630 !important;
            letter-spacing: .075em !important;
          }
          .mobile-hud-value {
            color: #eeeae0 !important;
            font-size: 13px !important;
            font-weight: 670 !important;
            font-variant-numeric: tabular-nums;
            letter-spacing: -.018em;
          }
          .mobile-hud-value.negative { color: #daa69d !important; }
          .mobile-hud-value.positive { color: #b4d7ad !important; }
          .mobile-hud-card {
            margin: 0 0 0 auto !important;
            padding: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
            color: #d7bb7e !important;
            font-family: ui-monospace, "SFMono-Regular", Consolas, monospace;
            font-weight: 690 !important;
            font-size: 12px !important;
            font-variant-numeric: tabular-nums;
            letter-spacing: -.035em;
            white-space: nowrap;
          }
          .mobile-rip-progress-track {
            display: block;
            position: absolute;
            bottom: 0;
            left: 0;
            right: 0;
            height: 1px;
            background: rgba(205, 195, 165, .24);
            overflow: hidden;
            pointer-events: none;
          }
          .mobile-rip-progress-track span {
            display: block;
            height: 100%;
            background: #c8b079;
            transition: width 200ms ease;
          }

          /* Museum-style caption: a quiet separator rather than a dark tile. */
          .mobile-current-meta {
            width: calc(100% - 22px) !important;
            max-width: 440px;
            margin-top: 7px !important;
            padding: 8px 1px 3px !important;
            border: 0 !important;
            border-top: 1px solid rgba(205, 194, 163, .33) !important;
            border-radius: 0 !important;
            background: linear-gradient(180deg, #1b1e1b 0%, #1b1e1b 70%, #191c19 100%) !important;
            box-shadow: none !important;
          }
          .mobile-current-title {
            color: #f2eee5 !important;
            font-size: 15px !important;
            font-weight: 680 !important;
            line-height: 1.2 !important;
            letter-spacing: -.022em !important;
          }
          .mobile-current-sub {
            margin-top: 2px !important;
            color: #a9ada2 !important;
            font-size: 10px !important;
            font-weight: 500 !important;
            letter-spacing: .005em;
          }
          .mobile-current-bottom {
            margin-top: 6px !important;
            gap: 10px !important;
            align-items: baseline !important;
          }
          .mobile-current-tags { gap: 7px !important; }
          .mobile-current-type,
          .mobile-current-type.special {
            padding: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
            color: #9fa69b !important;
            font-size: 9px !important;
            font-weight: 670 !important;
            letter-spacing: .09em;
            text-transform: uppercase;
            line-height: 1.25;
          }
          .mobile-current-type.special { color: #d1bb88 !important; }
          .mobile-current-stats {
            gap: 10px !important;
            color: #9da49a !important;
            font-size: 10px !important;
            font-weight: 530 !important;
            font-variant-numeric: tabular-nums;
          }
          .mobile-current-stats b {
            color: #ede8dc !important;
            font-size: 12px !important;
            font-weight: 700 !important;
          }
          .mobile-prestige-note {
            margin-top: 6px !important;
            border-radius: 2px !important;
            font-size: 10px !important;
          }

          /* Keep the gesture hint, but take the extra black pill off the art. */
          .mobile-swipe-hint {
            padding: 2px 4px !important;
            bottom: 8px !important;
            border: 0 !important;
            border-radius: 0 !important;
            background: transparent !important;
            backdrop-filter: none !important;
            box-shadow: none !important;
            color: #fff9ea !important;
            text-shadow: 0 1px 6px #000, 0 1px 2px #000;
            font-size: 8px !important;
            font-weight: 650 !important;
            letter-spacing: .095em !important;
            opacity: .65 !important;
          }

          /* Touch-size arrow targets without chunky button outlines. */
          .mobile-card-controls {
            width: calc(100% - 22px) !important;
            max-width: 440px;
            grid-template-columns: 48px minmax(0, 1fr) 48px !important;
            gap: 0 !important;
            align-items: center;
            margin: 3px auto 0 !important;
          }
          .mobile-card-controls .btn,
          .mobile-card-controls .btn.flip-control {
            min-height: 42px !important;
            border: none !important;
            border-radius: 0 !important;
            background: transparent !important;
            box-shadow: none !important;
            color: #c5cabd !important;
            padding: 3px 4px !important;
            -webkit-tap-highlight-color: transparent;
          }
          .mobile-card-controls .btn:first-child,
          .mobile-card-controls .btn:last-child {
            width: 48px;
            justify-self: center;
            color: #d1bd8e !important;
          }
          .mobile-card-controls .btn:first-child::before,
          .mobile-card-controls .btn:last-child::before {
            font-size: 28px !important;
            font-weight: 350 !important;
            line-height: 1 !important;
          }
          .mobile-card-controls .btn.flip-control {
            width: min(57%, 136px) !important;
            justify-self: center;
            min-height: 40px !important;
            border-top: 1px solid rgba(200, 183, 141, .4) !important;
            border-bottom: 1px solid rgba(200, 183, 141, .12) !important;
            color: #f1e6d1 !important;
            font-size: 11px !important;
            font-weight: 680 !important;
            letter-spacing: .08em;
            text-transform: uppercase;
          }
          .mobile-card-controls .btn:hover:not(:disabled),
          .mobile-card-controls .btn:active:not(:disabled) {
            color: #fff1cd !important;
            background: rgba(215,187,126,.06) !important;
          }
          .mobile-card-controls .btn:disabled {
            opacity: .28 !important;
          }
          .mobile-card-controls .btn:focus-visible {
            outline: 2px solid #d7bb7e !important;
            outline-offset: 0 !important;
          }

          /* No adjustments to flip geometry, swipe physics, rare-card
             illumination, pack summary, or desktop layouts. */
        }
        @media (max-width: 560px) and (max-height: 720px) {
          .mobile-current-meta { padding: 6px 1px 1px !important; }
          .mobile-current-bottom { margin-top: 4px !important; }
          .mobile-card-controls .btn,
          .mobile-card-controls .btn.flip-control { min-height: 36px !important; }
          .mobile-rip-hud { margin-bottom: 2px !important; }
        }
        @media (prefers-reduced-motion: reduce) {
          .mobile-rip-progress-track span { transition: none !important; }
        }

        /* A direct, exact-box destination after ripping a tracked box pack. */
        .summary-actions .summary-view-box {
          border-color: #998256;
          color: #e9d6a8;
          background: #302e25;
          font-weight: 750;
        }
        .summary-actions .summary-view-box:hover {
          background: #3c382a;
          border-color: #c9ac70;
        }
        @media (max-width: 560px) {
          .summary-actions.has-box-shortcut {
            display: grid;
            grid-template-columns: repeat(6, minmax(0, 1fr));
            gap: 8px;
          }
          .summary-actions.has-box-shortcut > .btn {
            width: 100%;
            min-width: 0;
            min-height: 43px;
            padding: 8px 5px;
            text-align: center;
          }
          .summary-actions.has-box-shortcut > .btn:nth-child(-n + 2) {
            grid-column: span 3;
          }
          .summary-actions.has-box-shortcut > .btn:nth-child(n + 3) {
            grid-column: span 2;
          }
        }

      `}</style>

      <div className="vcs-pack-wrap">
        <div className="vcs-pack-hero">
          <div className="vcs-pack-title">
            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <Link
                href="/inventory"
                className="btn ghost"
                style={{ fontWeight: 950 }}
              >
                ← Inventory
              </Link>

              <span className="pill">Open Pack</span>
            </div>

            <h1>{titleText}</h1>

            <div className="sub">
              Take your time. Flip through the pack and enjoy the rip.
            </div>
          </div>

          <div className="vcs-pack-actions">
            {opened ? (
              <>
                <span className="pill">{progressText}</span>

                <button
                  className="btn"
                  onClick={() => setFlipped((x) => !x)}
                  disabled={!current}
                >
                  {flipped ? "Show Front" : "Flip (F)"}
                </button>

                <div className="nav-buttons">
                  <button
                    className="btn"
                    onClick={prev}
                    disabled={!canPrev}
                  >
                    ← Prev
                  </button>

                  <button
                    className="btn"
                    onClick={next}
                    disabled={!canNext}
                  >
                    Next →
                  </button>
                </div>
              </>
            ) : (
              <Link href="/shop" className="btn">
                Shop →
              </Link>
            )}
          </div>
        </div>

        {error && (
          <div
            className={cx("alert", "err")}
            style={{ marginTop: 12 }}
          >
            {error}
          </div>
        )}

        <div className="vcs-pack-stage">
          {!opened ? (
            <div className="preopen-shell">
              <div className="preopen-copy">
                This will open <b>1 pack</b> from your sealed inventory
                and add the cards to your collection.
              </div>

              <div className="preopen-body">
                {metaLoading ? (
                  <div
                    className="panel preopen-pack-panel"
                    style={{ width: 280 }}
                  >
                    <div className="panel-title">Pack art</div>
                    <div
                      style={{
                        color: colors.subtext,
                        fontWeight: 850,
                      }}
                    >
                      (Loading…)
                    </div>
                  </div>
                ) : packImageUrl ? (
                  <div className="panel preopen-pack-panel">
                    <div className="panel-title">Pack art</div>
                    <img
                      className="pack-img"
                      src={packImageUrl}
                      alt="Pack"
                    />
                  </div>
                ) : (
                  <div
                    className="panel preopen-pack-panel"
                    style={{ width: 280 }}
                  >
                    <div className="panel-title">Pack art</div>
                    <div
                      style={{
                        color: colors.subtext,
                        fontWeight: 850,
                      }}
                    >
                      (No pack image set)
                    </div>
                  </div>
                )}

                <div className="panel preopen-ready-panel">
                  <div className="panel-title">Ready?</div>

                  <div
                    className="preopen-ready-copy"
                    style={{
                      color: colors.text,
                      fontWeight: 900,
                      fontSize: 14,
                      lineHeight: 1.4,
                    }}
                  >
                    Tap <b>Open 1 Pack</b> to rip.
                  </div>

                  <div
                    style={{
                      marginTop: 10,
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      className="btn primary"
                      onClick={openPack}
                      disabled={loading || !!summaryBusy || gradingSubmitting || !productId}
                    >
                      {loading ? "Opening…" : "Open 1 Pack"}
                    </button>

                    <div
                      className="hint"
                      style={{ alignItems: "center" }}
                    >
                      <span>
                        Tip: <kbd>Space</kbd>, <kbd>←</kbd>/
                        <kbd>→</kbd>, <kbd>F</kbd>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={containerRef}
              tabIndex={-1}
              style={{ outline: "none", height: "100%" }}
            >
              <div className="mobile-rip-hud">
                <div className="mobile-hud-item">
                  <div className="mobile-hud-label">Value</div>
                  <div className="mobile-hud-value">
                    {money(revealedValue)}
                  </div>
                </div>

                <div className="mobile-hud-item">
                  <div className="mobile-hud-label">Net</div>
                  <div
                    className={cx(
                      "mobile-hud-value",
                      valueTone === "positive" && "positive",
                      valueTone === "negative" && "negative"
                    )}
                  >
                    {packDelta > 0 ? "+" : ""}
                    {money(packDelta)}
                  </div>
                </div>

                <div className="mobile-hud-card" aria-label={"Card " + mobileProgressText.replace("/", " of ")}>
                  {mobileProgressText}
                </div>
                <div className="mobile-rip-progress-track" aria-hidden="true">
                  <span style={{ width: cards.length ? ((idx + 1) / cards.length) * 100 + "%" : "0%" }} />
                </div>
              </div>

              <div className="controls-row">
                <div className="controls-left">
                  <div className="hint">
                    <span>
                      <kbd>Space</kbd> advance
                    </span>

                    <span>
                      <kbd>←</kbd>/<kbd>→</kbd> navigate
                    </span>

                    <span>
                      <kbd>F</kbd> flip
                    </span>

                    <span style={{ opacity: 0.85 }}>
                      • click the card to flip
                    </span>
                  </div>
                </div>

                <span className="pill">{progressText}</span>
              </div>

              <div
                className={cx(
                  "value-box",
                  "desktop-value",
                  valueTone === "positive" && "positive",
                  valueTone === "negative" && "negative",
                  valueTone === "neutral" && "neutral"
                )}
              >
                <div className="value-grid">
                  <div className="value-head">
                    Running pack value
                  </div>

                  <div className="value-main">
                    {money(revealedValue)}
                  </div>

                  <div className="value-sub">
                    Pack price: <b>{money(packPrice)}</b>
                    {" • "}
                    Difference:{" "}
                    <span
                      className={
                        valueTone === "positive"
                          ? "value-positive"
                          : valueTone === "negative"
                            ? "value-negative"
                            : "value-neutral"
                      }
                    >
                      {packDelta > 0 ? "+" : ""}
                      {money(packDelta)}
                    </span>
                  </div>
                </div>
              </div>

              {mismatch && (
                <div
                  className={cx("alert", "warn")}
                  style={{ marginBottom: 12 }}
                >
                  Heads up: server returned{" "}
                  <b>{data?.cards.length}</b> cards but product says{" "}
                  <b>{data?.cardsPerPack}</b>.
                </div>
              )}

              <div className="open-grid">
                <div className="panel card-panel">
                  <div className="panel-title">Current card</div>

                  <div className="card-presentation">
                    <div
                      className="flip-wrap"
                      onPointerDown={handleCardPointerDown}
                      onPointerMove={handleCardPointerMove}
                      onPointerUp={handleCardPointerUp}
                      onPointerCancel={handleCardPointerCancel}
                      title="Tap to flip. Swipe left/right to move through the pack."
                    >
                      <div className="flip-scene">
                        {currentHitPrestige &&
                        currentPrestigeBannerLabel ? (
                          <div className="flip-banner">
                            {currentPrestigeBannerLabel}
                          </div>
                        ) : null}

                        {currentHasPrestigeProgress &&
                        !currentHitPrestige &&
                        current?.prestigeTargetLevel ? (
                          <div className="prestige-needed-plaque">
                            <span>PRESTIGE ×{current.prestigeTargetLevel}</span>
                            <strong>NEEDED</strong>
                          </div>
                        ) : null}

                        <div
                          className={cx(
                            "flip-celebration",
                            currentHitPrestige && "active"
                          )}
                        />

                        {currentHitPrestige &&
                        current?.prestigeTargetLevel ? (
                          <div
                            className="prestige-level-up-moment"
                            role="status"
                            aria-live="polite"
                          >
                            <span>PRESTIGE ADVANCED</span>
                            <strong>×{current.prestigeTargetLevel}</strong>
                            <small>Set completion level increased</small>
                          </div>
                        ) : null}

                        <div
                          className={cx(
                            "insert-aura",
                            currentIsSpecial &&
                              !currentHitPrestige &&
                              "active"
                          )}
                        />

                        {underCard ? (
                          <div
                            className="under-card-shell"
                            style={{
                              transform: `translate3d(0, ${underTranslateY}px, 0) scale(${underScale})`,
                              opacity: 0.94 + underProgress * 0.06,
                            }}
                            aria-hidden="true"
                          >
                            <div className="under-card">
                              {underCard.frontImageUrl ? (
                                <OrientedCardImage
                                  src={underCard.frontImageUrl}
                                  alt=""
                                  priority="low"
                                />
                              ) : (
                                <div className="img-missing">
                                  (No front image)
                                </div>
                              )}
                            </div>
                          </div>
                        ) : null}

                        <div
                          key={`${current?.id ?? "none"}-${idx}`}
                          className={cx(
                            "card-drag-shell",
                            isDragging && "dragging",
                            swipeCommit && "committing",
                            cardMotion === "next" && "motion-next",
                            cardMotion === "prev" && "motion-prev"
                          )}
                          style={{
                            transform: `translate3d(${dragX}px, 0, 0) rotate(${dragRotation}deg)`,
                          }}
                        >
                          <div
                            className={cx(
                              "flip-card",
                              flipped && "is-flipped",
                              currentHitPrestige && "prestige-hit"
                            )}
                          >
                            <div className="face front">
                              {cardFront ? (
                                <OrientedCardImage
                                  src={cardFront}
                                  alt="Card front"
                                  priority="high"
                                />
                              ) : (
                                <div className="img-missing">
                                  (No front image)
                                </div>
                              )}
                            </div>

                            <div className="face back">
                              {cardBack ? (
                                <OrientedCardImage
                                  src={cardBack}
                                  alt="Card back"
                                  priority="low"
                                />
                              ) : (
                                <div className="img-missing">
                                  <span className="stack-empty-icon" aria-hidden="true">▤</span>
                          <span>Card back scan unavailable</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mobile-swipe-hint">
                      Swipe • tap to flip
                    </div>
                  </div>

                  <div className="mobile-current-meta">
                    <div className="mobile-current-title">
                      {cardTitle}
                    </div>

                    <div className="mobile-current-sub">
                      {subline}
                    </div>

                    <div className="mobile-current-bottom">
                      <div className="mobile-current-tags">
                        <span
                          className={cx(
                            "mobile-current-type",
                            current?.isInsert && "special"
                          )}
                        >
                          {current?.isInsert
                            ? currentInsertLabel || "Insert"
                            : "Base"}
                        </span>

                        {current?.isInsert &&
                        currentInsertOddsLabel ? (
                          <span className="mobile-current-type special">
                            {currentInsertOddsLabel}
                          </span>
                        ) : null}
                      </div>

                      <div className="mobile-current-stats">
                        <span>
                          <b>{money(current?.bookValue)}</b>
                        </span>

                        <span>
                          Yours <b>{current ? collectionCount(current) : "—"}</b>
                        </span>
                      </div>
                    </div>

                    {currentHasPrestigeProgress &&
                    currentPrestigeProgressLabel ? (
                      <div
                        className={cx(
                          "mobile-prestige-note",
                          currentHitPrestige && "hit"
                        )}
                      >
                        {currentHitPrestige
                          ? `★ ${currentPrestigeProgressLabel} — this card completed it.`
                          : `★ ${currentPrestigeProgressLabel}`}
                      </div>
                    ) : null}
                  </div>

                  <div className="mobile-card-controls">
                    <button
                      type="button"
                      className="btn"
                      aria-label="Previous card"
                      title="Previous card"
                      onClick={prev}
                      disabled={!canPrev || Boolean(swipeCommit)}
                    >
                      ← Prev
                    </button>

                    <button
                      type="button"
                      className="btn flip-control"
                      aria-label={flipped ? "Show card front" : "Flip card to back"}
                      title={flipped ? "Show card front" : "Flip card to back"}
                      onClick={() => setFlipped((x) => !x)}
                      disabled={!current || Boolean(swipeCommit)}
                    >
                      {flipped ? "Front" : "Flip"}
                    </button>

                    <button
                      type="button"
                      className="btn"
                      aria-label="Next card"
                      title="Next card"
                      onClick={next}
                      disabled={!canNext || Boolean(swipeCommit)}
                    >
                      Next →
                    </button>
                  </div>
                </div>

                <div
                  className={cx(
                    "panel",
                    "stack-panel",
                    isDone && "done"
                  )}
                >
                  <div className="panel-title">
                    Opened stack (top card back)
                  </div>

                  <div className="stack-mini">
                    <div className="stack-top">
                      {prevCard?.backImageUrl ? (
                        <img
                          src={prevCard.backImageUrl}
                          alt="Top of stack (back)"
                        />
                      ) : prevCard ? (
                        <div className="stack-placeholder">
                          (No back image)
                        </div>
                      ) : (
                        <div className="stack-placeholder">
                          <span className="stack-empty-icon" aria-hidden="true">▤</span>
                          <span>No cards in stack yet</span>
                        </div>
                      )}
                    </div>

                    {stack.length > 1 && (
                      <div
                        className="stack-fan"
                        aria-hidden="true"
                      >
                        {stack.slice(0, -1).map((c, i) => {
                          const offset =
                            (stack.length - 2 - i) * 10;

                          return (
                            <div
                              key={c.id}
                              className="stack-chip"
                              style={{
                                left: offset,
                                top: offset,
                              }}
                              title={`#${c.cardNumber} — ${c.player}`}
                            >
                              Back
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="panel details-panel">
                  <div className="panel-title">Details</div>

                  <div className="stat-title">{cardTitle}</div>

                  <div className="stat-sub">{subline}</div>

                  <div className="kv kv-card-details">
                    <div className="kv-type-line">
                      <span className="kv-label">CARD TYPE</span>
                      <span className="kv-type-value">
                        {current?.isInsert
                          ? `Insert${currentInsertLabel ? ` • ${currentInsertLabel}` : ""}`
                          : "Base"}
                      </span>
                    </div>
                    {current?.isInsert && currentInsertOddsLabel ? (
                      <div className="kv-type-line">
                        <span className="kv-label">PACK ODDS</span>
                        <span className="kv-type-value">{currentInsertOddsLabel}</span>
                      </div>
                    ) : null}
                    <div className="kv-owned-grid">
                      <div>
                        <span className="kv-label">CARD VALUE</span>
                        <strong>{money(current?.bookValue)}</strong>
                      </div>
                      <div>
                        <span className="kv-label">IN COLLECTION</span>
                        <strong>×{current ? collectionCount(current) : "—"}</strong>
                      </div>
                    </div>
                  </div>

                  {currentHasPrestigeProgress &&
                  currentPrestigeProgressLabel ? (
                    <div
                      className={cx(
                        "prestige-progress-box",
                        currentHitPrestige && "hit"
                      )}
                    >
                      <div className="prestige-progress-title">
                        {currentHitPrestige
                          ? "Prestige reached"
                          : "Prestige progress"}
                      </div>

                      <div className="prestige-progress-main">
                        {currentPrestigeProgressLabel}
                      </div>

                      <div className="prestige-progress-sub">
                        {currentHitPrestige
                          ? `This was the final card needed to reach Prestige x${current?.prestigeTargetLevel}.`
                          : `This card was one of the copies you still needed for Prestige x${current?.prestigeTargetLevel}.`}
                      </div>
                    </div>
                  ) : null}

                  {packImageUrl ? (
                    <div className="pack-art">
                      <div className="panel-title">Pack art</div>

                      <img
                        className="pack-img"
                        src={packImageUrl}
                        alt="Pack"
                      />
                    </div>
                  ) : null}
                </div>
              </div>

              {isDone && (
                <div className="summary">
                  <div className="summary-heading-row">
                    <div>
                      <div className="summary-eyebrow">
                        Rip complete
                      </div>

                      <h3>Pack complete</h3>

                      <div className="summary-count">
                        {cards.length}{" "}
                        {cards.length === 1 ? "card" : "cards"} added
                        to your collection.
                      </div>
                    </div>

                    <div className="summary-totals">
                      <div className="summary-total-item">
                        <span className="summary-total-label">
                          Value
                        </span>

                        <span className="summary-total-value">
                          {money(revealedValue)}
                        </span>
                      </div>

                      <div className="summary-total-item">
                        <span className="summary-total-label">
                          Cost
                        </span>

                        <span className="summary-total-value">
                          {money(packPrice)}
                        </span>
                      </div>

                      <div className="summary-total-item">
                        <span className="summary-total-label">
                          Net
                        </span>

                        <span
                          className={cx(
                            "summary-total-value",
                            packDelta > 0 && "positive",
                            packDelta < 0 && "negative"
                          )}
                        >
                          {packDelta > 0 ? "+" : ""}
                          {money(packDelta)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <ol className="summary-list">
                    {cards.map((c, rowIndex) => {
                      const insertLabel = getInsertLabel(c);
                      const insertOddsLabel =
                        getInsertOddsLabel(c);
                      const prestigeProgressLabel =
                        getPrestigeProgressLabel(c);

                      const contextParts = [
                        c.team,
                        insertLabel,
                        insertOddsLabel
                          ? `Odds ${insertOddsLabel}`
                          : null,
                      ].filter(Boolean);

                      return (
                        <li className="summary-card-item" key={String(c.id) + "-" + rowIndex}>
                          <Link
                            href={`/cards/${c.id}`}
                            className="summary-card-link"
                          >
                            <div className="summary-card-row">
                              <div className="summary-card-thumb">
                                {c.frontImageUrl ? (
                                  <OrientedCardImage
                                    src={c.frontImageUrl}
                                    alt={c.player}
                                    loading="lazy"
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: "100%",
                                      height: "100%",
                                      display: "grid",
                                      placeItems: "center",
                                      fontSize: 9,
                                      fontWeight: 900,
                                      color: colors.subtext,
                                      background: colors.soft,
                                      textAlign: "center",
                                      padding: 4,
                                    }}
                                  >
                                    No Image
                                  </div>
                                )}
                              </div>

                              <div className="summary-card-main">
                                <div className="summary-card-title">
                                  #{c.cardNumber} — {c.player}
                                </div>

                                {contextParts.length > 0 ? (
                                  <div className="summary-card-sub">
                                    {contextParts.join(" • ")}
                                  </div>
                                ) : null}
                                {(auctionCount(c) > 0 || gradingCount(c) > 0) ? (
                                  <div className="summary-card-presence">
                                    {[
                                      auctionCount(c) > 0 ? auctionCount(c) + " at auction" : null,
                                      gradingCount(c) > 0 ? gradingCount(c) + " in grading" : null,
                                    ].filter(Boolean).join(" · ")}
                                  </div>
                                ) : null}

                                {c.isNeededForNextPrestige &&
                                prestigeProgressLabel ? (
                                  <div
                                    className={cx(
                                      "summary-card-note",
                                      c.hitNextPrestigeWithThisCard &&
                                        "hit"
                                    )}
                                  >
                                    {c.hitNextPrestigeWithThisCard
                                      ? `${prestigeProgressLabel} • Reached`
                                      : prestigeProgressLabel}
                                  </div>
                                ) : null}
                              </div>

                              <div className="summary-card-value">
                                <div className="summary-card-value-main">
                                  {money(c.bookValue)}
                                </div>

                                <div className="summary-card-value-sub">
                                  Yours {collectionCount(c)}
                                </div>

                                {/* Tap the row for Card Details, or use the action menu. */}
                              </div>
                            </div>
                          </Link>
                          <details
                            className={cx("summary-card-menu", rowIndex >= cards.length - 2 && "align-up")}
                          >
                            <summary
                              aria-label={"Actions for " + c.player + ", card " + c.cardNumber}
                              title="Card actions"
                            >
                              •••
                            </summary>
                            <div className="summary-card-menu-options">
                              <Link href={"/cards/" + c.id}>Card Details</Link>
                              <button
                                type="button"
                                disabled={!!summaryBusy || gradingSubmitting || !!summaryFeedback[c.id]?.offerActive}
                                onClick={(event) => {
                                  event.currentTarget.closest("details")?.removeAttribute("open");
                                  void runSummaryAction(c.id, "offer");
                                }}
                              >
                                {summaryBusy?.cardId === c.id && summaryBusy.action === "offer"
                                  ? "Requesting…"
                                  : summaryFeedback[c.id]?.offerActive
                                    ? "Offer Active"
                                    : "Request Offer"}
                              </button>
                              <button
                                type="button"
                                disabled={!!summaryBusy || gradingSubmitting}
                                onClick={(event) => {
                                  event.currentTarget.closest("details")?.removeAttribute("open");
                                  void runSummaryAction(c.id, "auction");
                                }}
                              >
                                {summaryBusy?.cardId === c.id && summaryBusy.action === "auction"
                                  ? "Creating Auction…"
                                  : "Create Auction"}
                              </button>
                              <button
                                type="button"
                                disabled={!!summaryBusy || gradingSubmitting}
                                onClick={event => {
                                  event.currentTarget.closest("details")?.removeAttribute("open");
                                  void openGradingPanel(c.id);
                                }}
                              >
                                Submit to Grading
                              </button>
                            </div>
                          </details>
                          {gradingCardId === c.id ? (
                            <section
                              className="summary-grading-panel"
                              aria-label={"Grade " + c.player + " from pack summary"}
                            >
                              <div className="summary-grading-top">
                                <strong>Grade #{c.cardNumber} — {c.player}</strong>
                                <button
                                  className="summary-grading-close"
                                  type="button"
                                  disabled={gradingSubmitting}
                                  onClick={closeGradingPanel}
                                >
                                  Close ×
                                </button>
                              </div>
                              {gradingLoading ? (
                                <p className="summary-grading-status" role="status">
                                  Checking available raw copies…
                                </p>
                              ) : gradingError ? (
                                <div>
                                  <p className="summary-grading-status error" role="alert">
                                    {gradingError}
                                  </p>
                                  <button
                                    className="summary-grading-retry"
                                    type="button"
                                    onClick={() => void openGradingPanel(c.id)}
                                  >
                                    Retry
                                  </button>
                                </div>
                              ) : gradingAvailable === 0 ? (
                                <p className="summary-grading-status">
                                  No raw copies available to grade. Auction-listed copies are reserved.
                                </p>
                              ) : gradingAvailable !== null ? (
                                <SubmitForGradingButton
                                  key={c.id}
                                  cardId={c.id}
                                  rawQuantity={gradingAvailable}
                                  bookValue={gradingBookValue ?? c.bookValue}
                                  player={c.player}
                                  cardNumber={c.cardNumber}
                                  onSubmittingChange={setGradingSubmitting}
                                  onSubmitted={quantity => handleGradingSubmitted(c.id, quantity)}
                                />
                              ) : null}
                            </section>
                          ) : null}
                          {summaryFeedback[c.id]?.message ? (
                            <div
                              className={cx("summary-card-feedback", summaryFeedback[c.id].error && "error")}
                              role="status"
                            >
                              {summaryFeedback[c.id].error
                                ? summaryFeedback[c.id].message
                                : [
                                    summaryFeedback[c.id].auctions > 0
                                      ? "Auctioned " + summaryFeedback[c.id].auctions
                                        + (summaryFeedback[c.id].auctions === 1 ? " copy" : " copies")
                                      : null,
                                    summaryFeedback[c.id].offerActive ? "Offer active" : null,
                                    summaryFeedback[c.id].gradingSubmitted > 0
                                      ? "Sent " + summaryFeedback[c.id].gradingSubmitted + " to grading"
                                      : null,
                                  ].filter(Boolean).join(" · ") || summaryFeedback[c.id].message}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>

                  <div className={cx("summary-actions", data?.ripBoxId != null && "has-box-shortcut")}>
                    <button
                      className="btn primary"
                      onClick={openPack}
                      disabled={loading || !!summaryBusy || gradingSubmitting || !productId}
                    >
                      {loading ? "Opening…" : "Open Another"}
                    </button>

                    {data?.ripBoxId != null ? (
                      <Link
                        href={`/analytics/boxes/${data.ripBoxId}`}
                        className="btn summary-view-box"
                        aria-label={`View box #${data.ripBoxId} in Analytics`}
                      >
                        View Box #{data.ripBoxId} ↗
                      </Link>
                    ) : null}

                    <Link href="/inventory" className="btn">
                      Inventory
                    </Link>

                    <Link
                      href={`/checklist/${encodeURIComponent(
                        productId
                      )}`}
                      className="btn"
                    >
                      Checklist
                    </Link>
                    <Link className="btn" href={binderHref(productId)}>
                      ◫ Binder
                    </Link>
                  </div>
                </div>
              )}

              <div className="footer-tip">
                Tip: tap the card to flip. Swipe or use the arrow
                controls to move through the pack.
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
