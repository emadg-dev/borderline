import rawPack from '../../../public/assets/aistudio/quartets_data.json';
import rawPatch from '../../../quartets_data.patch.json';
import {COUNTRIES, GROUPS, getCountryDisplayName} from '../../data';
import type {MistakesLimit} from '../../types/game';
import {recordMistake} from '../lives';
import {createSeededRng, type SeededRng} from '../rng';
import type {BasePuzzle, CheckResult, ModeConfig, ModeDefinition} from '../types';

type Tier=1|2|3|4;
type Bucket={id:string;label:string;tier:Tier;family:string;members:string[];avoid:string[];hubId?:string};
type Pack={tiers:Record<string,{label:string;fameAvgMin:number;fameMin:number}>;fame:Record<string,number>;derived:Array<Record<string,any>>;hubAvoid:Record<string,string[]>;generator:{groupsPerPuzzle:number;tiersPerPuzzle:number[];oneBucketPerTier:boolean;distinctFamiliesPerPuzzle:boolean;bucketsOverlapRejectJaccard:number;redHerringsTarget:{min:number;max:number};maxAttempts:number;uniquePartitionRequired:boolean;minPoolCountries:number;minViableBucketsPerTier:number};buckets:Bucket[]};
type PackPatch={fame?:Record<string,number>;bucketAdditions?:Record<string,string[]>;avoidAdditions?:Record<string,string[]>};
const PLAYABLE=new Set(COUNTRIES.map(c=>c.id));
function mergeQuartetsPack(base:Pack,patch:PackPatch):Pack{
 const bucketIds=new Set(base.buckets.map(bucket=>bucket.id));
 for(const id of [...Object.keys(patch.bucketAdditions??{}),...Object.keys(patch.avoidAdditions??{})]){
  if(!bucketIds.has(id))throw new Error(`Quartets patch references unknown bucket: ${id}`);
 }
 const mergeIds=(existing:string[],added:string[]|undefined,bucketId:string,kind:string)=>{
  const result=[...new Set([...existing,...(added??[])])];
  for(const id of result)if(!PLAYABLE.has(id))throw new Error(`Quartets ${kind} in ${bucketId} references unknown country: ${id}`);
  return result;
 };
 return {
  ...base,
  fame:{...base.fame,...(patch.fame??{})},
  buckets:base.buckets.map(bucket=>({...bucket,
   members:mergeIds(bucket.members,patch.bucketAdditions?.[bucket.id],bucket.id,'members'),
   avoid:mergeIds(bucket.avoid,patch.avoidAdditions?.[bucket.id],bucket.id,'avoid'),
  })),
 };
}
export const QUARTETS_PACK=mergeQuartetsPack(rawPack as Pack,rawPatch as PackPatch);
const PACK=QUARTETS_PACK;
const tierLabels:Record<Tier,string>={1:PACK.tiers['1'].label,2:PACK.tiers['2'].label,3:PACK.tiers['3'].label,4:PACK.tiers['4'].label};
export interface QuartetGroup{id:string;label:string;tier:Tier;family:string;countryIds:string[];hubId?:string}
export interface QuartetsPuzzle extends BasePuzzle{modeId:'quartets';groups:QuartetGroup[];tiles:string[];solvedGroupIds:string[];selectedIds:string[];submittedGuesses:string[][];mistakesAllowed:MistakesLimit;status:'playing'|'won'|'lost';score:number;mistakesUsed:number;attempts:number;shuffleCount:number;feedback?:'one-away'|'incorrect'|'correct'}
export type QuartetsAction={type:'toggle';countryId:string}|{type:'submit'}|{type:'deselect'}|{type:'shuffle'};
type GroupCandidate={bucket:Bucket;ids:string[];family:string;tier:Tier};
const clean=(ids:string[])=>[...new Set(ids)].filter(id=>id!=='PNG'&&PLAYABLE.has(id));
const key=(ids:string[])=>[...ids].sort().join('|');
function combos(a:string[],k=4):string[][]{const out:string[][]=[];const walk=(i:number,s:string[])=>{if(s.length===k){out.push(s);return;}for(let n=i;n<=a.length-(k-s.length);n++)walk(n+1,[...s,a[n]]);};walk(0,[]);return out;}
function fameOk(ids:string[],tier:Tier){const f=ids.map(id=>PACK.fame[id]??0),t=PACK.tiers[String(tier)];return f.every(n=>n>=t.fameMin)&&f.reduce((a,b)=>a+b,0)/4>=t.fameAvgMin;}
function bucketCanMakeGroup(b:Bucket){const f=b.members.map(id=>PACK.fame[id]??0).sort((a,b)=>b-a).slice(0,4),t=PACK.tiers[String(b.tier)];return f.length===4&&f[3]>=t.fameMin&&f.reduce((a,b)=>a+b,0)/4>=t.fameAvgMin;}
function jaccard(a:string[],b:string[]){const x=new Set(a),y=new Set(b);let n=0;x.forEach(v=>{if(y.has(v))n++;});return n/(x.size+y.size-n);}
function derivedBuckets():Bucket[]{
 const out:Bucket[]=[],countries=COUNTRIES;
 const add=(id:string,label:string,tier:Tier,family:string,members:string[],avoid:string[]=[],hubId?:string)=>{const m=clean(members);if(m.length>=4)out.push({id,label,tier,family,members:m,avoid:clean(avoid),hubId});};
 for(const d of PACK.derived){
  const id=String(d.id),family=String(d.family??id),skip=new Set<string>(d.skip??[]),exclude=new Set<string>(d.excludeCountries??[]);
  const emit=(k:string,label:string,members:string[],t:Tier)=>{if(skip.has(k))return;const m=clean(members).filter(x=>!exclude.has(x));if(m.length>=Number(d.minMembers??4)&&m.length<=Number(d.maxMembers??Infinity))add('derived:'+id+':'+k,label,t,family,m);};
  const tier=(k:string,def:Tier):Tier=>typeof d.tier==='number'?d.tier as Tier:(d.tier?.[k]??d.tier?.default??def) as Tier;
  if(id==='continent'){for(const c of ['Africa','Asia','Europe','North America','South America','Oceania'])emit(c,String(d.label).replace('{continent}',c==='Oceania'?'Australia':c),countries.filter(x=>x.cont===c).map(x=>x.id),1);}
  else if(id==='name_initial'||id==='capital_initial'){const m=new Map<string,string[]>();for(const c of countries){const l=(id==='name_initial'?getCountryDisplayName(c):c.cap).trim()[0]?.toUpperCase();if(l)m.set(l,[...(m.get(l)??[]),c.id]);}for(const [l,ids] of m){const tier:Tier=id==='name_initial'?1:(d.tierIfFewerThanMembers&&ids.length<d.tierIfFewerThanMembers.members?d.tierIfFewerThanMembers.tier:3);emit(l,String(d.label).replace('{letter}',l),ids,tier);}}
  else if(['language','currency_exact','currency_family','organization'].includes(id)){const entries=(GROUPS as any)[id]??{};for(const [k,v] of Object.entries(entries) as Array<[string,{label:string;members:string[]}]>)emit(k,String(d.label).replace('{label}',v.label),v.members,tier(k,3));}
  else if(id==='flag_color_set'){const names:Record<string,string>={R:'red',W:'white',G:'green',B:'blue',Y:'yellow',K:'black',O:'orange'};const m=new Map<string,string[]>();for(const c of countries){const cs=[...new Set(c.flag.split(''))].sort();if(cs.length){const k=cs.map(code=>names[code]??code).join(', ');m.set(k,[...(m.get(k)??[]),c.id]);}}for(const [k,ids] of m)emit(k,String(d.label).replace('{colors}',k),ids,3);}
  else if(id==='population_band'){const bounds=[1,5,10,25,60,150],m=new Map<string,string[]>();for(const c of countries){const i=bounds.findIndex(b=>c.pop<b),k=String(i);m.set(k,[...(m.get(k)??[]),c.id]);}for(const [k,ids] of m){const i=Number(k),label=i===-1?'150 million or more':i===0?'Under 1 million':`${bounds[i-1]}–${bounds[i]} million`;emit(k,String(d.label).replace('{band}',label),ids,4);}}
  else if(id==='land_neighbors_of_hub'){for(const h of countries){const ids=clean(h.b);if(ids.length<4)continue;const f=PACK.fame[h.id]??0,t:Tier=f>=4&&ids.length>=5?2:f>=3?3:4;add('derived:hub:'+h.id,String(d.label).replace('{hub}',getCountryDisplayName(h)),t,family,ids,PACK.hubAvoid[h.id]??[],h.id);}}
  else if(id==='border_count'){for(const n of d.counts??[2,3,4])emit(String(n),String(d.label).replace('{n}',String(n)),countries.filter(c=>c.b.length===n).map(c=>c.id),4);}
 }
 return out;
}
export function getQuartetsBuckets():Bucket[]{return [...PACK.buckets.flatMap(b=>{const members=clean(b.members);return members.length<4?[]:[{...b,members,avoid:clean(b.avoid)}];}),...derivedBuckets()];}
function candidatesForPool(buckets:Bucket[],pool:Set<string>):GroupCandidate[]{
 const out:GroupCandidate[]=[];
 for(const bucket of buckets){const ids=clean([...bucket.members,...bucket.avoid]).filter(id=>pool.has(id));if(ids.length<4)continue;for(const group of combos(ids))if(fameOk(group,bucket.tier))out.push({bucket,ids:group,family:bucket.family,tier:bucket.tier});}
 return out;
}
function avoidViolation(pool:Set<string>,b:Bucket){return b.avoid.some(id=>pool.has(id)&&b.members.filter(m=>m!==id&&pool.has(m)).length>=3);}
export function hasUniqueQuartetsSolution(groups:QuartetGroup[],candidates:GroupCandidate[]):boolean{
 const pool=new Set(groups.flatMap(g=>g.countryIds)),by=new Map<string,GroupCandidate[]>();
 for(const c of candidates)for(const id of c.ids){const a=by.get(id);if(a)a.push(c);else by.set(id,[c]);}
 let count=0;
 const walk=(remaining:Set<string>,tiers:Set<number>,families:Set<string>)=>{
  if(count>1)return;if(!remaining.size){if(tiers.size===4)count++;return;}if(tiers.size===4)return;
  const first=[...remaining].sort((a,b)=>(by.get(a)?.length??0)-(by.get(b)?.length??0))[0];
  for(const c of by.get(first)??[]){if(tiers.has(c.tier)||families.has(c.family)||!c.ids.every(id=>remaining.has(id)))continue;const next=new Set(remaining);c.ids.forEach(id=>next.delete(id));walk(next,new Set([...tiers,c.tier]),new Set([...families,c.family]));if(count>1)return;}
 };
 walk(pool,new Set(),new Set());return count===1;
}
function sampleGroup(bucket:Bucket,rng:SeededRng,used:Set<string>):string[]|null{
 const members=bucket.members.filter(id=>!bucket.avoid.includes(id)&&!used.has(id));
 if(members.length<4)return null;
 for(let i=0;i<60;i++){const ids=rng.shuffle(members).slice(0,4);if(fameOk(ids,bucket.tier))return ids;}
 return null;
}
export function createQuartetsPuzzle(seed:string,mistakesAllowed:MistakesLimit):QuartetsPuzzle{
 const buckets=getQuartetsBuckets().filter(bucketCanMakeGroup);
 for(let retry=0;retry<5;retry++){
  const attemptSeed=retry===0?seed:`${seed}:retry:${retry}`,rng=createSeededRng(attemptSeed);
  const byTier=new Map<Tier,Bucket[]>();for(const t of [1,2,3,4] as Tier[])byTier.set(t,buckets.filter(b=>b.tier===t));
  for(let n=0;n<PACK.generator.maxAttempts;n++){
   const chosen:{bucket:Bucket;ids:string[]}[]=[],pool=new Set<string>();
   for(const t of [1,2,3,4] as Tier[]){
    const options=rng.shuffle(byTier.get(t)??[]).filter(b=>chosen.every(o=>o.bucket.family!==b.family&&jaccard(o.bucket.members,b.members)<PACK.generator.bucketsOverlapRejectJaccard));
    let found:{bucket:Bucket;ids:string[]}|null=null;
    for(const b of options){const ids=sampleGroup(b,rng,pool);if(ids){found={bucket:b,ids};break;}}
    if(!found)break;chosen.push(found);found.ids.forEach(id=>pool.add(id));
   }
   if(chosen.length!==4||pool.size!==16)continue;
   const reds=chosen.reduce((n,c)=>n+c.bucket.members.filter(id=>pool.has(id)&&!c.ids.includes(id)).length,0);
   if(reds<PACK.generator.redHerringsTarget.min||reds>PACK.generator.redHerringsTarget.max||buckets.some(bucket=>avoidViolation(pool,bucket)))continue;
   const groups=chosen.map(c=>({id:c.bucket.id,label:c.bucket.label,tier:c.bucket.tier,family:c.bucket.family,countryIds:[...c.ids],hubId:c.bucket.hubId}));
   const candidates=candidatesForPool(buckets,pool);
   if(!hasUniqueQuartetsSolution(groups,candidates))continue;
   return {modeId:'quartets',seed:attemptSeed,ruleId:'land_border',ruleSettings:{minSharedColors:2,useCurrencyFamilies:true,activeOrganizations:[]},selectedContinents:['Africa','Asia','Europe','North America','South America','Oceania'],poolCountryIds:[...pool].sort(),status:'playing',score:0,mistakesUsed:0,mistakesAllowed,hintsUsed:0,groups,tiles:rng.shuffle([...pool]),solvedGroupIds:[],selectedIds:[],submittedGuesses:[],attempts:0,shuffleCount:0};
  }
 }
 throw new Error('Unable to generate a verified Quartets puzzle for this seed. Please try again.');
}
export function checkQuartetsGuess(p:QuartetsPuzzle,ids:string[]):CheckResult<QuartetsPuzzle>{
 if(p.status!=='playing'||ids.length!==4||new Set(ids).size!==4||ids.some(id=>!p.tiles.includes(id)))return {puzzle:p,valid:false,mistakeMade:false,status:p.status,scoreDelta:0};
 const k=key(ids);if(p.submittedGuesses.some(g=>key(g)===k))return {puzzle:p,valid:false,mistakeMade:false,status:p.status,scoreDelta:0,feedback:'Already tried'};
 const g=p.groups.find(x=>key(x.countryIds)===k);
 if(g&&!p.solvedGroupIds.includes(g.id)){const solved=[...p.solvedGroupIds,g.id],won=solved.length===4,delta=25*g.tier+(won?Math.max(0,50-p.mistakesUsed*10):0),next={...p,solvedGroupIds:solved,selectedIds:[],submittedGuesses:[...p.submittedGuesses,[...ids]],attempts:p.attempts+1,score:p.score+delta,status:(won?'won':'playing') as QuartetsPuzzle['status'],feedback:'correct' as const};return {puzzle:next,valid:true,mistakeMade:false,status:next.status,scoreDelta:delta,feedback:`Correct: ${g.label}`,summary:won?{modeId:'quartets',result:'won',score:next.score,mistakesUsed:next.mistakesUsed,mistakesAllowed:next.mistakesAllowed,didYouKnow:'You found all four country connections.'}:undefined};}
 const oneAway=p.groups.some(g=>!p.solvedGroupIds.includes(g.id)&&g.countryIds.filter(id=>ids.includes(id)).length===3),life=recordMistake(p.mistakesUsed,p.mistakesAllowed),next={...p,mistakesUsed:life.mistakesUsed,selectedIds:[],submittedGuesses:[...p.submittedGuesses,[...ids]],attempts:p.attempts+1,status:(life.outOfLives?'lost':'playing') as QuartetsPuzzle['status'],feedback:oneAway?'one-away' as const:'incorrect' as const};return {puzzle:next,valid:false,mistakeMade:true,status:next.status,scoreDelta:0,feedback:oneAway?'One away':'Not quite',summary:life.outOfLives?{modeId:'quartets',result:'lost',score:next.score,mistakesUsed:next.mistakesUsed,mistakesAllowed:next.mistakesAllowed,didYouKnow:'The remaining connections are revealed.'}:undefined};
}
export const QUARTETS_MODE:ModeDefinition<QuartetsPuzzle,QuartetsAction>={id:'quartets',title:'Quartets',description:'Find four groups of four countries connected by a hidden theme.',glyph:'quartets',capabilities:{ruleSelection:'none',lives:true,undo:'none',usesMergeSettings:false,hintStyle:'none',daily:true},create(config:ModeConfig,rng:SeededRng){return createQuartetsPuzzle(config.seed??rng.seed,config.mistakesAllowed);},validate(p){return p.groups.length===4&&p.groups.every(g=>g.countryIds.length===4)&&new Set(p.groups.map(g=>g.tier)).size===4&&new Set(p.groups.map(g=>g.family)).size===4&&p.tiles.length===16&&hasUniqueQuartetsSolution(p.groups,candidatesForPool(getQuartetsBuckets(),new Set(p.tiles)));},validatePool(){const viable=getQuartetsBuckets().filter(bucketCanMakeGroup);const counts=new Map<Tier,number>();for(const b of viable)counts.set(b.tier,(counts.get(b.tier)??0)+1);if(PLAYABLE.size<PACK.generator.minPoolCountries)return {ok:false,reason:'Not enough playable countries are available for Quartets.'};if(([1,2,3,4] as Tier[]).some(t=>(counts.get(t)??0)<PACK.generator.minViableBucketsPerTier))return {ok:false,reason:'Not enough valid country groups are available to build a Quartets puzzle.'};return {ok:true};},check(p,a){if(a.type==='submit')return checkQuartetsGuess(p,p.selectedIds);if(p.status!=='playing')return {puzzle:p,valid:false,mistakeMade:false,status:p.status,scoreDelta:0};if(a.type==='deselect')return {puzzle:{...p,selectedIds:[],feedback:undefined},valid:true,mistakeMade:false,status:'playing',scoreDelta:0};if(a.type==='shuffle')return {puzzle:{...p,tiles:createSeededRng(p.seed+':shuffle:'+p.shuffleCount).shuffle(p.tiles),shuffleCount:p.shuffleCount+1,feedback:undefined},valid:true,mistakeMade:false,status:'playing',scoreDelta:0};const selected=p.selectedIds.includes(a.countryId)?p.selectedIds.filter(id=>id!==a.countryId):p.selectedIds.length<4?[...p.selectedIds,a.countryId]:p.selectedIds;return {puzzle:{...p,selectedIds:selected,feedback:undefined},valid:true,mistakeMade:false,status:'playing',scoreDelta:0};}};
export function createQuartetsDailySeed(date:Date=new Date()){return `daily-${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}-quartets`;}
export function createQuartetsDailyShare(p:QuartetsPuzzle){const squares=['🟨','🟩','🟦','🟪'];return `Borderline Quartets · ${p.status==='won'?'Solved':'Failed'}\n${p.submittedGuesses.map(guess=>{const group=p.groups.find(g=>key(g.countryIds)===key(guess));const tier=group?.tier??p.groups.find(g=>g.countryIds.filter(id=>guess.includes(id)).length===3)?.tier??0;return squares[tier-1]??'⬛';}).join('')}`;}
export const QUARTETS_TIER_LABELS=tierLabels;
