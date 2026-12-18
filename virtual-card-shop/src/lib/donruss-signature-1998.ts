export const SIGNATURE_1998 = "1998_Donruss_Signature_Series_Baseball";
export const SIGNATURE_PROOF_ODDS = 18;
// VCS estimate: reported production counts as relative pool weights, not wrapper odds.
export const SIGNATURE_HITS = [
  { key: "Red_Signature", weight: 213287, count: 98, odds: 2 },
  { key: "Century_Marks", weight: 12200, count: 122, odds: 31 },
  { key: "Millennium_Marks", weight: 115695, count: 125, odds: 3 },
  { key: "Significant_Signatures", weight: 33000, count: 17, odds: 11 },
  { key: "Signing_Bonus", weight: 1562, count: 32, odds: 241 },
] as const;
export const SIGNATURE_TOTAL = SIGNATURE_HITS.reduce((a,b)=>a+b.weight,0);
export const signatureId = (key:string) => SIGNATURE_1998+"_"+key;
type SetConfig = { id:string; isBase:boolean; oddsPerPack:number|null };
export function validateSignatureSets(sets:readonly SetConfig[], cardsPerPack:number) {
  const base = sets.filter(s=>s.isBase);
  const active = sets.filter(s=>!s.isBase&&(s.oddsPerPack??0)>0);
  if(cardsPerPack!==5 || base.length!==1 || base[0].id!==signatureId("Base") ||
     active.length!==6 ||
     !active.some(s=>s.id===signatureId("Signature_Proofs")&&s.oddsPerPack===SIGNATURE_PROOF_ODDS) ||
     SIGNATURE_HITS.some(h=>!active.some(s=>s.id===signatureId(h.key)&&s.oddsPerPack===h.odds)))
    throw new Error("1998 Signature Series pack pools invalid");
}
export function rollSignaturePack(random:()=>number=Math.random) {
  let r = random()*SIGNATURE_TOTAL;
  let hit = SIGNATURE_HITS[SIGNATURE_HITS.length-1];
  for(const h of SIGNATURE_HITS) { if(r<h.weight){hit=h;break;} r-=h.weight; }
  const inserts = [{setId:signatureId(hit.key),count:1}];
  if(random()<1/SIGNATURE_PROOF_ODDS) inserts.push({setId:signatureId("Signature_Proofs"),count:1});
  return inserts;
}
