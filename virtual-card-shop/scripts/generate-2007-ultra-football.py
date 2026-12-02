#!/usr/bin/env python3
"""Build 2007 Ultra Football draft from saved MyCardBatch tables and TCDB Silver checklist."""
import csv,gzip,io,json,re,sys
from collections import Counter
from pathlib import Path
PID="2007_Ultra_Football"
STEM="2007-ultra-football"
OUT=Path(__file__).resolve().parents[1]/"data/set-factory"
MCB="https://mycardbatch.com/checklists/fleer-ultra-2007-football"
TCDB="https://www.tcdb.com/Inserts.cfm/sid/4782/2007-Ultra-Retail"
BOX="https://www.waxstat.com/boxes/2007-fleer-ultra-se-football-hobby-box"
SILVER="https://www.tcdb.com/Checklist.cfm/sid/44110/2007-Ultra---Dual-Materials-Silver"
# TCDB Silver checklist, independent of combined MCB Dual Materials table.
SILVER_CODES="AB AL AS BF BL BS CP1 CP2 CS DB DM EJ ES GO GR HW JH JJ JL JN JP JS JT LJ MB MF MS MV OW PA PE PM RG RJ RL RM RS RW SA SS SY TG WM WP BF2 CEB CHB CJ1 CJ2 DEM DM1 DM2 LM LM2 LT1 LT2 MH1 MH2 MHK MJ1 MJ2 ML1 ML2 PM1 PM2 RB1 RB2 RO1 RO2 ROB TAB TB1 TB2 TEB VY1 VY2".split()
EXCEPTIONS=dict(AB=190,GO=40,HW=60,JN=50,MB=90,MS=75,OW=30,RJ=60,RL=75,RM=99,SA=40,SS=85,SY=149,WP=20,DM1=60,MH2=15,TAB=55)
# Verified Gold examples only; no unverified mirror.
GOLD_ROWS=[["UDM-CE","Cedric Benson","Chicago Bears"],["UDM-BL","Byron Leftwich","Jacksonville Jaguars"],["UDM-MF","Marshall Faulk","St. Louis Rams"]]
# Table indexes, names, VCS odds estimates. Gold is published 1:1; all other denominators
# are explicit provisional VCS estimates, NOT published hobby odds. Group weighting
# roughly reflects one auto and four memorabilia per five-pack box; retail included at low rates.
GROUPS=[
(0,"Base Set","BASE",None),(0,"Gold","PARALLEL",1),(28,"Retail","PARALLEL",12),(29,"Rookie Variations (Target Exclusive)","PARALLEL",50),
(1,"Autographics","INSERT",40),(2,"Autographics Retail","INSERT",100),(3,"Comparisons","INSERT",12),(4,"Dual Materials Gold Patch","INSERT",90),
(-1,"Dual Materials Silver","INSERT",8),(-2,"Dual Materials Gold","INSERT",30),
(6,"Feel the Game","INSERT",8),(7,"Feel the Game Jerseys","INSERT",8),(8,"Field Generals","INSERT",12),(9,"Field Generals Jerseys","INSERT",14),
(10,"Fresh Faces","INSERT",8),(11,"Gridiron Legends","INSERT",20),(12,"Gridiron Legends Autographs","INSERT",100),(13,"Gridiron Legends Autographs Retail","INSERT",180),(14,"Gridiron Legends Jerseys","INSERT",24),
(15,"Paydirt","INSERT",12),(16,"Paydirt Jerseys","INSERT",14),(17,"Rookie Autographs","INSERT",10),(18,"Rookie Autographs Retail","INSERT",75),(19,"Rookie Autographs Variations (Target Exclusive)","INSERT",100),
(20,"Signature Class Autographs","INSERT",35),(21,"Signature Class Autographs Dual","INSERT",70),(22,"Signature Class Autographs Dual Retail","INSERT",150),(23,"Signature Class Autographs Retail","INSERT",100),(24,"Signature Class Autographs Triple","INSERT",150),(25,"Signature Class Autographs Triple Retail","INSERT",250),(26,"Ultra Stars","INSERT",8),(27,"Ultra Stars Jerseys","INSERT",8)]
FIELDS=("setKey","cardNumber","player","team","subset","variant")
def key(n):return re.sub(r"[^a-z0-9]+","-",n.lower()).strip("-")
def build(t):
 assert [len(g["rows"]) for g in t]==[300,20,17,42,73,85,30,30,15,15,42,10,10,9,8,15,15,79,71,69,29,19,14,25,11,6,30,30,300,100]
 lookup={r[0]:r for r in t[5]["rows"]}
 # Explicit source-based repairs for differing card number suffixes or missing combined-table entries.
 fixes={"BF":("Brett Favre","Green Bay Packers"),"PM":("Priest Holmes","Kansas City Chiefs"),"GO":("Tony Gonzalez","Kansas City Chiefs"),"GR":("Ahman Green","Houston Texans"),"OW":("Terrell Owens","Dallas Cowboys"),"PA":("Carson Palmer","Cincinnati Bengals"),"PE":("Chad Pennington","New York Jets"),"CP1":("Carson Palmer","Cincinnati Bengals"),"CP2":("Clinton Portis","Washington Redskins"),"CEB":("Cedric Benson","Chicago Bears"),"CHB":("Champ Bailey","Denver Broncos"),"DEM":("Deuce McAllister","New Orleans Saints"),"LM":("Laurence Maroney","New England Patriots"),"MHK":("Matt Hasselbeck","Seattle Seahawks"),"ROB":("Ronnie Brown","Miami Dolphins"),"TAB":("Tatum Bell","Detroit Lions"),"TEB":("Tedy Bruschi","New England Patriots"),"DM":("Dan Marino","Miami Dolphins"),"DM1":("Donovan McNabb","Philadelphia Eagles"),"DM2":("Donovan McNabb","Philadelphia Eagles"),"MJ1":("Maurice Jones-Drew","Jacksonville Jaguars"),"MJ2":("Maurice Jones-Drew","Jacksonville Jaguars")}
 # Entire TCDB Silver subject list as an independent identity cross-check.
 subjects="Anquan Boldin|Marcus Allen|Alex Smith|Brett Favre|Byron Leftwich|Barry Sanders|Carson Palmer|Clinton Portis|Chris Simms|Drew Brees|Dan Marino|Edgerrin James|Emmitt Smith|Tony Gonzalez|Ahman Green|Hines Ward|Joe Horn|Julius Jones|Jamal Lewis|Joe Namath|Jake Plummer|Jeremy Shockey|Joe Theismann|LaMont Jordan|Marc Bulger|Marshall Faulk|Mike Singletary|Michael Vick|Terrell Owens|Carson Palmer|Chad Pennington|Priest Holmes|Rex Grossman|Rudi Johnson|Ray Lewis|Randy Moss|Rod Smith|Reggie Wayne|Shaun Alexander|Steve Smith|Steve Young|Trent Green|Willis McGahee|Willie Parker|Brett Favre|Cedric Benson|Champ Bailey|Chad Johnson|Chad Johnson|Deuce McAllister|Donovan McNabb|Donovan McNabb|Laurence Maroney|Laurence Maroney|LaDainian Tomlinson|LaDainian Tomlinson|Marvin Harrison|Marvin Harrison|Matt Hasselbeck|Maurice Jones-Drew|Maurice Jones-Drew|Matt Leinart|Matt Leinart|Peyton Manning|Peyton Manning|Reggie Bush|Reggie Bush|Ben Roethlisberger|Ben Roethlisberger|Ronnie Brown|Tatum Bell|Tom Brady|Tom Brady|Tedy Bruschi|Vince Young|Vince Young".split("|")
 assert len(SILVER_CODES)==len(subjects)==76
 teams={r[1]:r[2] for r in t[5]["rows"]}
 silver=[]
 for c,p in zip(SILVER_CODES,subjects):
  if c in fixes:
   assert fixes[c][0]==p
   team=fixes[c][1]
  else:
   team=teams.get(p)
   if not team:raise ValueError((c,p))
  silver.append(["UDM-"+c,p,team])
 rows=[];sets=[]
 for i,name,kind,odds in GROUPS:
  k=key(name);table=silver if i==-1 else GOLD_ROWS if i==-2 else t[i]["rows"]
  for n,p,team in table:
   v="";sub=""
   p=p.removesuffix(" RC").removesuffix(" L13")
   if i in (0,28,29) and int(n)>=201:sub="Lucky 13 RC" if int(n)<=213 else "RC"
   if "Autograph" in name:sub="AU"
   if "Jerseys" in name or "Materials" in name:sub="MEM"
   if i==17:v="/199" if int(n)>=214 else "SN50/100/150; exact run pending"
   if i==21:v="/75 (advertised)"
   if i==24:v="/25 (advertised)"
   if i==-1:v="/"+str(EXCEPTIONS.get(n[4:],199))
   if i==4:v="Serial numbered; individual runs pending"
   if "Retail" in name:v=(v+"; " if v else "")+"Retail"
   if "Target" in name:v=(v+"; " if v else "")+"Target exclusive"
   rows.append(dict(zip(FIELDS,(k,n,p,team,sub,v))))
  notes="Source checklist; individual scans pending."
  if name=="Gold":notes="300-card base mirror; TCDB published one per pack (overall, not specific rookie tiers)."
  elif odds:notes+=" VCS estimated odds, not manufacturer-published."
  if i==4:notes+=" 73 of 74 TCDB cards; missing identity pending."
  if i==-2:notes+=" PARTIAL: 3 individually corroborated of 71; remaining 68 pending."
  if i==-1:notes+=" All 76 TCDB numbers and individual serial runs verified; team names derived from source list and corrected where available."
  if "Retail" in name or "Target" in name:notes+=" VCS-only introduction odds for non-hobby variants."
  sets.append(dict(key=k,id=PID+"_"+k.replace("-","_"),name=name,kind=kind,expectedCards=len(table),oddsPerPack=odds,sourceUrl=SILVER if i==-1 else "https://www.beckett.com/football/2007/ultra-dual-materials-gold/" if i==-2 else MCB,notes=notes))
 return rows,sets
def validate(rows,sets):
 assert len(rows)==len({(r["setKey"],r["cardNumber"]) for r in rows})
 assert Counter(r["setKey"] for r in rows)=={s["key"]:s["expectedCards"] for s in sets}
 assert all(r["player"] and r["team"] and r["cardNumber"] for r in rows)
 base={r["cardNumber"]:r for r in rows if r["setKey"]=="base-set"}
 assert set(base)=={str(i) for i in range(1,301)}
 assert base["205"]["player"]=="Adrian Peterson"
 assert len([r for r in rows if r["setKey"]=="rookie-autographs"])==79
 assert len(sets)==32
def main():
 if "--check" in sys.argv:
  m=json.loads((OUT/(STEM+".bundle.json")).read_text())
  with gzip.open(OUT/(STEM+".cards.csv.gz"),"rt") as f: rows=list(csv.DictReader(f))
  validate(rows,m["productSets"])
 else:
  rows,sets=build(json.loads(Path(sys.argv[1]).read_text()))
  validate(rows,sets)
  m=dict(schemaVersion=2,status="DRAFT",sources=dict(MyCardBatch=MCB,TCDB=TCDB,OriginalHobbyBox=BOX,SilverChecklist=SILVER,GoldChecklist="https://www.beckett.com/football/2007/ultra-dual-materials-gold/",GoldSample="https://www.tcdb.com/ViewCard.cfm/sid/44108/cid/4207066/2007-Ultra-Dual-Materials-Gold-UDM-CE-Cedric-Benson"),decisions=dict(checklists="All cataloged group names represented. Gold 3/71 and Gold Patch 73/74 incomplete; no invented identities. Gold base reconstructed from base. Other group counts derive from MCB; source discrepancies and exact foil/scan verification pending.",odds="Gold published 1:1. All other odds are provisional VCS estimates based on advertised aggregate hits and relative rarity; retail/Target odds invented for VCS access only, not historical claims. Pack engine collation requires review.",distribution="Hobby 15 cards x 5 packs; retail and Target variants separately labeled."),product=dict(id=PID,year=2007,brand="Ultra",sport="Football",cardsPerPack=15,packsPerBox=5,packPriceCents=0,autoPackPricing=True,packImageUrl=None,boxImageUrl=None,released=False),review=dict(checklists="DRAFT_GOLD_AND_PATCH_INCOMPLETE",images="PENDING",pricing="PENDING",packCollation="ESTIMATED_ODDS_REVIEW_PENDING",released=False),cardsFile=STEM+".cards.csv.gz",productSets=sets)
  OUT.mkdir(parents=True,exist_ok=True)
  b=io.StringIO(newline="");w=csv.DictWriter(b,FIELDS,lineterminator="\n");w.writeheader();w.writerows(rows)
  (OUT/(STEM+".cards.csv.gz")).write_bytes(gzip.compress(b.getvalue().encode(),mtime=0))
  (OUT/(STEM+".bundle.json")).write_text(json.dumps(m,ensure_ascii=False,separators=(",",":"))+"\n")
 print("PASS",len(rows),"cards",len(m["productSets"]),"groups")
if __name__=="__main__":main()
