import type { PlayerTier } from "@prisma/client";
import type { CardTierContext } from "./player-tier-c003";

// Atlas approvals. These are tiers for exact cards, not player-name aliases.
type Assignment = readonly [sport: string, setId: string, number: string, display: string, tier: PlayerTier];
const assignments: ReadonlyMap<number, Assignment> = new Map<number, Assignment>([
  // AT-001
  [229503, ["Baseball", "1967_Topps_Baseball_Base", "62", "1st Series Checklist 1-109", "COMMON"]],
  [229544, ["Baseball", "1967_Topps_Baseball_Base", "103", "2nd Series Checklist 110-196", "SEMI_STAR"]],
  [229632, ["Baseball", "1967_Topps_Baseball_Base", "191", "3rd Series Checklist 197-283", "SEMI_STAR"]],
  [229703, ["Baseball", "1967_Topps_Baseball_Base", "262", "Kansas City Athletics", "COMMON"]],
  [229719, ["Baseball", "1967_Topps_Baseball_Base", "278", "4th Series Checklist 284-370", "COMMON"]],
  [229802, ["Baseball", "1967_Topps_Baseball_Base", "361", "5th Series Checklist 371-457", "SEMI_STAR"]],
  [229895, ["Baseball", "1967_Topps_Baseball_Base", "454", "6th Series Checklist 458-533", "COMMON"]],
  [229972, ["Baseball", "1967_Topps_Baseball_Base", "531", "7th Series Checklist 534-609", "COMMON"]],
  [230010, ["Baseball", "1967_Topps_Baseball_Base", "569", "Rod Carew RC / Hank Allen RC", "STAR_1"]],
  [246927, ["Basketball", "1980_Topps_Basketball_base", "34-139-174", "Larry Bird / Magic Johnson / Julius Erving", "STAR_3"]],
  // AT-002
  [232350, ["Baseball", "1963_Topps_Baseball_Base", "39", "Los Angeles Angels", "COMMON"]],
  [232585, ["Baseball", "1963_Topps_Baseball_Base", "274", "Checklist 265-352", "COMMON"]],
  [232623, ["Baseball", "1963_Topps_Baseball_Base", "312", "Houston Colt .45s", "COMMON"]],
  [232673, ["Baseball", "1963_Topps_Baseball_Base", "362", "Checklist 353-429", "SEMI_STAR"]],
  [232708, ["Baseball", "1963_Topps_Baseball_Base", "397", "Kansas City Athletics", "COMMON"]],
  [232742, ["Baseball", "1963_Topps_Baseball_Base", "431", "Checklist 430-506", "COMMON"]],
  [232820, ["Baseball", "1963_Topps_Baseball_Base", "509", "Checklist 507-576", "COMMON"]],
  [231703, ["Baseball", "1964_Topps_Baseball_Base", "151", "Kansas City Athletics", "COMMON"]],
  [231765, ["Baseball", "1964_Topps_Baseball_Base", "213", "Los Angeles Angels", "COMMON"]],
  [231826, ["Baseball", "1964_Topps_Baseball_Base", "274", "Checklist 265-352", "COMMON"]],
  [231914, ["Baseball", "1964_Topps_Baseball_Base", "362", "Checklist 353-429", "COMMON"]],
  [231990, ["Baseball", "1964_Topps_Baseball_Base", "438", "Checklist 430-506", "COMMON"]],
  [232069, ["Baseball", "1964_Topps_Baseball_Base", "517", "Checklist 507-587", "COMMON"]],
  [230887, ["Baseball", "1965_Topps_Baseball_Base", "79", "1st Series Checklist 1-88", "SEMI_STAR"]],
  [230912, ["Baseball", "1965_Topps_Baseball_Base", "104", "2nd Series Checklist 89-176", "COMMON"]],
  [230959, ["Baseball", "1965_Topps_Baseball_Base", "151", "Kansas City Athletics", "COMMON"]],
  [230997, ["Baseball", "1965_Topps_Baseball_Base", "189", "3rd Series Checklist 177-264", "COMMON"]],
  [231081, ["Baseball", "1965_Topps_Baseball_Base", "273", "4th Series Checklist 265-352", "COMMON"]],
  [231101, ["Baseball", "1965_Topps_Baseball_Base", "293", "Los Angeles Angels", "COMMON"]],
  [231169, ["Baseball", "1965_Topps_Baseball_Base", "361", "5th Series Checklist 353-429", "COMMON"]],
  [231251, ["Baseball", "1965_Topps_Baseball_Base", "443", "6th Series Checklist 430-506", "COMMON"]],
  [231316, ["Baseball", "1965_Topps_Baseball_Base", "508", "7th Series Checklist 507-598", "COMMON"]],
  [230120, ["Baseball", "1966_Topps_Baseball_Base", "34", "1st Series Checklist 1-88", "COMMON"]],
  [230187, ["Baseball", "1966_Topps_Baseball_Base", "101", "2nd Series Checklist 89-176", "COMMON"]],
  [230269, ["Baseball", "1966_Topps_Baseball_Base", "183", "3rd Series Checklist 177-264", "COMMON"]],
  [230365, ["Baseball", "1966_Topps_Baseball_Base", "279", "4th Series Checklist 265-352", "COMMON"]],
  [230449, ["Baseball", "1966_Topps_Baseball_Base", "363", "5th Series Checklist 353-429", "COMMON"]],
  [230530, ["Baseball", "1966_Topps_Baseball_Base", "444", "6th Series Checklist 430-506", "COMMON"]],
  [230578, ["Baseball", "1966_Topps_Baseball_Base", "492", "Kansas City Athletics", "COMMON"]],
  [230603, ["Baseball", "1966_Topps_Baseball_Base", "517", "7th Series Checklist 507-598", "COMMON"]],
  [229474, ["Baseball", "1967_Topps_Baseball_Base", "33", "Sal Bando RC / Randy Schwartz RC", "SEMI_STAR"]],
  [229504, ["Baseball", "1967_Topps_Baseball_Base", "63", "Lou Brock / Curt Flood", "SEMI_STAR"]],
  [229534, ["Baseball", "1967_Topps_Baseball_Base", "93", "Stan Bahnsen RC / Bobby Murcer", "SEMI_STAR"]],
  [229550, ["Baseball", "1967_Topps_Baseball_Base", "109", "Rocky Colavito / Leon Wagner", "SEMI_STAR"]],
  [229578, ["Baseball", "1967_Topps_Baseball_Base", "137", "Ron Clark RC / Jim Ollom RC", "COMMON"]],
  [229584, ["Baseball", "1967_Topps_Baseball_Base", "143", "Pete Ward / Don Buford", "COMMON"]],
  [229592, ["Baseball", "1967_Topps_Baseball_Base", "151", "Moe Mows Down 11", "COMMON"]],
  [229593, ["Baseball", "1967_Topps_Baseball_Base", "152", "Palmer Blanks Dodgers", "SEMI_STAR"]],
  [229595, ["Baseball", "1967_Topps_Baseball_Base", "154", "Orioles Win 4th Straight", "COMMON"]],
  [229596, ["Baseball", "1967_Topps_Baseball_Base", "155", "The Winners Celebrate", "COMMON"]],
  [229645, ["Baseball", "1967_Topps_Baseball_Base", "204", "Mike Epstein RC / Tom Phoebus RC", "COMMON"]],
  [229657, ["Baseball", "1967_Topps_Baseball_Base", "216", "Norm Cash / Al Kaline", "SEMI_STAR"]],
  [229675, ["Baseball", "1967_Topps_Baseball_Base", "234", "Sandy Koufax / Mike Cuellar / Juan Marichal", "STAR_1"]],
  [229677, ["Baseball", "1967_Topps_Baseball_Base", "236", "Sandy Koufax / Juan Marichal / Bob Gibson / Gaylord Perry", "STAR_1"]],
  [229678, ["Baseball", "1967_Topps_Baseball_Base", "237", "Sam McDowell / Jim Kaat / Earl Wilson", "COMMON"]],
  [229679, ["Baseball", "1967_Topps_Baseball_Base", "238", "Sandy Koufax / Jim Bunning / Bob Veale", "STAR_1"]],
  [229681, ["Baseball", "1967_Topps_Baseball_Base", "240", "Matty Alou / Felipe Alou / Rico Carty", "COMMON"]],
  [229707, ["Baseball", "1967_Topps_Baseball_Base", "266", "Willie Stargell / Donn Clendenon", "SEMI_STAR"]],
  [229750, ["Baseball", "1967_Topps_Baseball_Base", "309", "Johnny Callison / Richie Allen", "SEMI_STAR"]],
  [229755, ["Baseball", "1967_Topps_Baseball_Base", "314", "Mike Andrews RC / Reggie Smith RC", "SEMI_STAR"]],
  [229853, ["Baseball", "1967_Topps_Baseball_Base", "412", "Norm Miller RC / Doug Rader RC", "COMMON"]],
  [229864, ["Baseball", "1967_Topps_Baseball_Base", "423", "Willie Mays / Willie McCovey", "STAR_1"]],
  [229869, ["Baseball", "1967_Topps_Baseball_Base", "428", "Tom Hutton RC / Gene Michael RC", "COMMON"]],
  [229904, ["Baseball", "1967_Topps_Baseball_Base", "463", "Sam McDowell / Sonny Siebert", "COMMON"]],
  [229913, ["Baseball", "1967_Topps_Baseball_Base", "472", "John Gelnar / George Spriggs RC", "COMMON"]],
  [229927, ["Baseball", "1967_Topps_Baseball_Base", "486", "Rich Reese / Bill Whitby RC", "COMMON"]],
  [229967, ["Baseball", "1967_Topps_Baseball_Base", "526", "Pat Dobson RC / George Korince RC", "COMMON"]],
  [229983, ["Baseball", "1967_Topps_Baseball_Base", "542", "Rick Monday RC / Tony Pierce RC", "SEMI_STAR"]],
  [229988, ["Baseball", "1967_Topps_Baseball_Base", "547", "Russ Gibson RC / Bill Rohr RC", "COMMON"]],
  [229994, ["Baseball", "1967_Topps_Baseball_Base", "553", "Mike Hegan / Thad Tillotson RC", "SEMI_STAR"]],
  [229999, ["Baseball", "1967_Topps_Baseball_Base", "558", "Mark Belanger RC / Bill Dillman RC", "UNLISTED_STAR"]],
  [230017, ["Baseball", "1967_Topps_Baseball_Base", "576", "Ramon Hernandez RC / Norm Gigon RC", "COMMON"]],
  [230039, ["Baseball", "1967_Topps_Baseball_Base", "598", "Walt Williams RC / Ed Stroud RC", "COMMON"]],
  [230044, ["Baseball", "1967_Topps_Baseball_Base", "603", "Tim Talton RC / Ramon Webster RC", "COMMON"]],
  [230049, ["Baseball", "1967_Topps_Baseball_Base", "608", "Rich Nye RC / John Upham RC", "COMMON"]],
]);

export function approvedCardTier(sport: string, display: string | null | undefined, card?: CardTierContext): PlayerTier | null {
  if (!card) return null;
  const match = assignments.get(card.id);
  if (!match) return null;
  const [expectedSport, setId, number, expectedDisplay, tier] = match;
  return sport === expectedSport && card.productSetId === setId && card.cardNumber === number
    && card.player === expectedDisplay && display === expectedDisplay ? tier : null;
}
