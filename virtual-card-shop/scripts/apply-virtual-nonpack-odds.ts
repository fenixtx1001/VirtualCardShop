import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";

type Row = { productId: string; productSetId: string; oddsPerPack: number | null; classification: string; evidence: string };
type Audit = { schemaVersion: number; rows: Row[] };

async function main() {
  const apply = process.argv.includes("--apply");
  const pathname = path.resolve(process.cwd(),"data/set-factory/odds-research/virtual-nonpack-odds-2026-12-01.json");
  const audit = JSON.parse(readFileSync(pathname,"utf8")) as Audit;
  if (audit.schemaVersion !== 1 || audit.rows.length !== 67) throw new Error("Unexpected odds manifest.");
  if (new Set(audit.rows.map(row=>row.productSetId)).size !== 67) throw new Error("Duplicate ProductSet ID.");
  const candidates = audit.rows.filter((row):row is Row & {oddsPerPack:number} =>
    row.classification === "VCS_ONLY" && row.oddsPerPack != null &&
    Number.isSafeInteger(row.oddsPerPack) && row.oddsPerPack >= 2
  );
  if (candidates.length !== 64 ||
      candidates.length + audit.rows.filter(row=>row.classification==="EXCLUDED" && row.oddsPerPack===null).length !==67) {
    throw new Error("Inconsistent exclusions or invalid rates.");
  }
  const current = await prisma.productSet.findMany({
    where:{id:{in:audit.rows.map(row=>row.productSetId)}},
    select:{id:true,productId:true,isInsert:true,oddsPerPack:true,product:{select:{released:true}}},
  });
  const byId=new Map(current.map(row=>[row.id,row]));
  const eligible=candidates.filter(row=>{
    const actual=byId.get(row.productSetId);
    return actual && actual.productId === row.productId &&
      actual.isInsert && !actual.product.released &&
      (actual.oddsPerPack===null || actual.oddsPerPack<=0);
  });
  console.log("[odds-virtual]",{
    mode:apply?"APPLY":"DRY_RUN",audited:audit.rows.length,
    proposed:candidates.length,excluded:audit.rows.length-candidates.length,
    eligible:eligible.length,skipped:candidates.length-eligible.length,
  });
  if(!apply){console.log("Dry run completed; pass --apply after verification.");return;}
  // Idempotent, guarded by Product.released and existing non-null odds on
  // every row. All writes are in one transaction; a conflict rolls back.
  const writes=eligible.map(row=>prisma.productSet.updateMany({
    where:{
      id:row.productSetId,productId:row.productId,isInsert:true,
      product:{released:false},
      OR:[{oddsPerPack:null},{oddsPerPack:{lte:0}}],
    },
    data:{oddsPerPack:row.oddsPerPack},
  }));
  let total=0;
  for(const result of await prisma.$transaction(writes)) total+=result.count;
  console.log("[odds-virtual] updated",total);
}
main().catch(err=>{console.error("[odds-virtual]",err);process.exitCode=1;})
  .finally(async()=>{await prisma.$disconnect();});
