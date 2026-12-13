// Review-only collation model. No production inventory or persistence.
// Refractor substitutes one regular BASE slot (VCS estimate, not verified original sequence).
// All 220 Refractors eligible; SP scarcity tagged, no invented weights.
export function openReviewPack(cards, format, rng=Math.random){
 const cfg={hobby:{size:7,regular:6,division:1,ma:0,odds:9},jumbo:{size:14,regular:11,division:2,ma:1,odds:4}}[format];
 if(!cfg)throw Error("Unknown format");
 const draw=(family,slot,count)=>{const pool=cards.filter(x=>x.family===family&&(!slot||x.slot===slot));if(pool.length<count)throw Error("Insufficient pool");let picks=[];while(count--)picks.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);return picks};
 const hit=rng()<1/cfg.odds;
 const pack=[...draw("Base","regular",cfg.regular-(hit?1:0)),...draw("Base","division",cfg.division),...draw("Main Attraction",null,cfg.ma),...draw("Refractors",null,hit?1:0)];
 if(pack.length!==cfg.size||new Set(pack.map(c=>c.family+"|"+c.number)).size!==cfg.size)throw Error("Invalid pack");
 return pack;
}
