export const SPACE_JAM = "1996-97_Upper_Deck_Space_Jam";
export const SPACE_JAM_BASE = SPACE_JAM + "_Base";
const sid = (key: string) => SPACE_JAM + "_" + key;
type SetConfig = { id: string; isBase: boolean; isInsert: boolean; oddsPerPack: number | null };
type Card = { productSetId: string | null; cardNumber: string };
type PricedCard = Card & { bookValue: number };
type Rule = { setId: string; count: number; odds: number };
type Profile = { name: string; series: 1 | 2; cardsPerPack: number; weight: number; rules: Rule[] };
const rule = (key: string, count: number, odds: number): Rule => ({ setId: sid(key), count, odds });
// One SKU: mix series 50:50; split S1 equally between regular and Value-Added.
// Mix, Tune Squad Value-Added odds, and Silver Screen odds are VCS estimates.
// Retail intentionally excluded until its wrapper/odds can be authenticated.
export const spaceJamProfiles: Profile[] = [
 { name: "Series 1 Regular", series: 1, cardsPerPack: 8, weight: .25, rules: [rule("Marvins_Flip_Clips",1,1),rule("Jordans_Tune_Squad",1,13),rule("Animotion",1,72),rule("Scratchers",1,12)] },
 { name: "Series 1 Value-Added", series: 1, cardsPerPack: 8, weight: .25, rules: [rule("Marvins_Flip_Clips",2,1),rule("Jordans_Tune_Squad",1,13),rule("Animotion",1,36),rule("Scratchers",1,3)] },
 { name: "Series 2", series: 2, cardsPerPack: 6, weight: .5, rules: [rule("Cosmic_Showdown_Stick_Ons",1,1),rule("Jordans_Silver_Screen",1,12)] },
];
const expected = new Map<string, { series: 1 | 2; prefix: string; count: number; odds: number }>([
 [sid("Marvins_Flip_Clips"),{series:1,prefix:"F",count:30,odds:2}],
 [sid("Jordans_Tune_Squad"),{series:1,prefix:"T",count:10,odds:26}],
 [sid("Animotion"),{series:1,prefix:"AN",count:4,odds:96}],
 [sid("Scratchers"),{series:1,prefix:"SC",count:9,odds:10}],
 [sid("Cosmic_Showdown_Stick_Ons"),{series:2,prefix:"CS",count:30,odds:2}],
 [sid("Jordans_Silver_Screen"),{series:2,prefix:"JS",count:15,odds:24}],
]);
export function validateSpaceJamSets(sets: SetConfig[], maxCards: number) {
 const base=sets.find(s=>s.id===SPACE_JAM_BASE);
 if(maxCards!==8 || sets.length!==7 || !base?.isBase || base.isInsert || base.oddsPerPack!==null ||
   sets.filter(s=>s.id!==SPACE_JAM_BASE).some(s=>s.isBase || !s.isInsert || expected.get(s.id)?.odds!==s.oddsPerPack))
  throw new Error("Space Jam pack profile requires the complete seven-subset configuration.");
}
export function spaceJamEligible(card: Card, series: 1 | 2) {
 const id=card.productSetId;
 if(id===SPACE_JAM_BASE) {
  if(!/^[1-9]\d*$/.test(card.cardNumber))return false;
  const n=Number(card.cardNumber); return series===1 ? n>=1&&n<=60 : n>=61&&n<=105;
 }
 const spec=expected.get(id??"");
 if(!spec || spec.series!==series || !card.cardNumber.startsWith(spec.prefix))return false;
 const suffix=card.cardNumber.slice(spec.prefix.length);
 return /^[1-9]\d*$/.test(suffix)&&Number(suffix)<=spec.count;
}
export function rollSpaceJamPack(sets: SetConfig[],maxCards: number,random=Math.random) {
 validateSpaceJamSets(sets,maxCards);
 const u=random(); const profile=spaceJamProfiles[u<.25?0:u<.5?1:2];
 const inserts=profile.rules.filter(r=>r.odds===1||random()<1/r.odds).map(({setId,count})=>({setId,count}));
 return {...profile,inserts};
}
export function validateSpaceJamBaseImages(cards: (Card & {frontImageUrl: string|null;backImageUrl:string|null})[]) {
 if(cards.length!==105 || new Set(cards.map(c=>c.cardNumber)).size!==105 ||
  cards.some(c=>!(spaceJamEligible(c,1)||spaceJamEligible(c,2)) || !c.frontImageUrl?.trim() || !c.backImageUrl?.trim() || c.frontImageUrl.trim()===c.backImageUrl.trim()))
   throw new Error("Space Jam release requires 105 distinct numbered base cards with separate front and back images.");
}
export function summarizeSpaceJam(cards: PricedCard[]) {
 const pools = new Map<string, PricedCard[]>();
 for(const c of cards){const id=c.productSetId??""; const list=pools.get(id)??[];list.push(c);pools.set(id,list);}
 const mean=(list:PricedCard[],count:number)=>{
  if(list.length!==count || new Set(list.map(c=>c.cardNumber)).size!==count)throw new Error("Space Jam pricing pool incomplete");
  return list.reduce((sum,c)=>sum+c.bookValue,0)/count;
 };
 const baseMeans: Record<1|2,number> = {1:mean((pools.get(SPACE_JAM_BASE)??[]).filter(c=>spaceJamEligible(c,1)),60),2:mean((pools.get(SPACE_JAM_BASE)??[]).filter(c=>spaceJamEligible(c,2)),45)};
 let evPerPack=0,expectedInsertsPerPack=0;
 const totals = new Map<string,{pHit:number,avgInsertValue:number,insertCardCount:number}>();
 for(const profile of spaceJamProfiles){
  const base=baseMeans[profile.series];
  evPerPack+=profile.weight*profile.cardsPerPack*base;
  for(const r of profile.rules){
   const spec=expected.get(r.setId)!;
   const avg=mean((pools.get(r.setId)??[]).filter(c=>spaceJamEligible(c,profile.series)),spec.count);
   const p=profile.weight/r.odds;
   evPerPack+=p*r.count*(avg-base); expectedInsertsPerPack+=p*r.count;
   const t=totals.get(r.setId)??{pHit:0,avgInsertValue:avg,insertCardCount:spec.count};
   t.pHit+=p;totals.set(r.setId,t);
  }
 }
 return {avgBaseValue:(baseMeans[1]+baseMeans[2])/2,evPerPack,expectedInsertsPerPack,inserts:[...totals].map(([productSetId,t])=>({productSetId,oddsPerPack:expected.get(productSetId)!.odds,...t}))};
}
