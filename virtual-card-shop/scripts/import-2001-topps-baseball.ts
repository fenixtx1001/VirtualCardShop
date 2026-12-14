import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import {
  TOPPS_2001, TOPPS_2001_SERIES, topps2001Eligible, summarizeTopps2001Hobby,
  validateTopps2001Sets, type Topps2001Series,
} from "../src/lib/topps-2001";

const priceFields = ["commonPrice", "semiStarPrice", "unlistedStarPrice", "star1Price", "star2Price", "star3Price"] as const;
const tiers = ["COMMON", "SEMI_STAR", "UNLISTED_STAR", "STAR_1", "STAR_2", "STAR_3"] as const;
type Tier = (typeof tiers)[number];
type SourceSet = {
  key: string; id: string; name: string; kind: "BASE" | "PARALLEL" | "INSERT" | "CATALOG_ONLY";
  oddsPerPack: number | null; expectedCards: number; defaults: Record<(typeof priceFields)[number], number>;
};
type SourceCard = {
  setKey: string; cardNumber: string; player: string; team: string; subset: string;
  variant: string; tier: Tier; tierKey: string; bookValue: string; scope: string; series: string;
};

const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const json = (value: unknown) => quote(JSON.stringify(value)) + "::jsonb";

function valueRows<T>(items: T[], size: number, build: (rows: T[]) => string) {
  const sql = [];
  for (let i = 0; i < items.length; i += size) sql.push(build(items.slice(i, i + size)));
  return sql;
}

function loadImport() {
  const source = path.resolve("data/set-factory/2001-topps-baseball.manifest.json");
  const manifest = JSON.parse(readFileSync(source, "utf8")) as {
    product: { id: string; year: number; brand: string; sport: string; released: boolean; cardsPerPack: number; packsPerBox: number };
    productSets: SourceSet[];
    cardsFile: string;
  };
  const { product, productSets } = manifest;
  if (product.id !== TOPPS_2001 || product.released !== false || product.year !== 2001 ||
      product.brand !== "Topps" || product.sport !== "Baseball" || product.packsPerBox !== 36) {
    throw new Error("Unexpected 2001 Topps draft product identity.");
  }

  const sets = new Map(productSets.map((set) => [set.key, { ...set, isBase: set.kind === "BASE" }]));
  if (sets.size !== productSets.length || new Set(productSets.map((set) => set.id)).size !== sets.size ||
      [...sets.values()].some((set) => set.id !== `${TOPPS_2001}_${set.key}` ||
        !priceFields.every((field) => Number.isFinite(set.defaults[field]) && set.defaults[field] > 0))) {
    throw new Error("Invalid set identifiers or missing tier defaults.");
  }

  validateTopps2001Sets([...sets.values()], product.cardsPerPack);
  const raw = parse(readFileSync(path.resolve(path.dirname(source), manifest.cardsFile)), {
    columns: true, skip_empty_lines: true,
  }) as SourceCard[];
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  const profiles = new Map<string, { name: string; tier: Tier }>();
  const cards = raw.map((row) => {
    const set = sets.get(row.setKey);
    const stableKey = `${row.setKey}/${row.cardNumber}`;
    const bookValue = Number(row.bookValue);
    if (!set || seen.has(stableKey) || !row.cardNumber || !row.player || !row.tierKey ||
        !tiers.includes(row.tier) || !Number.isFinite(bookValue) || bookValue <= 0 ||
        (!row.team && set.kind !== "CATALOG_ONLY")) {
      throw new Error(`Invalid or duplicate card row: ${stableKey}`);
    }

    seen.add(stableKey);
    counts.set(set.key, 1 + (counts.get(set.key) ?? 0));
    const existing = profiles.get(row.tierKey);
    if (!existing || tiers.indexOf(row.tier) > tiers.indexOf(existing.tier)) {
      profiles.set(row.tierKey, { name: row.player.replace(/ RC$/, ""), tier: row.tier });
    }

    const card = {
      productSetId: set.id, cardNumber: row.cardNumber, player: row.player, team: row.team || null,
      subset: row.subset || null, variant: row.variant || null, bookValue, tierKey: row.tierKey,
    };
    const eligible = TOPPS_2001_SERIES.filter((series) => topps2001Eligible(card, series));
    const intended = row.scope === "STANDARD_BY_SERIES" && row.series
      ? row.series.split(",").map(Number) as Topps2001Series[]
      : [];
    if (eligible.join(",") !== intended.join(",")) {
      throw new Error(`Series eligibility mismatch: ${stableKey} [${eligible}] vs [${intended}].`);
    }
    return card;
  });

  for (const set of sets.values()) {
    if (counts.get(set.key) !== set.expectedCards) throw new Error(`Checklist count mismatch: ${set.key}`);
  }

  const base = new Map(cards.filter((card) => card.productSetId === `${TOPPS_2001}_Base`).map((card) => [card.cardNumber, card]));
  for (const card of cards.filter((candidate) => candidate.productSetId === `${TOPPS_2001}_Gold`)) {
    const matching = base.get(card.cardNumber);
    if (!matching || matching.player !== card.player || matching.team !== card.team ||
        !card.variant?.includes("serial numbered /2001")) throw new Error(`Gold vs. Base identity: ${card.cardNumber}`);
  }

  const pricing = summarizeTopps2001Hobby(cards);
  const packPriceCents = Math.max(5, Math.round(pricing.evPerPack * 10) * 5);
  return { sets: [...sets.values()], cards, profiles, pricing, packPriceCents };
}

function statementsFor(data: ReturnType<typeof loadImport>) {
  const id = quote(TOPPS_2001);
  const plannedTotal = data.cards.length;
  const sql = [
    `SELECT pg_advisory_xact_lock(hashtext(${quote("Set Factory: " + TOPPS_2001)}))`,
    `CREATE TEMP TABLE sf_topps_sets (id text PRIMARY KEY, name text, base boolean, insert_card boolean, odds integer,
      common real, semi real, unlisted real, star1 real, star2 real, star3 real) ON COMMIT DROP`,
    `CREATE TEMP TABLE sf_topps_cards (set_id text REFERENCES sf_topps_sets, card_number text, player text,
      team text, subset text, variant text, value double precision, tier_key text, PRIMARY KEY (set_id,card_number)) ON COMMIT DROP`,
    `CREATE TEMP TABLE sf_topps_tiers (key text PRIMARY KEY, name text, tier text) ON COMMIT DROP`,
    `INSERT INTO sf_topps_sets SELECT s->>0,s->>1,(s->>2)::boolean,(s->>3)::boolean,(s->>4)::int,
      (s->>5)::real,(s->>6)::real,(s->>7)::real,(s->>8)::real,(s->>9)::real,(s->>10)::real
      FROM jsonb_array_elements(${json(data.sets.map((set) => [
        set.id, set.name, set.isBase, set.kind === "PARALLEL" || set.kind === "INSERT",
        set.oddsPerPack, ...priceFields.map((field) => set.defaults[field]),
      ]))}) AS s`,
    ...valueRows(data.cards, 350, (cards) => `INSERT INTO sf_topps_cards
      SELECT DISTINCT ${id} || '_' || (c->>0),c->>1,c->>2,c->>3,c->>4,c->>5,(c->>6)::float,c->>7
      FROM jsonb_array_elements(${json(cards.map((card) => [
        card.productSetId.slice(TOPPS_2001.length + 1), card.cardNumber, card.player, card.team,
        card.subset, card.variant, card.bookValue, card.tierKey,
      ]))}) AS c`),
    `INSERT INTO sf_topps_tiers SELECT t->>0,t->>1,t->>2 FROM jsonb_array_elements(${json(
      [...data.profiles].map(([key, profile]) => [key, profile.name, profile.tier])
    )}) AS t`,
    `DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM "Product" p WHERE p.id=${id} AND
        (p.released OR p.year IS DISTINCT FROM 2001 OR p.brand IS DISTINCT FROM 'Topps' OR
        p.sport IS DISTINCT FROM 'Baseball' OR p."cardsPerPack" IS DISTINCT FROM 10 OR p."packsPerBox" IS DISTINCT FROM 36))
      OR EXISTS (SELECT 1 FROM "Product" p WHERE p.id<>${id} AND p.year=2001 AND
        lower(p.brand)='topps' AND lower(p.sport)='baseball')
      OR EXISTS (SELECT 1 FROM "ProductSet" p LEFT JOIN sf_topps_sets s ON s.id=p.id
        WHERE (p."productId"=${id} OR s.id IS NOT NULL) AND
          (s.id IS NULL OR p."productId"<>${id} OR p."isBase"<>s.base OR
           p."isInsert"<>s.insert_card OR p."oddsPerPack" IS DISTINCT FROM s.odds))
      OR EXISTS (SELECT 1 FROM "Card" p
        LEFT JOIN sf_topps_cards c ON c.set_id=p."setId" AND c.card_number=p."cardNumber"
        WHERE (p."setId" IN (SELECT id FROM sf_topps_sets) OR p."productSetId" IN (SELECT id FROM sf_topps_sets))
          AND (c.set_id IS NULL OR p."productSetId" IS DISTINCT FROM c.set_id OR
            p.player IS DISTINCT FROM c.player OR p.team IS DISTINCT FROM c.team OR
            p.subset IS DISTINCT FROM c.subset OR p.variant IS DISTINCT FROM c.variant))
      THEN RAISE EXCEPTION 'Existing 2001 Topps records differ from the validated draft. No records imported.';
      END IF;
    END $$`,
    `INSERT INTO "Product" (id,year,brand,sport,"cardsPerPack","packsPerBox",released,"packPriceCents","autoPackPricing","updatedAt")
      VALUES (${id},2001,'Topps','Baseball',10,36,false,${data.packPriceCents},true,now())
      ON CONFLICT (id) DO NOTHING`,
    `INSERT INTO "Set" (id,year,brand,sport,"updatedAt")
      SELECT id,2001,'Topps','Baseball',now() FROM sf_topps_sets ON CONFLICT (id) DO NOTHING`,
    `INSERT INTO "ProductSet" (id,"productId",name,"isBase","isInsert","oddsPerPack",
      "commonPrice","semiStarPrice","unlistedStarPrice","star1Price","star2Price","star3Price","pricingVerified","updatedAt")
      SELECT id,${id},name,base,insert_card,odds,common,semi,unlisted,star1,star2,star3,false,now()
      FROM sf_topps_sets ON CONFLICT (id) DO NOTHING`,
    `INSERT INTO "PlayerTierProfile" (sport,"normalizedName","canonicalName",tier,notes,"updatedAt")
      SELECT 'Baseball',key,name,tier::"PlayerTier",'2001 Topps Set Factory',now()
      FROM sf_topps_tiers ORDER BY key ON CONFLICT (sport,"normalizedName") DO UPDATE
      SET tier=EXCLUDED.tier,"updatedAt"=EXCLUDED."updatedAt" WHERE "PlayerTierProfile".tier IS NULL`,
    `INSERT INTO "Card" ("setId","productSetId","cardNumber",player,team,subset,variant,"bookValue")
      SELECT set_id,set_id,card_number,player,team,subset,variant,value FROM sf_topps_cards
      ORDER BY set_id,card_number ON CONFLICT ("setId","cardNumber") DO NOTHING`,
    `DO $$ BEGIN
      IF (SELECT count(*) FROM "Card" c JOIN "ProductSet" s ON s.id=c."productSetId"
          WHERE s."productId"=${id}) <> ${plannedTotal}
      OR EXISTS (SELECT 1 FROM sf_topps_cards p JOIN "Card" c ON c."productSetId"=p.set_id AND c."cardNumber"=p.card_number
        LEFT JOIN "PlayerTierProfile" t ON t.sport='Baseball' AND t."normalizedName"=p.tier_key
        WHERE c."bookValue"<=0 OR t.tier IS NULL)
      THEN RAISE EXCEPTION '2001 Topps final count, pricing or tier validation failed.';
      END IF;
    END $$`,
    `SELECT p.id,p.released,p."cardsPerPack",p."packsPerBox",p."packPriceCents",
      count(DISTINCT s.id)::int AS sets,count(c.id)::int AS cards
      FROM "Product" p JOIN "ProductSet" s ON s."productId"=p.id JOIN "Card" c ON c."productSetId"=s.id
      WHERE p.id=${id} GROUP BY p.id`,
  ];
  return sql;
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
        const statements = statementsFor(data);
        for (const statement of statements.slice(0, -1)) {
          if (statement.startsWith("SELECT pg_advisory")) await tx.$queryRawUnsafe(statement);
          else await tx.$executeRawUnsafe(statement);
        }
        console.log(await tx.$queryRawUnsafe(statements.at(-1)!));
      }, { timeout: 60_000 });
    } finally {
      await prisma.$disconnect();
    }
    return;
  }

  console.log(JSON.stringify({
    draft: TOPPS_2001, sets: data.sets.length, cards: data.cards.length,
    tierIdentities: data.profiles.size, evPerPack: data.pricing.evPerPack,
    packPriceCents: data.packPriceCents,
  }, null, 2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
