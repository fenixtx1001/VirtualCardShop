/**
 * Set Factory research gate for NEW product sets. A single integer 1:X
 * cannot encode hobby/retail, multiple series, guaranteed slots or mail-ins.
 */
export type OddsResearch = {
  status: "PUBLISHED" | "ESTIMATED" | "EXCLUDED";
  sourceUrl?: string | null;
  evidence: string;
  estimateMethod?: string | null;
  packFormat: string;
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
    throw new Error(id + ": new insert/parallel requires oddsResearch (PUBLISHED, ESTIMATED or EXCLUDED).");
  }
  if (!["PUBLISHED", "ESTIMATED", "EXCLUDED"].includes(oddsResearch.status)) {
    throw new Error(id + ": oddsResearch.status must be PUBLISHED, ESTIMATED or EXCLUDED.");
  }
  if (!documented(oddsResearch.evidence) || !documented(oddsResearch.packFormat)) {
    throw new Error(id + ": source/evidence and original packFormat are required.");
  }
  if (oddsResearch.status === "EXCLUDED") {
    if (oddsPerPack != null) {
      throw new Error(id + ": EXCLUDED must keep oddsPerPack null: never seed non-pack collectibles.");
    }
    return;
  }
  if (!Number.isSafeInteger(oddsPerPack) || (oddsPerPack ?? 0) < 1) {
    throw new Error(id + ": PUBLISHED/ESTIMATED insert needs positive integer oddsPerPack.");
  }
  if (oddsResearch.status === "PUBLISHED") {
    if (!validUrl(oddsResearch.sourceUrl)) {
      throw new Error(id + ": PUBLISHED odds need a public sourceUrl. Unsourced values must be ESTIMATED.");
    }
  } else if (!documented(oddsResearch.estimateMethod)) {
    throw new Error(id + ": ESTIMATED odds require an explainable estimateMethod.");
  }
}
