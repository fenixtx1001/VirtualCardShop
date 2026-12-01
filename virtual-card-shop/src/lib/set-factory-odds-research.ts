/**
 * Set Factory research gate for NEW product sets. A single integer 1:X
 * cannot encode hobby/retail, multiple series, guaranteed slots or mail-ins.
 * Since packs are currently the only VCS card introduction method, authentic
 * non-pack card issues default to explicit VCS_ONLY chase odds, not EXCLUDED.
 */
export type OddsResearch = {
  status: "PUBLISHED" | "ESTIMATED" | "VCS_ONLY" | "EXCLUDED";
  sourceUrl?: string | null;
  evidence: string;
  estimateMethod?: string | null;
  packFormat: string;
  /** Historical channel: e.g. mail-in, retail only, dealer sample. */
  originalDistribution?: string | null;
  /** Exclusions require an intentional reason, not merely unusual distribution. */
  excludedBecause?: "NON_CARD" | "OWNER_EXCLUDED";
};

const documented = (value: unknown) => typeof value === "string" && value.trim().length >= 8;
const validUrl = (value: unknown) => typeof value === "string" && /^https?:\/\/[^/\s]+\.[^/\s]+/i.test(value.trim());

export function validateOddsResearch(args: {
  id: string;
  isBase: boolean;
  oddsPerPack: number | null | undefined;
  oddsResearch: OddsResearch | null | undefined;
}): void {
  const { id, isBase, oddsPerPack, oddsResearch } = args;
  if (isBase) return;
  if (!oddsResearch) {
    throw new Error(id + ": new insert/parallel requires oddsResearch (PUBLISHED, ESTIMATED, VCS_ONLY or EXCLUDED).");
  }
  if (!["PUBLISHED", "ESTIMATED", "VCS_ONLY", "EXCLUDED"].includes(oddsResearch.status)) {
    throw new Error(id + ": oddsResearch.status must be PUBLISHED, ESTIMATED, VCS_ONLY or EXCLUDED.");
  }
  if (!documented(oddsResearch.evidence) || !documented(oddsResearch.packFormat)) {
    throw new Error(id + ": source/evidence and original packFormat are required.");
  }
  if (oddsResearch.status === "EXCLUDED") {
    if (oddsPerPack != null) {
      throw new Error(id + ": EXCLUDED must keep oddsPerPack null: never seed non-pack collectibles.");
    }
    if (!["NON_CARD", "OWNER_EXCLUDED"].includes(oddsResearch.excludedBecause ?? "")) {
      throw new Error(id + ": EXCLUDED requires excludedBecause NON_CARD or OWNER_EXCLUDED. Nonstandard distribution is not enough.");
    }
    return;
  }
  if (!Number.isSafeInteger(oddsPerPack) || (oddsPerPack ?? 0) < 1) {
    throw new Error(id + ": PUBLISHED/ESTIMATED/VCS_ONLY insert needs positive integer oddsPerPack.");
  }
  if (oddsResearch.status === "PUBLISHED") {
    if (!validUrl(oddsResearch.sourceUrl)) {
      throw new Error(id + ": PUBLISHED odds need a public sourceUrl. Unsourced values must be ESTIMATED.");
    }
  } else if (!documented(oddsResearch.estimateMethod)) {
    throw new Error(id + ": ESTIMATED/VCS_ONLY odds require an explainable estimateMethod.");
  }
  if (oddsResearch.status === "VCS_ONLY" && !documented(oddsResearch.originalDistribution)) {
    throw new Error(id + ": VCS_ONLY must retain the real historical distribution in originalDistribution.");
  }
}
