// Standalone staged model only. Not connected to production.
export function openSeries2(config,cards,rng=Math.random,{reviewSimulation=false}={}){
 if(!reviewSimulation || config.available || config.series!==2) throw Error("Expansion disabled outside review simulation");
 const take=(family,n)=>{const pool=cards.filter(c=>c.series===2&&c.family===family).slice();if(pool.length<n)throw Error("Missing pool");const result=[];while(n--){result.push(pool.splice(Math.floor(rng()*pool.length),1)[0])}return result};
 const pulled=take(config.foilFamily,1);
 for(const [family,odds] of Object.entries(config.chaseOdds))if(rng()<1/odds)pulled.push(...take(family,1));
 pulled.push(...take("Base",config.cardsPerPack-pulled.length));return pulled;
}
