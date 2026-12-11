/** Deterministic daily guidance; saved grade targets are never mutated. */
import { GRADE_SCALE } from './cgpa';
import { canonicalCourseCode } from './course-code';
import type { CgpaPlan, CgpaPlanCourse } from './profile-store';
export type Character = 'calc' | 'concept' | 'practical' | 'ges';
export type DaysBand = 'gt_21' | 'd14_21' | 'd8_13' | 'd4_7' | 'lte_3';
export type AccuracyBand = 'no_data' | 'lt_45' | 'd45_64' | 'd65_79' | 'gte_80';
export type TargetBand = 'first_class' | 'recovery' | 'strong_2_1' | 'standard_2_1' | 'maintenance';
export type Phase = 'volume' | 'simulation' | 'final_revision';
export type ClusterId = `C${1|2|3|4|5|6|7|8|9|10|11|12}`;
export const finite = (n: number | null | undefined, fallback = 0) => Number.isFinite(n) ? Number(n) : fallback;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, finite(n)));
export const dayNumber = (timestamp: number) => Math.floor((timestamp + 3600000) / 86400000);
export function daysToExam(date: string | undefined, fallback: number, now: number) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return Math.max(0, finite(fallback));
  const time = Date.parse(`${date}T00:00:00+01:00`);
  return Number.isFinite(time) ? Math.max(0, dayNumber(time) - dayNumber(now)) : Math.max(0, finite(fallback));
}
export function daysBand(n: number): DaysBand { return n > 21 ? 'gt_21' : n >= 14 ? 'd14_21' : n >= 8 ? 'd8_13' : n >= 4 ? 'd4_7' : 'lte_3'; }
export function accuracyBand(accuracy: number, attempts: number): AccuracyBand { return attempts <= 0 ? 'no_data' : accuracy < 45 ? 'lt_45' : accuracy < 65 ? 'd45_64' : accuracy < 80 ? 'd65_79' : 'gte_80'; }
export function characterForCode(code: string): Character {
  const c = canonicalCourseCode(code);
  if (/^(MTH|STA|PHY|EEE|MEE|CHE)/.test(c)) return 'calc';
  if (/^(GES|GST|ENT)/.test(c)) return 'ges';
  if (/^(CSC|CHM107|BIO107|ANA)/.test(c)) return 'practical';
  return 'concept';
}
export function targetBand(plan: Pick<CgpaPlan,'currentCgpa'|'targetCgpa'|'currentUnits'|'requiredSemesterGpa'>, accuracy: number, forceRecovery = false): TargetBand {
  const current = finite(plan.currentCgpa), target = finite(plan.targetCgpa, 5), units = finite(plan.currentUnits);
  if (forceRecovery) return 'recovery';
  if (current >= target && units > 0) return accuracy < 55 ? 'standard_2_1' : 'maintenance';
  if (target >= 4.5) return 'first_class';
  if (units > 0 && (target - current >= .4 - 1e-9 || (finite(plan.requiredSemesterGpa) >= 4.65 && current < 3.5))) return 'recovery';
  return target >= 3.8 ? 'strong_2_1' : target >= 3.5 ? 'standard_2_1' : 'maintenance';
}
export const BASE = {
  calc: [[6,10],[8,14],[10,18]], concept: [[8,10],[12,15],[15,20]],
  practical: [[6,10],[9,15],[12,20]], ges: [[12,6],[15,8],[18,10]],
} as const;
export const LIMITS = {calc:[4,18,3], concept:[5,28,1.5], practical:[4,20,2], ges:[6,35,.75]} as const;
export const TARGET = {first_class:1.2,recovery:1.2,strong_2_1:1.1,standard_2_1:1,maintenance:.8};
export const TIME = {gt_21:[.85,1],d14_21:[1,1],d8_13:[1.15,1.1],d4_7:[1.25,1.1],lte_3:[.9,1]} as const;
export const ACCURACY = {no_data:[.65,1.1],lt_45:[.75,1.4],d45_64:[.95,1.15],d65_79:[1.1,.85],gte_80:[1.2,.5]} as const;
export const PHASE = {volume:[1,1],simulation:[1.15,.8],final_revision:[.85,.7]} as const;
export const STARTER = {no_data:[6,7,8,8,6],lt_45:[6,8,9,10,8],d45_64:[8,10,12,12,9],d65_79:[10,12,15,15,10],gte_80:[12,15,18,18,10]} as const;
const DAYS: DaysBand[] = ['gt_21','d14_21','d8_13','d4_7','lte_3'];
export type CourseProgress = {sessionsCompleted: number; daysSinceLastSession?: number; recent3SessionDelta?: number; hold?: boolean};
export function calculateQuota(char: Character, units: number, target: TargetBand, days: DaysBand, accuracy: AccuracyBand, phase: Phase, progress?: CourseProgress, rollingAccuracy?: number) {
  const [baseQ,baseRev] = BASE[char][units <= 2 ? 0 : units < 4 ? 1 : 2];
  const [min,max,minutesPerQuestion] = LIMITS[char];
  let questions = clamp(Math.floor(baseQ*TARGET[target]*TIME[days][0]*ACCURACY[accuracy][0]*PHASE[phase][0]+.5),min,max);
  let reviewMinutes = clamp(Math.floor(baseRev*TARGET[target]*TIME[days][1]*ACCURACY[accuracy][1]*PHASE[phase][1]/5+.5)*5,5,35);
  let modifier: 'starter'|'reentry'|'hold'|null = null;
  if (progress && progress.sessionsCompleted < 3) {
    const cap = STARTER[accuracy][DAYS.indexOf(days)];
    questions = Math.min(questions, char === 'calc' ? Math.max(4,Math.round(cap*.75)) : cap); modifier = 'starter';
  } else if (progress && finite(progress.daysSinceLastSession) >= 2) {
    questions = Math.max(4, Math.round(questions*.75)); modifier = 'reentry';
  } else if (progress && (finite(progress.recent3SessionDelta) <= -10 || (rollingAccuracy !== undefined && rollingAccuracy < 45) || (progress.hold && finite(rollingAccuracy) < 50))) {
    questions = Math.max(4,Math.round(questions*.85)); reviewMinutes = Math.min(35,reviewMinutes+5); modifier = 'hold';
  }
  return {questions,reviewMinutes,estimatedMinutes:Math.round(questions*minutesPerQuestion+reviewMinutes),modifier};
}
export function resolveCluster(char: Character, target: TargetBand, days: DaysBand, accuracy: AccuracyBand): ClusterId {
  if (days === 'lte_3' && accuracy === 'no_data') return 'C12';
  if (days === 'lte_3') return char === 'calc' ? 'C4' : 'C11';
  if (target === 'maintenance' || (accuracy === 'gte_80' && days === 'gt_21')) return 'C10';
  if (char === 'calc') return accuracy === 'no_data' || accuracy === 'lt_45' ? 'C1' : accuracy === 'd45_64' ? 'C2' : 'C3';
  if (char === 'concept') return accuracy === 'no_data' || accuracy === 'lt_45' ? 'C5' : 'C6';
  if (char === 'practical') return 'C7';
  return accuracy === 'no_data' || accuracy === 'lt_45' ? 'C8' : 'C9';
}
export type Cluster = {name:string; mix:string; note:string; criterion:string; cta:string; mode:'exam'|'tutor'|'verilo'; timed:boolean; share:number};
export const CLUSTERS: Record<ClusterId,Cluster> = {
 C1:{name:'Calc Foundation',mix:'80% weak-topic Tutor drills · 20% formula check',note:'Build a foundation before timed mocks.',criterion:'Finish 4 sessions; reach 50%+ on one core topic.',cta:'Diagnose weak topic',mode:'tutor',timed:false,share:80},
 C2:{name:'Calc Mid-Climb',mix:'50% weak-topic Tutor drills · 50% mixed sets',note:'Repair two weak steps, then mix topics.',criterion:'Lift accuracy by 8 percentage points; skip at most one day.',cta:'Fix 2 weak steps',mode:'tutor',timed:false,share:50},
 C3:{name:'Calc Exam Push',mix:'20% targeted error fixes · 80% timed Mock sections',note:'Build accuracy under exam timing.',criterion:'72%+ on 2 consecutive timed Mock sets.',cta:'Run timed section',mode:'exam',timed:true,share:20},
 C4:{name:'Calc Final Taper',mix:'60% pattern recall · 40% mistake log',note:'No new topics; focus on formula recall.',criterion:'One light calibration and accurate formula recall daily.',cta:'Light final check',mode:'tutor',timed:false,share:60},
 C5:{name:'Conceptual Deep Build',mix:'40% Verilo concepts · 60% Tutor checks',note:'Map notes, then check comprehension.',criterion:'Map all uploaded slides; reach a 55%+ baseline.',cta:'Map notes with Verilo',mode:'verilo',timed:false,share:40},
 C6:{name:'Conceptual Synthesis',mix:'30% weak-topic Tutor drills · 70% mixed timed quizzes',note:'Connect ideas across topics.',criterion:'Clear 3 topic clusters at 65%+ (72%+ for First Class).',cta:'Mixed concept drill',mode:'exam',timed:true,share:30},
 C7:{name:'Practical, Lab and Case Prep',mix:'50% scenario Tutor checks · 50% timed practical Mock',note:'Rehearse procedures and identification.',criterion:'65%+ on procedural and identification items.',cta:'Drill lab and case steps',mode:'tutor',timed:false,share:50},
 C8:{name:'GES/GST Baseline and Repair',mix:'75% Tutor explanations · 25% slide skim',note:'Repair wrong options before chasing speed.',criterion:'Complete module diagnostics; reach 60%+.',cta:'Fix wrong CBT options',mode:'tutor',timed:false,share:75},
 C9:{name:'GES/GST Speed Run',mix:'15% missed-item fixes · 85% timed Mock bursts',note:'Practise accuracy under a CBT countdown.',criterion:'Hold 75%+ under strict CBT timing.',cta:'Run CBT speed sprint',mode:'exam',timed:true,share:15},
 C10:{name:'Maintenance',mix:'100% spaced mixed retrieval',note:'Protect your lead without heavy rereading.',criterion:'75%+ across 2–3 brief weekly check-ins.',cta:'Quick keep-warm',mode:'exam',timed:false,share:100},
 C11:{name:'Final 72h Sprint',mix:'40% missed items · 60% brisk timed Mock',note:'Focus on past mistakes and rest.',criterion:'One clean daily recall check at 70%+.',cta:'Final recall check',mode:'exam',timed:true,share:40},
 C12:{name:'Emergency Triage',mix:'Verilo session plan · one mini Tutor check',note:'Cover two lecturer-emphasised topics.',criterion:'Cover the top 2 high-yield topics.',cta:'Start emergency triage',mode:'verilo',timed:false,share:50},
};
export type CourseStats = {attempts:number; rollingAccuracy:number; weakTopics?:string[]; character?:Character; examDate?:string};
export type Preset = ReturnType<typeof calculateQuota> & {course:CgpaPlanCourse; character:Character; cluster:ClusterId; target:TargetBand; days:number; accuracy:number; noData:boolean; priorityScore:number; leverage:number; highLeverage:boolean; rank:number; focused:boolean; phase:Phase; weakTopics:string[]; rationale:string};
export type PlanProgress = {now:number; phase?:Phase; forceRecovery?:boolean; courses?:Record<string,CourseProgress>};
export function resolvePlanPresets(courses: CgpaPlanCourse[], plan: CgpaPlan, stats:Record<string,CourseStats>, progress:PlanProgress) {
 const valid = courses.filter(c=>finite(c.units)>0);
 const semesterUnits = valid.reduce((n,c)=>n+finite(c.units),0);
 const elapsed = Math.max(0,dayNumber(progress.now)-dayNumber(finite(plan.lockedAt ?? plan.createdAt,progress.now)));
 const rows: Preset[] = valid.map(course=>{
   const key = canonicalCourseCode(course.code), s = stats[key] ?? {attempts:0,rollingAccuracy:0};
   const days = daysToExam(s.examDate ?? plan.examDate,Math.max(0,finite(plan.daysRemaining)-elapsed),progress.now);
   const db = daysBand(days), ab = accuracyBand(clamp(s.rollingAccuracy,0,100),s.attempts);
   const target = targetBand(plan,s.rollingAccuracy,progress.forceRecovery);
   const phase = days <= 3 ? 'final_revision' : progress.phase ?? (days > 13 ? 'volume':'simulation');
   const char = s.character ?? characterForCode(course.code);
   const p = progress.courses?.[key] ?? {sessionsCompleted:0};
   const quota = calculateQuota(char,course.units,target,db,ab,phase,p,s.attempts ? s.rollingAccuracy : undefined);
   const targetScore = target === 'first_class' || target === 'strong_2_1' ? 70 : 60;
   const gap = ab === 'no_data' ? .45 : Math.max(.05,(targetScore-s.rollingAccuracy)/100);
   const leverage = semesterUnits ? course.units/semesterUnits : 0;
   return {...quota,course,character:char,cluster:resolveCluster(char,target,db,ab),target,days,accuracy:clamp(s.rollingAccuracy,0,100),noData:ab==='no_data',priorityScore:leverage*45+gap*35+clamp(1-days/30,.1,1)*20,leverage,highLeverage:course.units>=4||leverage>=.2,rank:0,focused:false,phase,weakTopics:s.weakTopics??[],rationale:`${course.code} carries ${course.units} units and ${s.attempts ? `sits at ${Math.round(s.rollingAccuracy)}%` : 'has no practice baseline'}; ${days} days remain to build recall.`};
 }).sort((a,b)=>b.priorityScore-a.priorityScore||b.course.units-a.course.units||a.course.code.localeCompare(b.course.code));
 const cap = rows.some(r=>r.days<=7) ? 135 : 105;
 let used = 0;
 rows.forEach((r,index)=>{
   r.rank=index+1;
   if(index<2 || (index===2 && cap-used>=30) || semesterUnits<=4) r.focused=true;
   else if(index===2 && cap-used>=4*LIMITS[r.character][2]+5) {r.focused=true;r.questions=Math.max(4,Math.floor(r.questions/2));r.reviewMinutes=Math.max(5,Math.floor(r.reviewMinutes/10)*5);}
   if(r.focused){
     const remaining=cap-used, perQ=LIMITS[r.character][2];
     r.estimatedMinutes=Math.round(r.questions*perQ+r.reviewMinutes);
     while(r.estimatedMinutes>remaining && r.questions>4){r.questions--;r.estimatedMinutes=Math.round(r.questions*perQ+r.reviewMinutes);}
     while(r.estimatedMinutes>remaining && r.reviewMinutes>5){r.reviewMinutes-=5;r.estimatedMinutes=Math.round(r.questions*perQ+r.reviewMinutes);}
     if(r.estimatedMinutes>remaining) r.focused=false; else used+=r.estimatedMinutes;
   }
 });
 const current=finite(plan.currentCgpa), target=finite(plan.targetCgpa,5), completed=finite(plan.currentUnits);
 const max=(completed+semesterUnits)>0?(current*completed+5*semesterUnits)/(completed+semesterUnits):current;
 return {presets:rows,cap,plannedMinutes:used,semesterUnits,alreadyAbove:completed>0&&current>=target,unreachable:finite(plan.requiredSemesterGpa)>5,maxAchievable:max,lightLoad:semesterUnits>0&&semesterUnits<=4,heavyRotation:rows.filter(r=>r.course.units>=4).length>=3&&rows.some(r=>!r.focused)};
}
export function projectGradePace(presets:Preset[],plan:CgpaPlan) {
 const total=presets.reduce((n,p)=>n+p.course.units,0), practised=presets.filter(p=>!p.noData);
 const covered=practised.reduce((n,p)=>n+p.course.units,0);
 if(!total||covered/total<.5) return null;
 const points=(accuracy:number)=>GRADE_SCALE.find(g=>accuracy>=g.min)?.points??0;
 // Unmeasured units inherit the measured unit-weighted pace, not a fabricated zero.
 const measured=practised.reduce((n,p)=>n+points(p.accuracy)*p.course.units,0)/covered;
 const denom=finite(plan.currentUnits)+total;
 const projectedCgpa=(finite(plan.currentCgpa)*finite(plan.currentUnits)+measured*total)/denom;
 const gap=finite(plan.targetCgpa)-projectedCgpa;
 const lever=practised.map(p=>({course:p.course.code,accuracy:p.accuracy,closed:clamp(((5-points(p.accuracy))*p.course.units/denom)/gap*100,0,100)})).filter(p=>p.accuracy<70).sort((a,b)=>b.closed-a.closed)[0];
 return {projectedSemesterGpa:measured,projectedCgpa,lever:gap>0?lever:undefined};
}
