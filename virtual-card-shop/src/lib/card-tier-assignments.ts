import type { PlayerTier } from "@prisma/client";
import type { CardTierContext } from "./player-tier-c003";

// Atlas AT-001. These are tiers for exact cards, not player-name aliases.
type Assignment = readonly [sport: string, setId: string, number: string, display: string, tier: PlayerTier];
const assignments: ReadonlyMap<number, Assignment> = new Map<number, Assignment>([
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
]);

export function approvedCardTier(sport: string, display: string | null | undefined, card?: CardTierContext): PlayerTier | null {
  if (!card) return null;
  const match = assignments.get(card.id);
  if (!match) return null;
  const [expectedSport, setId, number, expectedDisplay, tier] = match;
  return sport === expectedSport && card.productSetId === setId && card.cardNumber === number
    && card.player === expectedDisplay && display === expectedDisplay ? tier : null;
}
