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

test("AT-002 resolves 65 exact approved subjects and rejects changed card context", async () => {
  const { approvedCardTier } = await import("../src/lib/card-tier-assignments");
  const approved = [
    [232350,"Baseball","1963_Topps_Baseball_Base","39","Los Angeles Angels","COMMON"],
    [232585,"Baseball","1963_Topps_Baseball_Base","274","Checklist 265-352","COMMON"],
    [232623,"Baseball","1963_Topps_Baseball_Base","312","Houston Colt .45s","COMMON"],
    [232673,"Baseball","1963_Topps_Baseball_Base","362","Checklist 353-429","SEMI_STAR"],
    [232708,"Baseball","1963_Topps_Baseball_Base","397","Kansas City Athletics","COMMON"],
    [232742,"Baseball","1963_Topps_Baseball_Base","431","Checklist 430-506","COMMON"],
    [232820,"Baseball","1963_Topps_Baseball_Base","509","Checklist 507-576","COMMON"],
    [231703,"Baseball","1964_Topps_Baseball_Base","151","Kansas City Athletics","COMMON"],
    [231765,"Baseball","1964_Topps_Baseball_Base","213","Los Angeles Angels","COMMON"],
    [231826,"Baseball","1964_Topps_Baseball_Base","274","Checklist 265-352","COMMON"],
    [231914,"Baseball","1964_Topps_Baseball_Base","362","Checklist 353-429","COMMON"],
    [231990,"Baseball","1964_Topps_Baseball_Base","438","Checklist 430-506","COMMON"],
    [232069,"Baseball","1964_Topps_Baseball_Base","517","Checklist 507-587","COMMON"],
    [230887,"Baseball","1965_Topps_Baseball_Base","79","1st Series Checklist 1-88","SEMI_STAR"],
    [230912,"Baseball","1965_Topps_Baseball_Base","104","2nd Series Checklist 89-176","COMMON"],
    [230959,"Baseball","1965_Topps_Baseball_Base","151","Kansas City Athletics","COMMON"],
    [230997,"Baseball","1965_Topps_Baseball_Base","189","3rd Series Checklist 177-264","COMMON"],
    [231081,"Baseball","1965_Topps_Baseball_Base","273","4th Series Checklist 265-352","COMMON"],
    [231101,"Baseball","1965_Topps_Baseball_Base","293","Los Angeles Angels","COMMON"],
    [231169,"Baseball","1965_Topps_Baseball_Base","361","5th Series Checklist 353-429","COMMON"],
    [231251,"Baseball","1965_Topps_Baseball_Base","443","6th Series Checklist 430-506","COMMON"],
    [231316,"Baseball","1965_Topps_Baseball_Base","508","7th Series Checklist 507-598","COMMON"],
    [230120,"Baseball","1966_Topps_Baseball_Base","34","1st Series Checklist 1-88","COMMON"],
    [230187,"Baseball","1966_Topps_Baseball_Base","101","2nd Series Checklist 89-176","COMMON"],
    [230269,"Baseball","1966_Topps_Baseball_Base","183","3rd Series Checklist 177-264","COMMON"],
    [230365,"Baseball","1966_Topps_Baseball_Base","279","4th Series Checklist 265-352","COMMON"],
    [230449,"Baseball","1966_Topps_Baseball_Base","363","5th Series Checklist 353-429","COMMON"],
    [230530,"Baseball","1966_Topps_Baseball_Base","444","6th Series Checklist 430-506","COMMON"],
    [230578,"Baseball","1966_Topps_Baseball_Base","492","Kansas City Athletics","COMMON"],
    [230603,"Baseball","1966_Topps_Baseball_Base","517","7th Series Checklist 507-598","COMMON"],
    [229474,"Baseball","1967_Topps_Baseball_Base","33","Sal Bando RC / Randy Schwartz RC","SEMI_STAR"],
    [229504,"Baseball","1967_Topps_Baseball_Base","63","Lou Brock / Curt Flood","SEMI_STAR"],
    [229534,"Baseball","1967_Topps_Baseball_Base","93","Stan Bahnsen RC / Bobby Murcer","SEMI_STAR"],
    [229550,"Baseball","1967_Topps_Baseball_Base","109","Rocky Colavito / Leon Wagner","SEMI_STAR"],
    [229578,"Baseball","1967_Topps_Baseball_Base","137","Ron Clark RC / Jim Ollom RC","COMMON"],
    [229584,"Baseball","1967_Topps_Baseball_Base","143","Pete Ward / Don Buford","COMMON"],
    [229592,"Baseball","1967_Topps_Baseball_Base","151","Moe Mows Down 11","COMMON"],
    [229593,"Baseball","1967_Topps_Baseball_Base","152","Palmer Blanks Dodgers","SEMI_STAR"],
    [229595,"Baseball","1967_Topps_Baseball_Base","154","Orioles Win 4th Straight","COMMON"],
    [229596,"Baseball","1967_Topps_Baseball_Base","155","The Winners Celebrate","COMMON"],
    [229645,"Baseball","1967_Topps_Baseball_Base","204","Mike Epstein RC / Tom Phoebus RC","COMMON"],
    [229657,"Baseball","1967_Topps_Baseball_Base","216","Norm Cash / Al Kaline","SEMI_STAR"],
    [229675,"Baseball","1967_Topps_Baseball_Base","234","Sandy Koufax / Mike Cuellar / Juan Marichal","STAR_1"],
    [229677,"Baseball","1967_Topps_Baseball_Base","236","Sandy Koufax / Juan Marichal / Bob Gibson / Gaylord Perry","STAR_1"],
    [229678,"Baseball","1967_Topps_Baseball_Base","237","Sam McDowell / Jim Kaat / Earl Wilson","COMMON"],
    [229679,"Baseball","1967_Topps_Baseball_Base","238","Sandy Koufax / Jim Bunning / Bob Veale","STAR_1"],
    [229681,"Baseball","1967_Topps_Baseball_Base","240","Matty Alou / Felipe Alou / Rico Carty","COMMON"],
    [229707,"Baseball","1967_Topps_Baseball_Base","266","Willie Stargell / Donn Clendenon","SEMI_STAR"],
    [229750,"Baseball","1967_Topps_Baseball_Base","309","Johnny Callison / Richie Allen","SEMI_STAR"],
    [229755,"Baseball","1967_Topps_Baseball_Base","314","Mike Andrews RC / Reggie Smith RC","SEMI_STAR"],
    [229853,"Baseball","1967_Topps_Baseball_Base","412","Norm Miller RC / Doug Rader RC","COMMON"],
    [229864,"Baseball","1967_Topps_Baseball_Base","423","Willie Mays / Willie McCovey","STAR_1"],
    [229869,"Baseball","1967_Topps_Baseball_Base","428","Tom Hutton RC / Gene Michael RC","COMMON"],
    [229904,"Baseball","1967_Topps_Baseball_Base","463","Sam McDowell / Sonny Siebert","COMMON"],
    [229913,"Baseball","1967_Topps_Baseball_Base","472","John Gelnar / George Spriggs RC","COMMON"],
    [229927,"Baseball","1967_Topps_Baseball_Base","486","Rich Reese / Bill Whitby RC","COMMON"],
    [229967,"Baseball","1967_Topps_Baseball_Base","526","Pat Dobson RC / George Korince RC","COMMON"],
    [229983,"Baseball","1967_Topps_Baseball_Base","542","Rick Monday RC / Tony Pierce RC","SEMI_STAR"],
    [229988,"Baseball","1967_Topps_Baseball_Base","547","Russ Gibson RC / Bill Rohr RC","COMMON"],
    [229994,"Baseball","1967_Topps_Baseball_Base","553","Mike Hegan / Thad Tillotson RC","SEMI_STAR"],
    [229999,"Baseball","1967_Topps_Baseball_Base","558","Mark Belanger RC / Bill Dillman RC","UNLISTED_STAR"],
    [230017,"Baseball","1967_Topps_Baseball_Base","576","Ramon Hernandez RC / Norm Gigon RC","COMMON"],
    [230039,"Baseball","1967_Topps_Baseball_Base","598","Walt Williams RC / Ed Stroud RC","COMMON"],
    [230044,"Baseball","1967_Topps_Baseball_Base","603","Tim Talton RC / Ramon Webster RC","COMMON"],
    [230049,"Baseball","1967_Topps_Baseball_Base","608","Rich Nye RC / John Upham RC","COMMON"],
  ] as const;
  assert.equal(new Set(approved.map(row => row[0])).size, 65);
  for (const [id, sport, productSetId, cardNumber, player, tier] of approved) {
    const card = { id, productSetId, cardNumber, player };
    assert.equal(approvedCardTier(sport, player, card), tier);
    assert.equal(approvedCardTier("Basketball", player, card), null);
    assert.equal(approvedCardTier(sport, player, { ...card, id: -1 }), null);
    assert.equal(approvedCardTier(sport, player, { ...card, productSetId: "other-set" }), null);
    assert.equal(approvedCardTier(sport, player, { ...card, cardNumber: cardNumber + "-other" }), null);
    assert.equal(approvedCardTier(sport, player, { ...card, player: player + " changed" }), null);
  }
});
