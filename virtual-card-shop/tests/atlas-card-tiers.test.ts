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

test("AT-003 resolves each of 41 exact 1963 Topps Baseball card choices", async () => {
  const { approvedCardTier } = await import("../src/lib/card-tier-assignments");
  const approved = [
    [232848,"Baseball","1963_Topps_Baseball_Base","537","Pedro Gonzalez RC / Ken McMullen RC / Pete Rose RC / Al Weis RC","STAR_3"],
    [232314,"Baseball","1963_Topps_Baseball_Base","3","Willie Mays / Hank Aaron / Frank Robinson / Ernie Banks / Orlando Cepeda","STAR_2"],
    [232449,"Baseball","1963_Topps_Baseball_Base","138","Willie Mays / Stan Musial","STAR_2"],
    [232484,"Baseball","1963_Topps_Baseball_Base","173","Tom Tresh / Mickey Mantle / Bobby Richardson","STAR_2"],
    [232539,"Baseball","1963_Topps_Baseball_Base","228","Max Alvis RC / Bob Bailey RC / Ed Kranepool RC / Tony Oliva RC","STAR_2"],
    [232553,"Baseball","1963_Topps_Baseball_Base","242","Ernie Banks / Hank Aaron","STAR_2"],
    [232723,"Baseball","1963_Topps_Baseball_Base","412","Johnny Podres / Don Drysdale / Sandy Koufax","STAR_2"],
    [232864,"Baseball","1963_Topps_Baseball_Base","553","Brock Davis RC / Jim Gosger RC / John Herrnstein RC / Willie Stargell RC","STAR_2"],
    [232312,"Baseball","1963_Topps_Baseball_Base","1","Tommy Davis / Frank Robinson / Stan Musial / Bill White / Hank Aaron","STAR_1"],
    [232313,"Baseball","1963_Topps_Baseball_Base","2","Pete Runnels / Mickey Mantle / Floyd Robinson / Chuck Hinton / Norm Siebern","STAR_1"],
    [232329,"Baseball","1963_Topps_Baseball_Base","18","Smoky Burgess / Dick Stuart / Roberto Clemente / Bob Skinner","STAR_1"],
    [232480,"Baseball","1963_Topps_Baseball_Base","169","Dick Egan RC / Julio Navarro / Gaylord Perry / Tommie Sisk RC","STAR_1"],
    [232777,"Baseball","1963_Topps_Baseball_Base","466","Nate Oliver RC / Tony Martinez RC / Jerry Robinson RC / Bill Freehan RC","STAR_1"],
    [232807,"Baseball","1963_Topps_Baseball_Base","496","Steve Dalkowski RC / Fred Newman RC / Carl Bouldin RC / Jack Smith RC","STAR_1"],
    [232855,"Baseball","1963_Topps_Baseball_Base","544","Duke Carmel / Bill Haas RC / Dick Phillips RC / Rusty Staub RC","STAR_1"],
    [232315,"Baseball","1963_Topps_Baseball_Base","4","Harmon Killebrew / Norm Cash / Rocky Colavito / Leon Wagner / Jim Gentile / Roger Maris","SEMI_STAR"],
    [232316,"Baseball","1963_Topps_Baseball_Base","5","Sandy Koufax / Bob Shaw / Bob Purkey / Don Drysdale / Bob Gibson","SEMI_STAR"],
    [232317,"Baseball","1963_Topps_Baseball_Base","6","Hank Aguirre / Robin Roberts / Whitey Ford / Dean Chance / Eddie Fisher","SEMI_STAR"],
    [232318,"Baseball","1963_Topps_Baseball_Base","7","Don Drysdale / Jack Sanford / Bob Purkey / Joe Jay / Art Mahaffey / Billy O'Dell","SEMI_STAR"],
    [232319,"Baseball","1963_Topps_Baseball_Base","8","Ralph Terry / Dick Donovan / Ray Herbert / Camilo Pascual / Jim Bunning","SEMI_STAR"],
    [232320,"Baseball","1963_Topps_Baseball_Base","9","Don Drysdale / Sandy Koufax / Bob Gibson / Dick Farrell / Billy O'Dell","SEMI_STAR"],
    [232321,"Baseball","1963_Topps_Baseball_Base","10","Camilo Pascual / Jim Bunning / Ralph Terry / Jim Kaat / Juan Pizarro","SEMI_STAR"],
    [232354,"Baseball","1963_Topps_Baseball_Base","43","Casey Stengel / Gene Woodling","SEMI_STAR"],
    [232365,"Baseball","1963_Topps_Baseball_Base","54","Nelson Mathews RC / Harry Fanok RC / Dave DeBusschere RC / Jack Cullen RC","SEMI_STAR"],
    [232379,"Baseball","1963_Topps_Baseball_Base","68","Duke Snider / Gil Hodges","SEMI_STAR"],
    [232519,"Baseball","1963_Topps_Baseball_Base","208","Ron Herbel RC / John Miller RC / Ron Taylor / Wally Wolf RC","SEMI_STAR"],
    [232635,"Baseball","1963_Topps_Baseball_Base","324","George Williams RC / Pete Ward RC / Vic Davalillo RC / Phil Roof RC","SEMI_STAR"],
    [232642,"Baseball","1963_Topps_Baseball_Base","331","Bill Stafford / Billy Pierce","SEMI_STAR"],
    [232833,"Baseball","1963_Topps_Baseball_Base","522","Mel Nelson RC / Gary Peters / Art Quirk / Jim Roland RC","SEMI_STAR"],
    [232860,"Baseball","1963_Topps_Baseball_Base","549","Marcelino Lopez RC / Pete Lovrich RC / Elmo Plaskett RC / Paul Ratliff RC","SEMI_STAR"],
    [232869,"Baseball","1963_Topps_Baseball_Base","558","Bill Faul RC / Ron Hunt RC / Bob Lipski RC / Al Moran RC","SEMI_STAR"],
    [232873,"Baseball","1963_Topps_Baseball_Base","562","Randy Cardinal RC / Dave McNally RC / Don Rowe RC / Ken Rowe RC","SEMI_STAR"],
    [232340,"Baseball","1963_Topps_Baseball_Base","29","Sammy Ellis RC / Ray Culp RC / Jesse Gonder RC / John Boozer RC","COMMON"],
    [232469,"Baseball","1963_Topps_Baseball_Base","158","Rogelio Alvarez RC / Dave Roberts RC / Bob Saverine RC / Tommy Harper RC","COMMON"],
    [232529,"Baseball","1963_Topps_Baseball_Base","218","Frank Lary / Don Mossi / Jim Bunning","COMMON"],
    [232564,"Baseball","1963_Topps_Baseball_Base","253","Len Gabrielson RC / Pete Jernigan RC / Deacon Jones RC / John Wojcik RC","COMMON"],
    [232610,"Baseball","1963_Topps_Baseball_Base","299","Dave Morehead RC / Bob Dustal RC / Dan Schneider RC / Tom Butters RC","COMMON"],
    [232617,"Baseball","1963_Topps_Baseball_Base","306","Earl Battey / Elston Howard","COMMON"],
    [232697,"Baseball","1963_Topps_Baseball_Base","386","Ed Kirkpatrick RC / John Bateman RC / Garry Roggenburk RC / Larry Bearnarth RC","COMMON"],
    [232703,"Baseball","1963_Topps_Baseball_Base","392","Johnny Romano / Tito Francona","COMMON"],
    [232718,"Baseball","1963_Topps_Baseball_Base","407","Frank Kostro RC / Chico Ruiz RC / Dick Simpson RC / Larry Elliot RC","COMMON"],
  ] as const;
  assert.equal(new Set(approved.map(row => row[0])).size, 41);
  for (const [id, sport, productSetId, cardNumber, player, tier] of approved) {
    const card = { id, productSetId, cardNumber, player };
    assert.equal(approvedCardTier(sport, player, card), tier);
    assert.equal(approvedCardTier(sport, player, { ...card, id: -1 }), null);
    assert.equal(approvedCardTier(sport, player, { ...card, productSetId: "1963_Topps_Baseball_Salesman_Samples" }), null);
    assert.equal(approvedCardTier(sport, player, { ...card, cardNumber: cardNumber + "-other" }), null);
    assert.equal(approvedCardTier(sport, player, { ...card, player: player + " changed" }), null);
  }
});

test("AT-004 resolves the 80 approved 1964 Topps Baseball base card tiers only", async () => {
  const { approvedCardTier } = await import("../src/lib/card-tier-assignments");
  const approved = [
    [231553,"1","Sandy Koufax / Dick Ellsworth / Bob Friend","STAR_1"],
    [231554,"2","Gary Peters / Juan Pizarro / Camilo Pascual","SEMI_STAR"],
    [231555,"3","Sandy Koufax / Juan Marichal / Warren Spahn / Jim Maloney","STAR_1"],
    [231556,"4","Whitey Ford / Camilo Pascual / Jim Bouton","SEMI_STAR"],
    [231557,"5","Sandy Koufax / Jim Maloney / Don Drysdale","STAR_1"],
    [231558,"6","Camilo Pascual / Jim Bunning / Dick Stigman","SEMI_STAR"],
    [231559,"7","Tommy Davis / Roberto Clemente / Dick Groat / Hank Aaron","STAR_1"],
    [231560,"8","Carl Yastrzemski / Al Kaline / Rich Rollins","UNLISTED_STAR"],
    [231561,"9","Hank Aaron / Willie McCovey / Willie Mays / Orlando Cepeda","STAR_1"],
    [231562,"10","Harmon Killebrew / Dick Stuart / Bob Allison","SEMI_STAR"],
    [231563,"11","Hank Aaron / Ken Boyer / Bill White","UNLISTED_STAR"],
    [231564,"12","Dick Stuart / Al Kaline / Harmon Killebrew","SEMI_STAR"],
    [231566,"14","Dick Nen RC / Nick Willhite RC","COMMON"],
    [231585,"33","Sammy Ellis / Mel Queen RC","COMMON"],
    [231593,"41","Willie McCovey / Leon Wagner","SEMI_STAR"],
    [231599,"47","Jesus Alou RC / Ron Herbel","COMMON"],
    [231613,"61","Bob Rodgers / Ed Sadowski","COMMON"],
    [231626,"74","Bob Priddy RC / Tom Butters","COMMON"],
    [231633,"81","Nellie Fox / Harmon Killebrew","SEMI_STAR"],
    [231646,"94","Jim Britton RC / Larry Maxie RC","COMMON"],
    [231659,"107","Bruce Howard RC / Frank Kreutzer RC","COMMON"],
    [231668,"116","Jay Ward RC / Tony Oliva","SEMI_STAR"],
    [231679,"127","Aubrey Gatewood RC / Dick Simpson","COMMON"],
    [231698,"146","Tommy John RC / Bob Chance RC","STAR_1"],
    [231714,"162","Dick Sisler / Vada Pinson","COMMON"],
    [231719,"167","Mike Brumley Sr RC / Lou Piniella RC","STAR_1"],
    [231734,"182","Carl Yastrzemski / Chuck Schilling","SEMI_STAR"],
    [231744,"192","John Boccabella RC / Billy Cowan RC","COMMON"],
    [231753,"201","Sam Bowens RC / Wally Bunker RC","COMMON"],
    [231771,"219","Al Downing / Jim Bouton","COMMON"],
    [231778,"226","Jerry Grote RC / Larry Yellen RC","COMMON"],
    [231795,"243","Richie Allen RC / John Herrnstein","STAR_1"],
    [231814,"262","Mike Shannon RC / Harry Fanok","SEMI_STAR"],
    [231820,"268","Danny Murtaugh / Bill Virdon","COMMON"],
    [231833,"281","Jake Gibbs / Tom Metcalf RC","COMMON"],
    [231839,"287","Tony Conigliaro RC / Bill Spanswick RC","STAR_1"],
    [231858,"306","Willie Mays / Orlando Cepeda","STAR_2"],
    [231864,"312","Fritz Fisher RC / Fred Gladding RC","COMMON"],
    [231883,"331","Roger Maris / Norm Cash / Mickey Mantle / Al Kaline","STAR_2"],
    [231889,"337","Al Ferrara RC / Jeff Torborg RC","COMMON"],
    [231908,"356","Bill McCool RC / Chico Ruiz RC","COMMON"],
    [231920,"368","Fritz Ackley RC / Don Buford RC","COMMON"],
    [231930,"378","Woody Woodward RC / Jack Smith","COMMON"],
    [231940,"388","John O'Donoghue RC / George Williams","COMMON"],
    [231945,"393","Casey Stengel / Ed Kranepool","SEMI_STAR"],
    [231950,"398","Bill Haas / Dick Smith","COMMON"],
    [231960,"408","Jim Stewart RC / Fred Burdette RC","COMMON"],
    [231970,"418","Darold Knowles RC / Buster Narum RC","COMMON"],
    [231975,"423","Hank Aaron / Willie Mays","STAR_2"],
    [231980,"428","Archie Skeen RC / Pete Smith RC","COMMON"],
    [232004,"452","Gil Garrido RC / Jim Ray Hart RC","COMMON"],
    [232008,"456","Wes Parker RC / John Werhas RC","COMMON"],
    [232011,"459","Pete Charton RC / Dalton Jones RC","COMMON"],
    [232018,"466","Dick Green RC / Aurelio Monteagudo RC","COMMON"],
    [232021,"469","Fred Norman RC / Sterling Slaughter RC","COMMON"],
    [232028,"476","Rico Carty RC / Dick Kelley RC","SEMI_STAR"],
    [232031,"479","Dave Bakenhaster RC / Johnny Lewis RC","COMMON"],
    [232034,"482","John Briggs RC / Danny Cater RC","COMMON"],
    [232040,"488","Pete Mikkelsen RC / Bob Meyer RC","COMMON"],
    [232044,"492","Jim Beauchamp RC / Mike White RC","COMMON"],
    [232051,"499","Chico Salmon RC / Gordon Seyfried RC","COMMON"],
    [232054,"502","Bobby Knoop RC / Bob Lee RC","COMMON"],
    [232061,"509","Gene Alley RC / Orlando McFarlane RC","COMMON"],
    [232064,"512","Willie Horton RC / Joe Sparma RC","SEMI_STAR"],
    [232068,"516","Gerry Arrigo RC / Dwight Siebler RC","COMMON"],
    [232076,"524","Jim Dickson RC / Bobby Klaus RC","COMMON"],
    [232080,"528","Dave Duncan RC / Tommie Reynolds RC","COMMON"],
    [232084,"532","Bud Bloomfield / Joe Nossek RC","COMMON"],
    [232088,"536","Larry Elliot / John Stephenson RC","COMMON"],
    [232093,"541","Phil Roof / Phil Niekro RC","STAR_2"],
    [232096,"544","Steve Hertz RC / Joe Hoerner RC","COMMON"],
    [232100,"548","Wayne Schurr RC / Paul Speckenbach RC","COMMON"],
    [232104,"552","Tom Kelley RC / Sonny Siebert RC","COMMON"],
    [232108,"556","Steve Dillon RC / Ron Locke RC","COMMON"],
    [232113,"561","Dave Bennett RC / Rick Wise RC","COMMON"],
    [232116,"564","Joe McCabe RC / Jerry McNertney RC","COMMON"],
    [232120,"568","Phil Gagliano RC / Cap Peterson RC","COMMON"],
    [232124,"572","Dave Gray RC / Dick Egan","COMMON"],
    [232128,"576","Jerry Hinsley RC / Bill Wakefield RC","COMMON"],
    [232133,"581","Pedro Gonzalez / Archie Moore RC","COMMON"],
  ] as const;
  assert.equal(approved.length, 80);
  assert.equal(new Set(approved.map(row => row[0])).size, 80);
  assert.equal(new Set(approved.map(row => row[1])).size, 80);
  for (const [id, cardNumber, player, tier] of approved) {
    const card = { id, productSetId: "1964_Topps_Baseball_Base", cardNumber, player };
    assert.equal(approvedCardTier("Baseball", player, card), tier);
    assert.equal(approvedCardTier("Football", player, card), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, id: -1 }), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, productSetId: "other-set" }), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, cardNumber: cardNumber + "a" }), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, player: player + " changed" }), null);
  }
});

test("AT-006 draft constraints support exact scoped 1958–66 baseball tiers", async () => {
  const { approvedCardTier } = await import("../src/lib/card-tier-assignments");
  const sample = [[230794,"1966_Topps_Baseball_Rub_Offs","110","Kansas City Athletics","COMMON"],[231405,"1965_Topps_Baseball_Base","597","Joe Nossek / Dick Reese RC / John Sevcik RC","COMMON"],[233736,"1962_Topps_Baseball_Stamps","NNO-199","Danny O'Connell","COMMON"],[234577,"1961_Topps_Baseball_Magic_Rub_Offs","NNO-35","Walt Moryn","COMMON"],[235157,"1960_Topps_Baseball_Base","572","Johnny Antonelli","COMMON"],[235723,"1959_Topps_Baseball_Base","551","Fred Haney","COMMON"],[236248,"1958_Topps_Baseball_Base","489","Jackie Jensen","COMMON"],[230340,"1966_Topps_Baseball_Base","254","Fergie Jenkins RC / Bill Sorrell RC","STAR_2"],[230374,"1966_Topps_Baseball_Base","288","Bill Singer / Don Sutton RC","STAR_2"],[230824,"1965_Topps_Baseball_Base","16","Joe Morgan RC / Sonny Jackson RC","STAR_3"],[231285,"1965_Topps_Baseball_Base","477","Fritz Ackley / Steve Carlton RC","STAR_3"],[231334,"1965_Topps_Baseball_Base","526","Jim Hunter RC / Rene Lachemann RC / Johnny Odom RC / Skip Lockwood RC","STAR_2"],[231389,"1965_Topps_Baseball_Base","581","Tony Perez RC / Kevin Collins RC / Dave Ricketts RC","STAR_2"]] as const;
  for (const [id, productSetId, cardNumber, player, tier] of sample) {
    const card = { id, productSetId, cardNumber, player };
    assert.equal(approvedCardTier("Baseball", player, card), tier);
    assert.equal(approvedCardTier("Baseball", player, { ...card, productSetId: productSetId + "_Variant" }), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, cardNumber: cardNumber + "a" }), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, id: -1 }), null);
    assert.equal(approvedCardTier("Baseball", player, { ...card, player: player + " changed" }), null);
    assert.equal(approvedCardTier("Basketball", player, card), null);
  }
});
