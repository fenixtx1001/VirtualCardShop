// Opt-in 2000 Playoff Contenders Football collation. All ticket group
// rates and scarce insert odds are VCS estimates, not manufacturer claims.
export const CONTENDERS_2000="2000_Playoff_Contenders_Football";
export const CONTENDERS_BASE_GROUPS=[{name:"NFL Rookie Ticket",rate:1/10},{name:"NFL Europe Ticket",rate:1/30},{name:"Veteran Playoff Ticket",rate:1/60}] as const;
const championship=CONTENDERS_2000+"_Championship_Ticket";
export const CONTENDERS_INSERTS=["Championship_Ticket","Championship_Fabric","Hawaii_5_O","MVP_Contenders","Contender_Quads","Ultimate_Quads","Rookie_of_the_Year_Contenders","Rookie_of_the_Year_Contenders_Signatures","Touchdown_Tandems","Touchdown_Tandems_Total","Round_Numbers_Autographs","Round_Numbers_Autographs_Gold"].map(s=>CONTENDERS_2000+"_"+s);
type SetInfo={id:string;oddsPerPack:number|null};
type CardInfo={cardNumber:string;variant?:string|null};
export function contendersWeight(card:CardInfo):number {
  if(card.variant?.includes("VCS_PACK_EXCLUDED"))return 0;
  const m=/Serial numbered \/(\d+);/.exec(card.variant??"");
  // CF15 TCDB /300 vs retailer /250 unsigned + /50 signed. Use 250
  // as effective selection weight; preserve catalog serial statement.
  if(card.variant?.includes("VCS_CF15_WEIGHT_250"))return 250;
  return m?Number(m[1]):1;
}
export function contendersPick<T extends CardInfo>(pool:T[],rng=Math.random):T|undefined{
  const eligible=pool.filter(c=>contendersWeight(c)>0);
  let target=rng()*eligible.reduce((s,c)=>s+contendersWeight(c),0);
  for(const c of eligible){target-=contendersWeight(c);if(target<0)return c}
  return eligible[eligible.length-1];
}
export function contendersSlots(sets:SetInfo[],rng=Math.random){
  if(sets.length!==CONTENDERS_INSERTS.length||CONTENDERS_INSERTS.some(id=>!sets.some(s=>s.id===id&&s.oddsPerPack&&s.oddsPerPack>=1)))throw new Error("Contenders insert configuration mismatch");
  const champ=sets.find(s=>s.id===championship)!;
  const others=sets.filter(s=>s.id!==championship);
  const ticketTotal=CONTENDERS_BASE_GROUPS.reduce((s,g)=>s+g.rate,0)+1/champ.oddsPerPack!;
  if(ticketTotal>1||others.reduce((s,c)=>s+1/c.oddsPerPack!,0)>1)throw new Error("Contenders slot probabilities invalid");
  let ticket=rng(),baseGroup:string|null=null;
  const insertIds:string[]=[];
  for(const g of CONTENDERS_BASE_GROUPS){if(ticket<g.rate){baseGroup=g.name;break}ticket-=g.rate}
  if(!baseGroup&&ticket<1/champ.oddsPerPack!)insertIds.push(champ.id);
  let hit=rng();
  for(const s of others){hit-=1/s.oddsPerPack!;if(hit<0){insertIds.push(s.id);break}}
  return {baseGroup,insertIds};
}
