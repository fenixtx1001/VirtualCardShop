export const DONRUSS_PREFERRED_1997 = "1997_Donruss_Preferred_Baseball";
export const PREFERRED_CARDS_PER_TIN = 5;

export const preferredFinishes = ["Bronze", "Silver", "Gold", "Platinum"] as const;
export type PreferredFinish = (typeof preferredFinishes)[number];
export const preferredFinishCounts = { Bronze: 100, Silver: 60, Gold: 30, Platinum: 10 };

export const preferredBaseOdds = { Silver: 3, Gold: 12, Platinum: 48 };
// The original tin prints approximately one insert per four tins. Estimate
// the named print runs at the documented Hobby scale and allocate the balance
// to the four die-cut finishes.
export const preferredOverallInsertRate = 1 / 4;
const preciousMetalsOdds = 288;
const staremastersOdds = 24;
const xPonentialPowerOdds = 12;
const preferredDieCutRate = preferredOverallInsertRate
  - 1 / preciousMetalsOdds - 1 / staremastersOdds - 1 / xPonentialPowerOdds;
export const preferredDieCutWeights = { Bronze: 96, Silver: 12, Gold: 4, Platinum: 1 };
const preferredDieCutWeight = Object.values(preferredDieCutWeights).reduce((sum, weight) => sum + weight, 0);

export const preferredSetRules = {
  Base: { count: 200, odds: null },
  Cut_to_the_Chase: { count: 200, odds: Math.round(1 / preferredDieCutRate) },
  Precious_Metals: { count: 25, odds: preciousMetalsOdds },
  Staremasters: { count: 20, odds: staremastersOdds },
  X_Ponential_Power: { count: 20, odds: xPonentialPowerOdds },
} as const;
export type PreferredSetKey = keyof typeof preferredSetRules;
export const preferredSetKeys = Object.keys(preferredSetRules) as PreferredSetKey[];
export const preferredSetId = (key: PreferredSetKey) => `${DONRUSS_PREFERRED_1997}_${key}`;

type SetConfig = { id: string; isBase: boolean; isInsert: boolean; oddsPerPack: number | null };
type Card = { productSetId: string | null; cardNumber: string; variant: string | null };
type PricedCard = Card & { bookValue: number };
type Slot = { pool: string; rate: number };
const poolKey = (key: PreferredSetKey, finish?: PreferredFinish) => finish ? `${key}/${finish}` : key;
const bronzePool = poolKey("Base", "Bronze");

const baseSlots: Slot[] = Object.entries(preferredBaseOdds).map(([finish, odds]) => ({
  pool: poolKey("Base", finish as PreferredFinish),
  rate: 1 / odds,
}));

export const preferredDieCutSlots = preferredFinishes.map((finish) => ({
  pool: poolKey("Cut_to_the_Chase", finish),
  rate: preferredDieCutRate * preferredDieCutWeights[finish] / preferredDieCutWeight,
}));
const insertSlots: Slot[] = [
  ...preferredDieCutSlots,
  ...(["Precious_Metals", "Staremasters", "X_Ponential_Power"] as const)
    .map((key) => ({ pool: poolKey(key), rate: 1 / preferredSetRules[key].odds })),
];

export function validatePreferredSets(sets: SetConfig[], cardsPerPack: number) {
  if (cardsPerPack !== PREFERRED_CARDS_PER_TIN || sets.length !== preferredSetKeys.length ||
      preferredSetKeys.some((key) => !sets.some((set) => set.id === preferredSetId(key) &&
        set.isBase === (key === "Base") && set.isInsert === (key !== "Base") &&
        set.oddsPerPack === preferredSetRules[key].odds))) {
    throw new Error("1997 Donruss Preferred requires five cards per tin and its five verified checklist pools.");
  }
}

export function preferredFinish(variant: string | null): PreferredFinish | undefined {
  return preferredFinishes.find((finish) => variant?.startsWith(`Finish: ${finish};`));
}

export function preferredPools<T extends Card>(cards: T[]) {
  const bySet = new Map(preferredSetKeys.map((key) => [preferredSetId(key), key]));
  const pools = new Map<string, T[]>();
  const seen = new Set<string>();
  for (const card of cards) {
    const key = bySet.get(card.productSetId ?? "");
    if (!key) throw new Error("Unexpected 1997 Donruss Preferred pack card.");

    const identity = `${key}/${card.cardNumber}`;
    if (seen.has(identity)) throw new Error(`Duplicate Preferred pack card: ${identity}`);
    seen.add(identity);

    const finish = preferredFinish(card.variant);
    const grouped = key === "Base" || key === "Cut_to_the_Chase";
    if (grouped && !finish) throw new Error(`Missing Preferred finish: ${identity}`);
    const group = poolKey(key, grouped ? finish : undefined);
    const pool = pools.get(group) ?? [];
    pool.push(card);
    pools.set(group, pool);
  }

  for (const key of preferredSetKeys) {
    const expected = key === "Base" || key === "Cut_to_the_Chase"
      ? preferredFinishes.map((finish) => [poolKey(key, finish), preferredFinishCounts[finish]] as const)
      : [[poolKey(key), preferredSetRules[key].count] as const];
    for (const [group, count] of expected) {
      if (pools.get(group)?.length !== count) throw new Error(`Incomplete Preferred pack pool: ${group}`);
    }
  }
  return pools;
}

function rollSlot(slots: Slot[], random: () => number) {
  let roll = random();
  for (const slot of slots) {
    roll -= slot.rate;
    if (roll < 0) return slot.pool;
  }
  return null;
}

export function drawPreferredTin<T>(pools: Map<string, T[]>, random = Math.random) {
  const baseHit = rollSlot(baseSlots, random);
  const insertHit = rollSlot(insertSlots, random);
  const bronzeCount = PREFERRED_CARDS_PER_TIN - Number(Boolean(baseHit)) - Number(Boolean(insertHit));
  const bronze = [...pools.get(bronzePool)!];
  const base = Array.from({ length: bronzeCount }, () => bronze.splice(Math.floor(random() * bronze.length), 1)[0]);
  const draw = (key: string) => {
    const pool = pools.get(key)!;
    return pool[Math.floor(random() * pool.length)];
  };
  if (baseHit) base.push(draw(baseHit));
  return { base, inserts: insertHit ? [draw(insertHit)] : [] };
}

export function summarizePreferredTin(cards: PricedCard[]) {
  const pools = preferredPools(cards);
  const mean = (key: string) => {
    const pool = pools.get(key)!;
    return pool.reduce((sum, card) => sum + card.bookValue, 0) / pool.length;
  };
  const avgBaseValue = mean(bronzePool);
  let evPerPack = PREFERRED_CARDS_PER_TIN * avgBaseValue;
  for (const slot of [...baseSlots, ...insertSlots]) evPerPack += slot.rate * (mean(slot.pool) - avgBaseValue);
  const inserts = preferredSetKeys.filter((key) => key !== "Base").map((key) => {
    const slots = insertSlots.filter(({ pool }) => pool === key || pool.startsWith(key + "/"));
    const pHit = slots.reduce((sum, { rate }) => sum + rate, 0);
    return {
      productSetId: preferredSetId(key), oddsPerPack: preferredSetRules[key].odds, pHit,
      avgInsertValue: slots.reduce((sum, { pool, rate }) => sum + rate * mean(pool), 0) / pHit,
      insertCardCount: preferredSetRules[key].count,
    };
  });
  const expectedInsertsPerPack = inserts.reduce((sum, { pHit }) => sum + pHit, 0);
  return { avgBaseValue, evPerPack, expectedInsertsPerPack, inserts };
}
