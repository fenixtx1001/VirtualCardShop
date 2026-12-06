// 1989 U.S. Topps Nintendo: physical pack has two stickers and three game cards.
// Equal distinct-game selection is a VCS estimate, not historical game-level collation.
export const NINTENDO_PRODUCT_ID = "1989_Topps_Nintendo";
const baseId = NINTENDO_PRODUCT_ID + "_Base";
const gameIds = ["Super_Mario_Bros","Super_Mario_Bros_2","Legend_of_Zelda","Zelda_II","Punch_Out","Double_Dragon"].map(x => NINTENDO_PRODUCT_ID + "_" + x + "_Scratch_Offs");
type SetConfig = { id: string; isBase: boolean; isInsert: boolean; oddsPerPack: number | null };
export function nintendoScratchSlots(sets: SetConfig[], cardsPerPack: number, rng = Math.random): {setId:string;count:number}[] {
  const base = sets.filter(s => s.isBase);
  const games = sets.filter(s => !s.isBase);
  if (cardsPerPack !== 5 || sets.length !== 7 || base.length !== 1 || base[0].id !== baseId || base[0].isInsert || base[0].oddsPerPack !== null ||
      games.length !== 6 || new Set(games.map(s=>s.id)).size !== 6 || games.some(s => !gameIds.includes(s.id) || !s.isInsert || s.oddsPerPack !== 2)) {
    throw new Error("Nintendo fixed-slot pack configuration invalid: expected 2 stickers and 3 of 6 scratch-off sets.");
  }
  const pool = [...games];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0,3).map(s=>({setId:s.id,count:1}));
}
