// Owner-approved aliases (A001). Sport scoped and pinned to the existing canonical profile.
// Version-controlled to avoid a schema migration or per-card database queries.
// Do not infer aliases from similarity. Add only reviewed mappings.
export type PlayerTierAlias = {
  sport: string;
  alias: string;
  canonicalName: string;
  normalizedName: string;
  targetId: number;
};
export const PLAYER_TIER_ALIASES: readonly PlayerTierAlias[] = Object.freeze([
  { sport: "Football", alias: "donald reche caldwell", canonicalName: "Reche Caldwell", normalizedName: "reche caldwell", targetId: 291804 },
  { sport: "Football", alias: "rocket ismail", canonicalName: "Raghib Ismail", normalizedName: "raghib ismail", targetId: 3158 },
  { sport: "Baseball", alias: "gabriel white", canonicalName: "Gabe White", normalizedName: "gabe white", targetId: 4063 },
  { sport: "Baseball", alias: "kaz ishii", canonicalName: "Kazuhisa Ishii", normalizedName: "kazuhisa ishii", targetId: 298567 },
  { sport: "Baseball", alias: "orestes minoso", canonicalName: "Minnie Minoso", normalizedName: "minnie minoso", targetId: 157059 },
  { sport: "Baseball", alias: "catfish hunter", canonicalName: "Jim Hunter", normalizedName: "jim hunter", targetId: 66490 },
  { sport: "Baseball", alias: "david nilsson", canonicalName: "Dave Nilsson", normalizedName: "dave nilsson", targetId: 1449 },
  { sport: "Football", alias: "william roaf", canonicalName: "Willie Roaf", normalizedName: "willie roaf", targetId: 4594 },
  { sport: "Baseball", alias: "alexis rios", canonicalName: "Alex Rios", normalizedName: "alex rios", targetId: 310663 },
  { sport: "Baseball", alias: "ed mathews", canonicalName: "Eddie Mathews", normalizedName: "eddie mathews", targetId: 91689 },
  { sport: "Baseball", alias: "james fregosi", canonicalName: "Jim Fregosi", normalizedName: "jim fregosi", targetId: 148517 },
  { sport: "Baseball", alias: "joseph torre", canonicalName: "Joe Torre", normalizedName: "joe torre", targetId: 157250 },
  { sport: "Baseball", alias: "luman harris", canonicalName: "Lum Harris", normalizedName: "lum harris", targetId: 235902 },
  { sport: "Baseball", alias: "mateo alou", canonicalName: "Matty Alou", normalizedName: "matty alou", targetId: 201682 },
  { sport: "Baseball", alias: "pat strange", canonicalName: "Patrick Strange", normalizedName: "patrick strange", targetId: 282372 },
  { sport: "Baseball", alias: "robert keppel", canonicalName: "Bob Keppel", normalizedName: "bob keppel", targetId: 282299 },
  { sport: "Baseball", alias: "rodney carew", canonicalName: "Rod Carew", normalizedName: "rod carew", targetId: 4253 },
  { sport: "Baseball", alias: "ronald santo", canonicalName: "Ron Santo", normalizedName: "ron santo", targetId: 186136 },
  { sport: "Baseball", alias: "steve lerud", canonicalName: "Steven Lerud", normalizedName: "steven lerud", targetId: 310981 },
  { sport: "Football", alias: "snoop minnis", canonicalName: "Marvin Minnis", normalizedName: "marvin minnis", targetId: 102734 },
  // C002 owner-approved exact aliases.
  { sport: "Baseball", alias: "rod carew i", canonicalName: "Rod Carew", normalizedName: "rod carew", targetId: 4253 },
  { sport: "Baseball", alias: "rod carew ii", canonicalName: "Rod Carew", normalizedName: "rod carew", targetId: 4253 },
  { sport: "Baseball", alias: "rod carew iii", canonicalName: "Rod Carew", normalizedName: "rod carew", targetId: 4253 },
  { sport: "Baseball", alias: "rod carew iv", canonicalName: "Rod Carew", normalizedName: "rod carew", targetId: 4253 },
  { sport: "Baseball", alias: "rod carew v", canonicalName: "Rod Carew", normalizedName: "rod carew", targetId: 4253 },
  { sport: "Basketball", alias: "jim rodgers", canonicalName: "Jimmy Rodgers", normalizedName: "jimmy rodgers", targetId: 143974 },
  // Owner-approved 1965–67 Topps aliases, 2026-12-02.
  {"sport":"Baseball","alias":"dick reese","canonicalName":"Rich Reese","normalizedName":"rich reese","targetId":236007},
  {"sport":"Baseball","alias":"joe jay","canonicalName":"Joey Jay","normalizedName":"joey jay","targetId":312029},
  {"sport":"Baseball","alias":"joel horlen","canonicalName":"Joe Horlen","normalizedName":"joe horlen","targetId":236080},
  {"sport":"Baseball","alias":"johnny odom","canonicalName":"John Odom","normalizedName":"john odom","targetId":172963},
  {"sport":"Baseball","alias":"mudcat grant","canonicalName":"Jim Grant","normalizedName":"jim grant","targetId":235568},
  {"sport":"Baseball","alias":"sandy alomar sr","canonicalName":"Sandy Alomar","normalizedName":"sandy alomar","targetId":605},
  // Owner-approved Batch 011, 1964 Topps Baseball.
  {"sport":"Baseball","alias":"johnny orsino","canonicalName":"John Orsino","normalizedName":"john orsino","targetId":312034},
  {"sport":"Baseball","alias":"bob lillis","canonicalName":"Bob Lillis MGR","normalizedName":"bob lillis mgr","targetId":4399},
  // Owner-approved 1964 Topps spelling reconciliation.
  {"sport":"Baseball","alias":"tony la russa","canonicalName":"Tony LaRussa","normalizedName":"tony larussa","targetId":5273},
  // Owner-approved Batch 012, 1963 Topps Baseball.
  {"sport":"Baseball","alias":"charley james","canonicalName":"Charlie James","normalizedName":"charlie james","targetId":311903},
  {"sport":"Baseball","alias":"jim lemon","canonicalName":"Jim Lemon MGR","normalizedName":"jim lemon mgr","targetId":275269},
  {"sport":"Baseball","alias":"billy gardner","canonicalName":"Billy Gardner MGR","normalizedName":"billy gardner mgr","targetId":4511},
]);
const key = (sport: string, name: string) => sport.trim() + "::" + name;

export function createAliasRegistry(entries: readonly PlayerTierAlias[]) {
  const aliases = new Map<string, PlayerTierAlias>();
  const targets = new Map<string, PlayerTierAlias>();
  const ids = new Map<number, PlayerTierAlias>();
  for (const entry of entries) {
    const a = key(entry.sport, entry.alias);
    const t = key(entry.sport, entry.normalizedName);
    if (!entry.sport || !entry.alias || !entry.normalizedName || !entry.canonicalName ||
        !Number.isInteger(entry.targetId) || entry.targetId <= 0 || a === t || aliases.has(a)) {
      throw new Error("Invalid or duplicate player tier alias: " + a);
    }
    const prior = targets.get(t);
    const priorId = ids.get(entry.targetId);
    if ((prior && prior.targetId !== entry.targetId) ||
        (priorId && key(priorId.sport, priorId.normalizedName) !== t)) {
      throw new Error("Conflicting player tier alias target: " + t);
    }
    aliases.set(a, entry);
    targets.set(t, entry);
    ids.set(entry.targetId, entry);
  }
  for (const t of targets.keys()) {
    if (aliases.has(t)) throw new Error("Player tier alias chains are not allowed: " + t);
  }
  return { aliases, targets, ids };
}
const registry = createAliasRegistry(PLAYER_TIER_ALIASES);
export function approvedAliasFor(sport: string, normalizedName: string) {
  return registry.aliases.get(key(sport, normalizedName));
}
export function protectedAliasTarget(sport: string, normalizedName: string) {
  return registry.targets.get(key(sport, normalizedName));
}
export function protectedAliasTargetById(id: number) {
  return registry.ids.get(id);
}
export function aliasTargetMatches(
  target: PlayerTierAlias,
  profile: { id: number; sport: string; normalizedName: string; canonicalName: string } | null | undefined
) {
  return !!profile && profile.id === target.targetId && profile.sport === target.sport &&
    profile.normalizedName === target.normalizedName && profile.canonicalName === target.canonicalName;
}
