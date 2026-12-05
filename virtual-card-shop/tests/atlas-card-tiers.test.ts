import test from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient, PlayerTier } from "@prisma/client";

const rows = [
  [229503,"1967_Topps_Baseball_Base","62","1st Series Checklist 1-109","COMMON",2],
  [229544,"1967_Topps_Baseball_Base","103","2nd Series Checklist 110-196","SEMI_STAR",5],
  [229632,"1967_Topps_Baseball_Base","191","3rd Series Checklist 197-283","SEMI_STAR",5],
  [229703,"1967_Topps_Baseball_Base","262","Kansas City Athletics","COMMON",2],
  [229719,"1967_Topps_Baseball_Base","278","4th Series Checklist 284-370","COMMON",2],
  [229802,"1967_Topps_Baseball_Base","361","5th Series Checklist 371-457","SEMI_STAR",5],
  [229895,"1967_Topps_Baseball_Base","454","6th Series Checklist 458-533","COMMON",2],
  [229972,"1967_Topps_Baseball_Base","531","7th Series Checklist 534-609","COMMON",2],
  [230010,"1967_Topps_Baseball_Base","569","Rod Carew RC / Hank Allen RC","STAR_1",20],
  [246927,"1980_Topps_Basketball_base","34-139-174","Larry Bird / Magic Johnson / Julius Erving","STAR_3",30],
] as const;
const set = (id: string) => {
  const baseball = id === "1967_Topps_Baseball_Base";
  return { id, productId: id, product: { sport: baseball ? "Baseball" : "Basketball", year: baseball ? 1967 : 1980 },
    commonPrice: baseball ? 2 : 1, semiStarPrice: baseball ? 5 : 2,
    star1Price: baseball ? 20 : 8, star2Price: baseball ? 50 : 15,
    star3Price: baseball ? 80 : 30, unlistedStarPrice: baseball ? 10 : 5 };
};
const cards = rows.map(([id, productSetId, cardNumber, player]) => ({
  id, productSetId, cardNumber, player: String(player), team: null, bookValue: 0,
}));
type Profile = { id: number; canonicalName: string; normalizedName: string; sport: string; tier: PlayerTier | null };
function db(profiles: Profile[] = []) {
  return {
    productSet: { findUnique: async ({ where }: { where: { id: string } }) => set(where.id) },
    playerTierProfile: {
      findUnique: async ({ where }: { where: { sport_normalizedName: { sport: string; normalizedName: string } } }) =>
        profiles.find(p => p.sport === where.sport_normalizedName.sport && p.normalizedName === where.sport_normalizedName.normalizedName) ?? null,
      findMany: async ({ where }: { where: { sport: string; normalizedName: { in: string[] } } }) =>
        profiles.filter(p => p.sport === where.sport && where.normalizedName.in.includes(p.normalizedName)),
    },
  } as unknown as PrismaClient;
}
test("AT-001 single and bulk pricing select only the ten exact approved tiers", async () => {
  (globalThis as unknown as { prisma: unknown }).prisma = { playerTierIgnoreToken: { findMany: async () => [] } };
  const { getDefaultPriceForPlayer, clearPlayerTierIgnoreTokenCache } = await import("../src/lib/player-tiers");
  const { planTierPriceApplication } = await import("../src/lib/apply-tier-prices");
  clearPlayerTierIgnoreTokenCache();
  const client = db();
  for (const [i, card] of cards.entries()) {
    const actual = await getDefaultPriceForPlayer({ prisma: client, ...card, card });
    assert.equal(actual.tier, rows[i][4]);
    assert.equal(actual.defaultPrice, rows[i][5]);
  }
  for (const productSetId of new Set(cards.map(c => c.productSetId))) {
    const scoped = cards.filter(card => card.productSetId === productSetId);
    const plan = await planTierPriceApplication(client, set(productSetId), scoped);
    assert.equal(plan.summary.updatedCards, scoped.length);
    for (const row of rows.filter(r => r[1] === productSetId)) {
      assert.ok(plan.groups.get(row[5])?.includes(row[0]));
    }
  }
  const original = cards[0];
  for (const card of [
    { ...original, id: 123 }, { ...original, cardNumber: "00062" },
    { ...original, player: original.player + " " }, { ...original, player: "Alex Sanchez" },
    { ...original, productSetId: "different-set" },
  ]) {
    assert.equal((await getDefaultPriceForPlayer({ prisma: client, ...card, card })).tier, null);
    assert.equal((await planTierPriceApplication(client, set(card.productSetId), [card])).summary.skippedNoTier, 1);
  }
  assert.equal((await getDefaultPriceForPlayer({ prisma: client, ...original })).tier, null);
  const profile: Profile = { id: 312367, sport: "Baseball", canonicalName: original.player,
    normalizedName: "1st series checklist 1 109", tier: "STAR_2" };
  const canonicalClient = db([profile]);
  assert.equal((await getDefaultPriceForPlayer({ prisma: canonicalClient, ...original, card: original })).tier, "STAR_2");
  assert.deepEqual((await planTierPriceApplication(canonicalClient, set(original.productSetId), [original])).groups.get(50), [original.id]);
  const blankProfile = db([{ ...profile, tier: null }]);
  assert.equal((await getDefaultPriceForPlayer({ prisma: blankProfile, ...original, card: original })).tier, "COMMON");
  assert.equal((await planTierPriceApplication(client, set(original.productSetId), [{ ...original, bookValue: 11 }])).summary.skippedAlreadyPriced, 1);
  clearPlayerTierIgnoreTokenCache();
});
