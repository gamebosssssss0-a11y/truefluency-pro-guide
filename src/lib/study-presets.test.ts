import { describe, expect, it } from 'vitest';
import { accuracyBand, daysBand, characterForCode, targetBand, calculateQuota, resolveCluster, resolvePlanPresets, projectGradePace, STARTER, type Character, type TargetBand, type DaysBand, type AccuracyBand, type Phase } from './study-presets';
import type { CgpaPlan } from './profile-store';
const fixtures: [number,Character,number,TargetBand,DaysBand,AccuracyBand,Phase,number,number,number][] = [[1, "calc", 6, "first_class", "d14_21", "lt_45", "volume", 0, 6, 30], [2, "calc", 6, "first_class", "d14_21", "lt_45", "volume", 3, 9, 30], [3, "ges", 2, "first_class", "d14_21", "d65_79", "volume", 3, 16, 5], [4, "ges", 2, "maintenance", "gt_21", "gte_80", "volume", 3, 10, 5], [5, "calc", 4, "recovery", "d8_13", "lt_45", "simulation", 3, 12, 25], [6, "concept", 3, "standard_2_1", "gt_21", "no_data", "volume", 0, 6, 15], [7, "practical", 4, "strong_2_1", "d4_7", "d45_64", "simulation", 3, 18, 20], [8, "concept", 3, "first_class", "lte_3", "d65_79", "final_revision", 3, 12, 10], [9, "calc", 6, "first_class", "d4_7", "gte_80", "final_revision", 3, 15, 10], [10, "ges", 2, "recovery", "lte_3", "no_data", "final_revision", 0, 6, 5], [11, "ges", 1, "standard_2_1", "d14_21", "lt_45", "volume", 3, 9, 10], [12, "concept", 4, "strong_2_1", "d14_21", "d45_64", "volume", 3, 16, 25], [13, "calc", 3, "first_class", "d8_13", "no_data", "volume", 0, 6, 20], [14, "concept", 4, "recovery", "d4_7", "d65_79", "simulation", 3, 28, 20], [15, "practical", 3, "maintenance", "gt_21", "gte_80", "volume", 3, 7, 5]];
const clusters = ['C1','C1','C9','C10','C1','C5','C7','C11','C3','C12','C8','C6','C1','C6','C10'];
describe('uploaded matrix fixtures',()=>{ for(const [id,char,units,target,days,acc,phase,sessions,q,rev] of fixtures) it(`fixture ${id}`,()=>{
 const result=calculateQuota(char,units,target,days,acc,phase,{sessionsCompleted:sessions});
 expect(result.questions).toBe(q); expect(result.reviewMinutes).toBe(rev);
 expect(resolveCluster(char,target,days,acc)).toBe(clusters[id-1]);
}); });
it('uses exact day boundaries',()=>expect([0,3,4,7,8,13,14,21,22].map(daysBand)).toEqual(['lte_3','lte_3','d4_7','d4_7','d8_13','d8_13','d14_21','d14_21','gt_21']));
it('uses exact accuracy boundaries and gives no data priority',()=>{
 expect([0,44.99,45,64.99,65,79.99,80,100].map(a=>accuracyBand(a,1))).toEqual(['lt_45','lt_45','d45_64','d45_64','d65_79','d65_79','gte_80','gte_80']); expect(accuracyBand(100,0)).toBe('no_data');
});
it('maps all specified prefixes',()=>{
 expect(['MTH','STA','PHY','EEE','MEE','CHE'].map(c=>characterForCode(c+'201'))).toEqual(Array(6).fill('calc'));
 expect(['GES101','GST101','ENT101'].map(characterForCode)).toEqual(Array(3).fill('ges'));
 expect(['CSC101','CHM107','BIO107','ANA201'].map(characterForCode)).toEqual(Array(4).fill('practical')); expect(characterForCode('LAW201')).toBe('concept');
});
const plan: CgpaPlan={createdAt:0,currentCgpa:3,currentUnits:40,targetCgpa:4.5,daysRemaining:20,semesterUnits:12,requiredSemesterGpa:4.8,reachable:true,alreadyThere:false,targetClassification:'First Class',probationNote:false,courses:[]};
it('protects freshmen and orders target bands',()=>{
 expect(targetBand({...plan,currentCgpa:0,currentUnits:0,targetCgpa:3.8},0)).toBe('strong_2_1');
 expect(targetBand({...plan,currentCgpa:4.6},80)).toBe('maintenance'); expect(targetBand({...plan,currentCgpa:4.6},54)).toBe('standard_2_1'); expect(targetBand(plan,80)).toBe('first_class');
 expect(targetBand({...plan,targetCgpa:3.4},60)).toBe('recovery');
});
it('uses starter before reentry before hold',()=>{
 const call=(p:Parameters<typeof calculateQuota>[6])=>calculateQuota('calc',6,'first_class','d14_21','lt_45','volume',p,40);
 expect(call({sessionsCompleted:0,daysSinceLastSession:3}).questions).toBe(6);
 expect(call({sessionsCompleted:3,daysSinceLastSession:3}).questions).toBe(7);
 expect(call({sessionsCompleted:3}).questions).toBe(8); expect(call({sessionsCompleted:3}).reviewMinutes).toBe(35);
});
it('holds falling accuracy until 50',()=>{
 expect(calculateQuota('concept',3,'standard_2_1','d14_21','d45_64','volume',{sessionsCompleted:3,hold:true},49).modifier).toBe('hold');
 expect(calculateQuota('concept',3,'standard_2_1','d14_21','d45_64','volume',{sessionsCompleted:3,hold:true},50).modifier).toBe(null);
});
it('covers every starter cap cell',()=>{
 const days:DaysBand[]=['gt_21','d14_21','d8_13','d4_7','lte_3'];
 for(const acc of Object.keys(STARTER) as AccuracyBand[]) days.forEach((d,i)=>{
  const q=calculateQuota('ges',6,'first_class',d,acc,'simulation',{sessionsCompleted:0}); expect(q.questions).toBeLessThanOrEqual(STARTER[acc][i]);
 });
});
it('honours final revision and gap-filled cluster order',()=>{
 expect(resolveCluster('calc','first_class','d4_7','no_data')).toBe('C1'); expect(resolveCluster('calc','first_class','d14_21','gte_80')).toBe('C3');
 expect(resolveCluster('concept','first_class','d4_7','lt_45')).toBe('C5'); expect(resolveCluster('calc','maintenance','lte_3','no_data')).toBe('C12');
});
function portfolio(units:number[], days=20){ const courses=units.map((u,i)=>({code:`MTH${i}`,name:'Maths',units:u,requiredPoints:5,requiredGrade:'A',requiredPercent:'70%+',highImpact:true,dailyReadingMinutes:15,dailyMockQuestions:5})); return resolvePlanPresets(courses,{...plan,daysRemaining:days}, {},{now:0}); }
it('bounds budget and sorts tie-breaks deterministically',()=>{ const p=portfolio([6,6,6,6,6,6]); expect(p.plannedMinutes).toBeLessThanOrEqual(105); expect(p.presets[0]?.course.code).toBe('MTH0'); expect(p.heavyRotation).toBe(true); expect(p.presets.slice(3).every(c=>!c.focused)).toBe(true); });
it('raises the cap to 135 only near an exam',()=>{expect(portfolio([6,6,6],7).cap).toBe(135); expect(portfolio([6,6,6],8).cap).toBe(105);});
it('guards empty units and light loads',()=>{expect(portfolio([]).semesterUnits).toBe(0);expect(portfolio([1,1,1]).presets.every(p=>p.focused)).toBe(true);expect(portfolio([4]).lightLoad).toBe(true);});
it('returns the real 5-point ceiling alert data',()=>{const c=portfolio([6]).presets.map(p=>p.course); const p=resolvePlanPresets(c,{...plan,requiredSemesterGpa:6},{},{now:0}); expect(p.unreachable).toBe(true); expect(p.maxAchievable).toBeCloseTo(150/46);});
it('only projects after 50% unit coverage',()=>{const p=portfolio([6,6]).presets; expect(projectGradePace(p,plan)).toBe(null); p[0]={...p[0],noData:false,accuracy:70}; const projection=projectGradePace(p,plan);expect(projection?.projectedSemesterGpa).toBe(5);expect(projection?.projectedCgpa).toBeCloseTo(180/52);});
