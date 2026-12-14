export const TOPPS_2001 = "2001_Topps_Baseball";
export const TOPPS_2001_BASE = `${TOPPS_2001}_Base`;
export const TOPPS_2001_CARDS_PER_PACK = 10;
export const TOPPS_2001_SERIES = [1, 2] as const;
export type Topps2001Series = (typeof TOPPS_2001_SERIES)[number];

type SetConfig = { id: string; isBase: boolean; oddsPerPack: number | null };
type Card = { productSetId: string | null; cardNumber: string; variant: string | null };
type PricedCard = Card & { bookValue: number };

const hobbyOdds = {
  Gold: [17, 14],
  Combos: [12, 12],
  Through_the_Years_Reprints: [8, null],
  Golden_Anniversary: [10, null],
  A_Tradition_Continues: [17, null],
  A_Look_Ahead: [25, null],
  Noteworthy: [null, 8],
  Before_There_Was_Topps: [null, 25],
  What_Could_Have_Been: [null, 25],
  Golden_Anniversary_Autographs: [346, 216],
  Topps_Originals_Game_Worn_Jerseys: [1172, 1023],
  King_of_Kings_Relics: [2056, 2391],
  Two_of_a_Kind_Bat_Relic: [null, 30167],
  Shot_Heard_Round_the_World_Dual_Autograph: [7299, null],
  Base_Hit_Autograph_Relics: [null, 1462],
} as const;

// A VCS pack chooses one hobby series with equal probability. Store the
// rounded mixed denominator for display only and use conditional odds to rip.
export const topps2001HobbyRules = Object.entries(hobbyOdds).map(([key, odds]) => {
  const pHit = ((odds[0] ? 1 / odds[0] : 0) + (odds[1] ? 1 / odds[1] : 0)) / 2;
  return { key, setId: `${TOPPS_2001}_${key}`, odds, pHit, displayOdds: Math.round(1 / pHit) };
});

const rulesById = new Map(topps2001HobbyRules.map((rule) => [rule.setId, rule]));

export function validateTopps2001Sets(sets: SetConfig[], cardsPerPack: number) {
  const base = sets.filter((set) => set.isBase);
  if (cardsPerPack !== TOPPS_2001_CARDS_PER_PACK || base.length !== 1 ||
      base[0].id !== TOPPS_2001_BASE || base[0].oddsPerPack !== null) {
    throw new Error("2001 Topps requires one unweighted Base checklist and ten cards per hobby pack.");
  }
  const enabled = sets.filter((set) => !set.isBase && (set.oddsPerPack ?? 0) > 0);
  if (enabled.length !== topps2001HobbyRules.length ||
      enabled.some((set) => rulesById.get(set.id)?.displayOdds !== set.oddsPerPack)) {
    throw new Error("2001 Topps hobby insert configuration does not match the verified pack profile.");
  }
}

function numberedSeries(cardNumber: string, prefix: string, max: number, seriesOneMax: number) {
  const digits = cardNumber.startsWith(prefix) ? cardNumber.slice(prefix.length) : "";
  if (!/^[1-9]\d*$/.test(digits)) return null;
  const number = Number(digits);
  return number > max ? null : number <= seriesOneMax ? 1 : 2;
}

export function topps2001Eligible(card: Card, series: Topps2001Series) {
  if (card.productSetId === TOPPS_2001_BASE ||
      card.productSetId === `${TOPPS_2001}_Gold`) {
    return card.cardNumber !== "7" && numberedSeries(card.cardNumber, "", 791, 406) === series;
  }

  const rule = rulesById.get(card.productSetId ?? "");
  if (!rule?.odds[series - 1]) return false;

  switch (rule.key) {
    case "Combos":
      return numberedSeries(card.cardNumber, "TC", 20, 10) === series;
    case "Topps_Originals_Game_Worn_Jerseys":
      return numberedSeries(card.cardNumber, "", 10, 5) === series;
    case "King_of_Kings_Relics":
      // Triple relics are HTA Jumbo exclusives within the same collector set.
      return numberedSeries(card.cardNumber, "KKR", 6, 3) === series;
    case "Golden_Anniversary_Autographs": {
      // Subject placement comes from the manifest. An unallocated catalogue
      // record stays visible in the set without ever entering either pool.
      const placement = /(?:^|; )Hobby series: (1,2|1|2)(?:;|$)/.exec(card.variant ?? "");
      return placement?.[1].split(",").includes(String(series)) ?? false;
    }
    default:
      return true;
  }
}

export function rollTopps2001HobbyPack(sets: SetConfig[], cardsPerPack: number, random = Math.random) {
  validateTopps2001Sets(sets, cardsPerPack);
  const series = random() < 0.5 ? 1 : 2;
  const inserts = topps2001HobbyRules.flatMap(({ setId, odds }) => {
    const denominator = odds[series - 1];
    return denominator && random() < 1 / denominator ? [{ setId, count: 1 }] : [];
  });
  return { series, inserts } as const;
}

export function summarizeTopps2001Hobby(cards: PricedCard[]) {
  const cardsBySet = new Map<string | null, PricedCard[]>();
  for (const card of cards) {
    const bucket = cardsBySet.get(card.productSetId) ?? [];
    bucket.push(card);
    cardsBySet.set(card.productSetId, bucket);
  }
  const pool = (id: string, series: Topps2001Series) =>
    (cardsBySet.get(id) ?? []).filter((card) => topps2001Eligible(card, series));

  const mean = (list: PricedCard[]) => {
    if (!list.length) throw new Error("2001 Topps hobby pool is empty.");
    return list.reduce((sum, card) => sum + card.bookValue, 0) / list.length;
  };

  const baseMeans = TOPPS_2001_SERIES.map((series) => {
    const base = pool(TOPPS_2001_BASE, series);
    if (base.length !== (series === 1 ? 405 : 385)) {
      throw new Error(`2001 Topps series ${series} Base checklist is incomplete.`);
    }
    return mean(base);
  });

  const avgBaseValue = (baseMeans[0] + baseMeans[1]) / 2;
  let evPerPack = TOPPS_2001_CARDS_PER_PACK * avgBaseValue;
  let expectedInsertsPerPack = 0;
  const inserts = topps2001HobbyRules.map((rule) => {
    const eligible = new Set<PricedCard>();
    let valueContribution = 0;

    for (const series of TOPPS_2001_SERIES) {
      const denominator = rule.odds[series - 1];
      if (!denominator) continue;
      const eligibleCards = pool(rule.setId, series);
      if (rule.key === "Gold" && eligibleCards.length !== (series === 1 ? 405 : 385)) {
        throw new Error(`2001 Topps series ${series} Gold checklist is incomplete.`);
      }
      eligibleCards.forEach((card) => eligible.add(card));
      const avgInsert = mean(eligibleCards);
      valueContribution += avgInsert / (2 * denominator);
      evPerPack += (avgInsert - baseMeans[series - 1]) / (2 * denominator);
    }

    expectedInsertsPerPack += rule.pHit;
    return {
      productSetId: rule.setId,
      oddsPerPack: rule.displayOdds,
      pHit: rule.pHit,
      avgInsertValue: valueContribution / rule.pHit,
      insertCardCount: eligible.size,
    };
  });

  return { avgBaseValue, evPerPack, expectedInsertsPerPack, inserts };
}
