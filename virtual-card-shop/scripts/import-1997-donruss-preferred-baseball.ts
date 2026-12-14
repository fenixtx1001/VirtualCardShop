import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import {
  DONRUSS_PREFERRED_1997 as productId, drawPreferredTin, preferredBaseOdds, preferredDieCutOdds, preferredPools, preferredSetId,
  preferredSetKeys, preferredSetRules, summarizePreferredTin, validatePreferredSets,
  type PreferredSetKey,
} from "../src/lib/donruss-preferred-1997";
import { automaticPackPriceCents } from "../src/lib/pack-pricing";

const folder = "data/set-factory";
const priceFields = ["commonPrice", "semiStarPrice", "unlistedStarPrice", "star1Price", "star2Price", "star3Price"] as const;
const allowedTiers = new Set(["COMMON", "SEMI_STAR", "UNLISTED_STAR", "STAR_1", "STAR_2", "STAR_3"]);
type SourceSet = {
  key: PreferredSetKey; id: string; name: string; kind: "BASE" | "PARALLEL" | "INSERT";
  expectedCards: number; oddsPerPack: number | null;
  defaults: Record<(typeof priceFields)[number], number>;
};
type SourceCard = {
  setKey: PreferredSetKey; cardNumber: string; player: string; team: string; subset: string; variant: string;
  tier: string; tierKey: string; bookValue: string; pricingEvidence: string;
};
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const json = (value: unknown) => quote(JSON.stringify(value)) + "::jsonb";

function loadImport() {
  const manifest = JSON.parse(readFileSync(folder + "/1997-donruss-preferred-baseball.manifest.json", "utf8")) as {
    product: { id: string; year: number; brand: string; sport: string; released: boolean; cardsPerPack: number; packsPerBox: number };
    productSets: SourceSet[];
    cardsFile: string;
  };
  const { product, productSets } = manifest;
  if (product.id !== productId || product.year !== 1997 || product.brand !== "Donruss Preferred" ||
      product.sport !== "Baseball" || product.released !== false || product.packsPerBox !== 24) {
    throw new Error("Unexpected 1997 Donruss Preferred product identity.");
  }
  const sets = productSets.map((set) => ({ ...set, isBase: set.kind === "BASE", isInsert: set.kind !== "BASE" }));
  if (sets.some((set) => !preferredSetKeys.includes(set.key) || set.id !== preferredSetId(set.key) ||
    preferredSetRules[set.key].count !== set.expectedCards ||
    (["Cut_to_the_Chase", "Precious_Metals"].includes(set.key) !== (set.kind === "PARALLEL")) ||
    priceFields.some((field) => !Number.isFinite(set.defaults[field]) || set.defaults[field] <= 0))) {
    throw new Error("Invalid Preferred checklist identity or pricing defaults.");
  }
  validatePreferredSets(sets, product.cardsPerPack);
  const rows = parse(readFileSync(folder + "/" + manifest.cardsFile), { columns: true, skip_empty_lines: true }) as SourceCard[];
  const cards = rows.map((row) => {
    const bookValue = Number(row.bookValue);
    if (!preferredSetKeys.includes(row.setKey) || !row.cardNumber || !row.player || !row.team ||
        !row.tierKey || !allowedTiers.has(row.tier) || !(bookValue > 0) ||
        !/^\d+\.\d{2}$/.test(row.bookValue) || !row.pricingEvidence) {
      throw new Error(`Invalid Preferred card: ${row.setKey}/${row.cardNumber}`);
    }
    return { ...row, bookValue, productSetId: preferredSetId(row.setKey) };
  });
  const byNumber = (key: PreferredSetKey) => new Map(cards.filter((card) => card.setKey === key).map((card) => [card.cardNumber, card]));
  const base = byNumber("Base");
  const cut = byNumber("Cut_to_the_Chase");
  for (let i = 1; i <= 200; i++) {
    const a = base.get(String(i));
    const b = cut.get(String(i));
    const expectedSubset = i >= 197 ? "Checklist" : i >= 167 ? "National Treasures" : i >= 143 ? "Rookies" : "Regular";
    if (!a || !b || a.player.replace(/ RC$/, "") !== b.player || a.team !== b.team ||
        a.subset !== expectedSubset || b.subset !== expectedSubset || b.variant !== a.variant.replace("Standard cut", "Cut to the Chase die-cut") ||
        (i >= 197 && !a.variant.startsWith("Finish: Bronze;"))) throw new Error(`Base or Cut to the Chase mismatch at #${i}`);
  }
  const metals = byNumber("Precious_Metals");
  const stare = byNumber("Staremasters");
  const power = byNumber("X_Ponential_Power");
  const metalsByCard = [
    "Platinum", "Platinum", "Platinum", "Gold", "Platinum", "Gold", "Platinum", "Gold", "Gold",
    "Silver", "Silver", "Silver", "Gold", "Gold", "Platinum", "Platinum", "Gold", "Platinum",
    "Gold", "Platinum", "Gold", "Silver", "Platinum", "Gold", "Silver",
  ];
  for (let i = 1; i <= 25; i++) {
    const metal = metalsByCard[i - 1];
    if (metals.get(String(i))?.variant !== `${metal}; 1 gram of ${metal.toLowerCase()}; Print run 100; Not serial numbered`) {
      throw new Error(`Precious Metals finish or print run mismatch at #${i}`);
    }
    if (i <= 20 && stare.get(String(i))?.variant !== "Serial numbered /1500") throw new Error(`Staremasters mismatch at #${i}`);
    if (i > 10) continue;
    const a = power.get(`${i}A`);
    const b = power.get(`${i}B`);
    if (!a || !b || a.team !== b.team || a.subset !== `Pair ${i}` || b.subset !== a.subset ||
      a.variant !== `Serial numbered /3000; Acetate die-cut; Pairs with #${b.cardNumber} ${b.player}` ||
      b.variant !== `Serial numbered /3000; Acetate die-cut; Pairs with #${a.cardNumber} ${a.player}`) {
      throw new Error(`X-Ponential Power mismatch at pair ${i}`);
    }
  }
  const pricing = summarizePreferredTin(cards);
  return { sets, cards, packPriceCents: automaticPackPriceCents(pricing.evPerPack), pricing };
}

function statementsFor({ sets, cards, packPriceCents }: ReturnType<typeof loadImport>) {
  const id = quote(productId);
  const sql = [
    `SELECT pg_advisory_xact_lock(hashtext(${quote("Set Factory: " + productId)})) IS NULL AS locked`,
    `CREATE TEMP TABLE sf_preferred_sets (id text PRIMARY KEY, name text, base boolean, insert_card boolean, odds integer,
      common float, semi float, unlisted float, star1 float, star2 float, star3 float) ON COMMIT DROP`,
    `CREATE TEMP TABLE sf_preferred_cards (set_id text REFERENCES sf_preferred_sets,
      card_number text, player text, team text, subset text, variant text, value float, tier_key text, tier text,
      PRIMARY KEY (set_id,card_number)) ON COMMIT DROP`,
    `INSERT INTO sf_preferred_sets SELECT s->>0,s->>1,(s->>2)::boolean,(s->>3)::boolean,(s->>4)::int,
      (s->>5)::float,(s->>6)::float,(s->>7)::float,(s->>8)::float,(s->>9)::float,(s->>10)::float
      FROM jsonb_array_elements(${json(sets.map((s) => [
        s.id, s.name, s.isBase, s.isInsert, s.oddsPerPack, ...priceFields.map((key) => s.defaults[key]),
      ]))}) AS s`,
  ];

  for (let start = 0; start < cards.length; start += 100) {
    sql.push(`INSERT INTO sf_preferred_cards
      SELECT c->>0,c->>1,c->>2,c->>3,c->>4,c->>5,(c->>6)::float,c->>7,c->>8
      FROM jsonb_array_elements(${json(cards.slice(start, start + 100).map((c) => [
        c.productSetId, c.cardNumber, c.player, c.team, c.subset || null, c.variant || null, c.bookValue, c.tierKey, c.tier,
      ]))}) AS c`);
  }

  return [...sql,
    `DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM "Product" p WHERE p.id = ${id} AND
        (p.released OR p.year IS DISTINCT FROM 1997 OR p.brand IS DISTINCT FROM 'Donruss Preferred' OR
         p.sport IS DISTINCT FROM 'Baseball' OR p."cardsPerPack" IS DISTINCT FROM 5 OR p."packsPerBox" IS DISTINCT FROM 24))
      OR EXISTS (SELECT 1 FROM "Product" p WHERE p.id <> ${id} AND p.year = 1997
        AND lower(p.sport) IN ('baseball','mlb') AND (p.brand ~* 'donruss.*prefer|prefer.*donruss' OR p.id ~* 'donruss.*prefer|prefer.*donruss'))
      OR EXISTS (SELECT 1 FROM "Set" s JOIN sf_preferred_sets p ON p.id = s.id
        WHERE s.year IS DISTINCT FROM 1997 OR s.brand IS DISTINCT FROM 'Donruss Preferred' OR s.sport IS DISTINCT FROM 'Baseball')
      OR EXISTS (SELECT 1 FROM "ProductSet" p LEFT JOIN sf_preferred_sets s ON s.id = p.id
        WHERE (p."productId" = ${id} OR s.id IS NOT NULL)
          AND (s.id IS NULL OR p."productId" <> ${id} OR p."isBase" <> s.base
               OR p."isInsert" <> s.insert_card OR p."oddsPerPack" IS DISTINCT FROM s.odds))
      OR EXISTS (SELECT 1 FROM "Card" p LEFT JOIN sf_preferred_cards c ON c.set_id = p."setId" AND c.card_number = p."cardNumber"
        WHERE (p."setId" IN (SELECT id FROM sf_preferred_sets) OR p."productSetId" IN (SELECT id FROM sf_preferred_sets))
          AND (c.set_id IS NULL OR p."productSetId" IS DISTINCT FROM c.set_id OR p.player IS DISTINCT FROM c.player
               OR p.team IS DISTINCT FROM c.team OR p.subset IS DISTINCT FROM c.subset OR p.variant IS DISTINCT FROM c.variant))
      OR EXISTS (SELECT 1 FROM sf_preferred_cards c LEFT JOIN "PlayerTierProfile" t
        ON t.sport = 'Baseball' AND t."normalizedName" = c.tier_key WHERE t.tier::text IS DISTINCT FROM c.tier)
      THEN RAISE EXCEPTION 'Existing Preferred records or player tiers differ from the validated draft.';
      END IF;
    END $$`,
    `INSERT INTO "Product" (id,year,brand,sport,"cardsPerPack","packsPerBox",released,"packPriceCents","autoPackPricing","updatedAt")
      VALUES (${id},1997,'Donruss Preferred','Baseball',5,24,false,${packPriceCents},true,now())
      ON CONFLICT (id) DO NOTHING`,
    `INSERT INTO "Set" (id,year,brand,sport,"updatedAt")
      SELECT id,1997,'Donruss Preferred','Baseball',now() FROM sf_preferred_sets ON CONFLICT (id) DO NOTHING`,
    `INSERT INTO "ProductSet" (id,"productId",name,"isBase","isInsert","oddsPerPack",
      "commonPrice","semiStarPrice","unlistedStarPrice","star1Price","star2Price","star3Price","pricingVerified","updatedAt")
      SELECT id,${id},name,base,insert_card,odds,common,semi,unlisted,star1,star2,star3,false,now()
      FROM sf_preferred_sets ON CONFLICT (id) DO NOTHING`,
    `INSERT INTO "Card" ("setId","productSetId","cardNumber",player,team,subset,variant,"bookValue")
      SELECT set_id,set_id,card_number,player,team,subset,variant,value FROM sf_preferred_cards
      ORDER BY set_id,card_number ON CONFLICT ("setId","cardNumber") DO NOTHING`,
    `DO $$ BEGIN
      IF (SELECT count(*) FROM "Card" c JOIN "ProductSet" s ON s.id = c."productSetId"
          WHERE s."productId" = ${id} AND c."bookValue" > 0) <> ${cards.length}
      THEN RAISE EXCEPTION 'Preferred final catalog count or pricing validation failed.';
      END IF;
    END $$`,
    `SELECT p.id,p.released,p."cardsPerPack",p."packsPerBox",p."packPriceCents",
      count(DISTINCT s.id)::int AS sets,count(c.id)::int AS cards
      FROM "Product" p JOIN "ProductSet" s ON s."productId" = p.id JOIN "Card" c ON c."productSetId" = s.id
      WHERE p.id = ${id} GROUP BY p.id`,
  ];
}

function simulate(data: ReturnType<typeof loadImport>) {
  const pools = preferredPools(data.cards);
  const counts = new Map<string, number>();
  const examples = new Map<string, string[]>();
  const sampleSize = 120_000;
  let state = 97_013;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < sampleSize; i++) {
    const { base, inserts } = drawPreferredTin(pools, random);
    const pack = [...base, ...inserts];
    if (pack.length !== 5 || new Set(pack.map((card) => card.productSetId + "/" + card.cardNumber)).size !== 5 ||
        base.filter((card) => !card.variant.startsWith("Finish: Bronze;")).length > 1 || inserts.length > 1) {
      throw new Error("Preferred simulated pack failed collation.");
    }
    for (const card of pack) {
      const key = card.setKey === "Base" || card.setKey === "Cut_to_the_Chase"
        ? card.setKey + "/" + card.variant.split(";")[0].slice("Finish: ".length) : card.setKey;
      counts.set(key, 1 + (counts.get(key) ?? 0));
      if (key !== "Base/Bronze" && !examples.has(key)) examples.set(key, pack.map((c) => `${c.setKey} #${c.cardNumber} ${c.player}`));
    }
  }
  const expected = [
    ...Object.entries(preferredBaseOdds).map(([finish, odds]) => [`Base/${finish}`, odds] as const),
    ...Object.entries(preferredDieCutOdds).map(([finish, odds]) => [`Cut_to_the_Chase/${finish}`, odds] as const),
    ...(["Precious_Metals", "Staremasters", "X_Ponential_Power"] as const).map((key) => [key, preferredSetRules[key].odds] as const),
  ];
  for (const [key, odds] of expected) {
    const probability = 1 / odds;
    const tolerance = 6 * Math.sqrt(sampleSize * probability * (1 - probability));
    if (Math.abs((counts.get(key) ?? 0) - sampleSize * probability) > tolerance) {
      throw new Error(`Preferred simulated rate outside tolerance: ${key}`);
    }
  }
  return { sampleSize, counts: Object.fromEntries(counts), samples: Object.fromEntries(examples) };
}

async function main() {
  const data = loadImport();
  if (process.argv.includes("--sql-json")) {
    process.stdout.write(JSON.stringify(statementsFor(data)));
    return;
  }
  if (process.argv.includes("--apply")) {
    const { config } = await import("dotenv");
    config({ path: ".env.local", quiet: true });
    const { prisma } = await import("../src/lib/prisma");
    try {
      await prisma.$transaction(async (tx) => {
        const [lock, ...statements] = statementsFor(data);
        await tx.$queryRawUnsafe(lock);
        for (const statement of statements.slice(0, -1)) await tx.$executeRawUnsafe(statement);
        console.log(await tx.$queryRawUnsafe(statements.at(-1)!));
      }, { timeout: 60_000 });
    } finally {
      await prisma.$disconnect();
    }
    return;
  }
  console.log(JSON.stringify({
    draft: productId, sets: data.sets.length, cards: data.cards.length,
    packPriceCents: data.packPriceCents, pricing: data.pricing,
    simulation: process.argv.includes("--simulate") ? simulate(data) : undefined,
  }, null, 2));
}
main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
