import {describe,expect,it} from 'vitest';
import {getCountryDisplayName,COUNTRIES_BY_ID} from '../../data';
import {getUtcDailySeed} from '../rng';
import {checkQuartetsGuess,createQuartetsDailySeed,createQuartetsDailyShare,createQuartetsPuzzle,getQuartetsBuckets,QUARTETS_MODE,type QuartetsPuzzle} from '../quartets';
import pack from '../../../public/assets/aistudio/quartets_data.json';

const key=(ids:string[])=>[...ids].sort().join('|');
function wrongGuess(p:QuartetsPuzzle){for(let i=0;i<p.tiles.length;i++)for(let j=i+1;j<p.tiles.length;j++)for(let k=j+1;k<p.tiles.length;k++)for(let l=k+1;l<p.tiles.length;l++){const ids=[p.tiles[i],p.tiles[j],p.tiles[k],p.tiles[l]];if(!p.groups.some(g=>key(g.countryIds)===key(ids)))return ids;}throw new Error('No wrong guess available');}
describe('Quartets mode',()=>{
 it('generates verified puzzles over 500 deterministic seeds',()=>{
  const buckets=getQuartetsBuckets();
  for(let i=0;i<500;i++){
   const p=createQuartetsPuzzle('quartets-test-'+i,3);
   expect(p.tiles).toHaveLength(16);
   expect(new Set(p.tiles).size).toBe(16);
   expect(p.groups).toHaveLength(4);
   expect(p.groups.map(g=>g.tier).sort()).toEqual([1,2,3,4]);
   expect(new Set(p.groups.map(g=>g.family)).size).toBe(4);
   for(let a=0;a<p.groups.length;a++)for(let b=a+1;b<p.groups.length;b++){
    const left=buckets.find(bucket=>bucket.id===p.groups[a].id)!;
    const right=buckets.find(bucket=>bucket.id===p.groups[b].id)!;
    const overlap=left.members.filter(id=>right.members.includes(id)).length;
    const union=new Set([...left.members,...right.members]).size;
    expect(overlap/union).toBeLessThan(0.6);
   }
   const pool=new Set(p.tiles);
   let reds=0;
   for(const bucket of buckets){
    for(const avoid of bucket.avoid){
     if(pool.has(avoid))expect(bucket.members.filter(id=>id!==avoid&&pool.has(id)).length).toBeLessThan(3);
    }
   }
   for(const g of p.groups){
    const bucket=buckets.find(b=>b.id===g.id)!;
    expect(g.countryIds).toHaveLength(4);
    expect(g.countryIds.every(id=>bucket.members.includes(id))).toBe(true);
    expect(g.countryIds.some(id=>bucket.avoid.includes(id))).toBe(false);
    const values=g.countryIds.map(id=>(pack.fame as Record<string,number>)[id]??0);
    const tier=(pack.tiers as Record<string,{fameMin:number;fameAvgMin:number}>)[String(g.tier)];
    expect(values.every(v=>v>=tier.fameMin)).toBe(true);
    expect(values.reduce((a,b)=>a+b,0)/4).toBeGreaterThanOrEqual(tier.fameAvgMin);
    reds+=bucket.members.filter(id=>pool.has(id)&&!g.countryIds.includes(id)).length;
    for(const avoid of bucket.avoid){if(pool.has(avoid)){expect(bucket.members.filter(id=>id!==avoid&&pool.has(id)).length).toBeLessThan(3);}}
   }
   expect(reds).toBeGreaterThanOrEqual(2);
   expect(reds).toBeLessThanOrEqual(4);
   // createQuartetsPuzzle only returns after checking every candidate partition.
   expect(QUARTETS_MODE.validate?.(p)).toBe(true);
  }
 },120_000);

 it('applies the curated data corrections and excludes Papua New Guinea',()=>{
  const buckets=getQuartetsBuckets(),byId=new Map(buckets.map(b=>[b.id,b]));
  expect(buckets.every(b=>!b.members.includes('PNG')&&!b.avoid.includes('PNG'))).toBe(true);
  expect(byId.has('guinea')).toBe(false);
  expect((pack.fame as Record<string,number>).PNG).toBeUndefined();
  const tiers:Record<string,number>={stan:2,compass_names:2,central_america:3,former_yugoslavia:3,central_asia:4,western_balkans:4,central_africa:4,sahel:4};
  for(const [id,tier] of Object.entries(tiers))expect(byId.get(id)?.tier).toBe(tier);
  expect(byId.get('sahel')?.label).toBe('Former G5 Sahel members');
  expect(byId.get('capital_not_largest')?.members).toContain('BEN');
  expect(byId.get('sun_flags')?.avoid).toEqual(expect.arrayContaining(['NER','BGD']));
  expect(byId.get('flags_bird')?.avoid).toContain('BOL');
  expect(byId.get('vertical_tricolor')?.avoid).toEqual(expect.arrayContaining(['GTM','AFG']));
 });

 it('uses the same UTC daily seed and puzzle for the same date',()=>{
  const date=new Date('2026-12-03T23:59:59Z'),seed=createQuartetsDailySeed(date);
  expect(seed).toBe(getUtcDailySeed('quartets',date));
  const a=createQuartetsPuzzle(seed,3),b=createQuartetsPuzzle(seed,3);
  expect(a.groups).toEqual(b.groups);
  expect(a.tiles).toEqual(b.tiles);
 });

 it('marks a three-of-four guess as One away and repeating guesses costs nothing',()=>{
  const p=createQuartetsPuzzle('one-away-test',3),group=p.groups[0],outside=p.tiles.find(id=>!group.countryIds.includes(id))!;
  const guess=[...group.countryIds.slice(0,3),outside],first=checkQuartetsGuess(p,guess);
  expect(first.feedback).toBe('One away');
  expect(first.puzzle.mistakesUsed).toBe(1);
  const repeated=checkQuartetsGuess(first.puzzle,guess);
  expect(repeated.puzzle.mistakesUsed).toBe(1);
  expect(repeated.mistakeMade).toBe(false);
 });

 it('scores all four solved groups, grants a low-mistake bonus, and wins',()=>{
  let p=createQuartetsPuzzle('win-test',3);
  for(const group of p.groups){const result=checkQuartetsGuess(p,group.countryIds);expect(result.valid).toBe(true);p=result.puzzle;}
  expect(p.status).toBe('won');
  expect(p.solvedGroupIds).toHaveLength(4);
  expect(p.score).toBe(300);
  expect(p.mistakesUsed).toBe(0);
 });

 it('loses on the configured final mistake and reveals the remaining groups',()=>{
  const p=createQuartetsPuzzle('loss-test',1),result=checkQuartetsGuess(p,wrongGuess(p));
  expect(result.mistakeMade).toBe(true);
  expect(result.puzzle.status).toBe('lost');
  expect(result.puzzle.mistakesUsed).toBe(1);
  expect(result.puzzle.groups).toHaveLength(4);
 });

 it('shares a colored guess grid without country names',()=>{
  const p=createQuartetsPuzzle('share-test',3),wrong=checkQuartetsGuess(p,wrongGuess(p)).puzzle;
  const share=createQuartetsDailyShare({...wrong,status:'lost'});
  expect(share).toContain('Borderline Quartets');
  for(const id of p.tiles){const country=COUNTRIES_BY_ID.get(id);if(country)expect(share).not.toContain(getCountryDisplayName(country));}
  expect(share).toMatch(/[🟨🟩🟦🟪⬛]/u);
 });
});
