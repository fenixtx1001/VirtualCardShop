// Staged review only. Authen-Kicks and separate checklists withheld pending verification.
// One middle chase slot, unconditional marginal family rates, not independent rolls.
export function openReviewPack(cards, rng=Math.random) {
 const families={"Essential Credentials Now":0.007246376811594203,"Essential Credentials Future":0.007246376811594203,"E-X Quisite":0.05555555555555555,"Favorites for Fenway Park '99":0.027777777777777776,"Milestones of the Century":0.001272264631043257};
 const pick=(pool,weighted=false)=>{if(!pool.length)throw Error("Empty pool");let x=rng()*pool.reduce((a,c)=>a+(weighted?c.weight:1),0);for(const c of pool){x-=weighted?c.weight:1;if(x<0)return c}return pool.at(-1)};
 const regular=cards.filter(c=>c.family==="Base"&&c.subset==="Regular"), prospects=cards.filter(c=>c.family==="Base"&&c.subset==="Prospects");
 let u=rng(),mid;
 if(u<.5)mid=pick(prospects);
 else{u-=.5;for(const [family,p] of Object.entries(families)){if(u<p){mid=pick(cards.filter(c=>c.family===family),family.startsWith("Essential Credentials")||family==="Milestones of the Century");break}u-=p}}
 const a=pick(regular),b=pick(regular.filter(c=>c.num!==a.num&&(!mid||mid.family!=="Base"||c.num!==mid.num)));
 if(!mid)mid=pick(regular.filter(c=>c.num!==a.num&&c.num!==b.num));
 return [a,mid,b];
}
