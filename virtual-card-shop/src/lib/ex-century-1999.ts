// Product-specific 1999 E-X Century baseball collation. Historical family odds
// are distinguished from virtual estimates in the Set Factory manifest.
export const EX_CENTURY_1999 = "1999_SkyBox_E-X_Century_Baseball";
export const EX_CENTURY_FAMILIES = ["Essential_Credentials_Now","Essential_Credentials_Future","E_X_Quisite","Favorites_for_Fenway_Park_99","Milestones_of_the_Century","Authen_Kicks"].map(k=>EX_CENTURY_1999+"_"+k);
const milestoneLimits=[20,70,66,350,98,17,40,400,114,98];
const relicLimits=[144,175,165,205,205,205,180,205,205];
export function exCenturyWeight(setId:string, number:string):number {
  const n=Number.parseInt(number,10);
  let weight=1;
  if(setId===EX_CENTURY_FAMILIES[0]) weight=n;
  else if(setId===EX_CENTURY_FAMILIES[1]) weight=121-n;
  else if(setId===EX_CENTURY_FAMILIES[4]) weight=milestoneLimits[n-1];
  else if(setId===EX_CENTURY_FAMILIES[5]) weight=/^[BR]1AK$/.test(number.replace(/\s/g,""))?8:relicLimits[n-1];
  if(!Number.isFinite(weight)||weight<=0)throw new Error("Invalid E-X Century card weight "+setId+" "+number);
  return weight;
}
export function exCenturyPick<T extends {cardNumber:string}>(setId:string,pool:T[],rng=Math.random):T|undefined {
  if(!pool.length)return undefined;
  let x=rng()*pool.reduce((sum,c)=>sum+exCenturyWeight(setId,c.cardNumber),0);
  for(const c of pool){x-=exCenturyWeight(setId,c.cardNumber);if(x<0)return c}
  return pool[pool.length-1];
}
export function exCenturyMiddle(sets:{id:string;oddsPerPack:number|null}[],rng=Math.random) {
  const configured=EX_CENTURY_FAMILIES.map(id=>sets.find(s=>s.id===id));
  if(configured.some(s=>!s||!s.oddsPerPack||s.oddsPerPack<1)||sets.some(s=>!EX_CENTURY_FAMILIES.includes(s.id)))throw new Error("E-X Century unexpected insert pool");
  const probability=configured.reduce((sum,s)=>sum+1/(s!.oddsPerPack!),0);
  if(probability>.5)throw new Error("E-X Century middle-slot odds exceed available probability");
  let u=rng();
  if(u<.5)return {prospect:true,setId:null};
  u-=.5;
  for(const s of configured){u-=1/s!.oddsPerPack!;if(u<0)return {prospect:false,setId:s!.id}}
  return {prospect:false,setId:null};
}
