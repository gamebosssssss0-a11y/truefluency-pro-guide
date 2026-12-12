/** Small, bounded account-scoped counters. No questions, documents or chat bodies. */
import { canonicalCourseCode } from './course-code';
import { dayNumber, finite } from './study-presets';
export const ADAPTIVE_CHANGED = 'tf-adaptive-cgpa-changed';
export type SessionLog = {id:string; date:number; mode:'exam'|'tutor'; timed:boolean; questionsAnswered:number; correct:number; topic:string; prescribed:boolean; diagnostic:boolean; target:number; beganNoData:boolean; reentry:boolean; fixedMistakeIds:string[]; focusCodes:string[]};
export type CourseTelemetry = {sessionsCompleted:number; lastSessionDate:number|null; recentSessions:number[]; hold:boolean; log:SessionLog[]};
export type Prescription = {courseCode:string; target:number; mode:'exam'|'tutor'; timed:boolean; diagnostic:boolean; beganNoData:boolean; reentry:boolean; topic:string; focusCodes:string[]; issuedAt:number};
export type Milestone = {key:string; name:string; course:string; earnedAt:number; copy:string};
export type AdaptiveTelemetry = {__v:1; courses:Record<string,CourseTelemetry>; lastWeeklyCheckInDate:number|null; intentionCue:string|null; earnedMilestones:Milestone[]; dismissedWeeks:number[]; prescription:Prescription|null};
let activeOwner:string|null=null;
const memory=new Map<string,AdaptiveTelemetry>();
const key=(uid:string)=>`tf_adaptive_cgpa:${uid}`;
export const emptyAdaptiveTelemetry=():AdaptiveTelemetry=>({__v:1,courses:{},lastWeeklyCheckInDate:null,intentionCue:null,earnedMilestones:[],dismissedWeeks:[],prescription:null});
export const getAdaptiveOwner=()=>activeOwner;
export function setAdaptiveOwner(uid:string|null){ if(activeOwner===uid)return; const old=activeOwner; activeOwner=uid; if(old)clearAdaptiveTelemetry(old); notify(); }
function notify(){if(typeof window!=='undefined')window.dispatchEvent(new Event(ADAPTIVE_CHANGED));}
export function readAdaptiveTelemetry(uid:string|null):AdaptiveTelemetry{
 if(!uid||uid!==activeOwner||typeof window==='undefined')return emptyAdaptiveTelemetry();
 const cached=memory.get(uid);if(cached)return cached;
 try{
  const v:unknown=JSON.parse(localStorage.getItem(key(uid))??'null');
  if(v&&typeof v==='object'&&'__v' in v&&v.__v===1){
   const raw=v as AdaptiveTelemetry;
   if(raw.courses&&typeof raw.courses==='object'&&!Array.isArray(raw.courses)&&Array.isArray(raw.earnedMilestones)&&Array.isArray(raw.dismissedWeeks)){
    const clean=emptyAdaptiveTelemetry();
    for(const [code,c] of Object.entries(raw.courses).slice(0,100)) if(c&&Array.isArray(c.log)&&c.log.every(validLog)){
     clean.courses[canonicalCourseCode(code)]={sessionsCompleted:Math.max(0,finite(c.sessionsCompleted)),lastSessionDate:typeof c.lastSessionDate==='number'?finite(c.lastSessionDate):null,recentSessions:Array.isArray(c.recentSessions)?c.recentSessions.filter(Number.isFinite).slice(-3):[],hold:c.hold===true,log:c.log.slice(-100)};
    }
    clean.earnedMilestones=raw.earnedMilestones.filter(m=>m&&typeof m.key==='string'&&typeof m.copy==='string'&&typeof m.name==='string'&&typeof m.course==='string'&&Number.isFinite(m.earnedAt)).slice(-200);
    clean.dismissedWeeks=raw.dismissedWeeks.filter(Number.isFinite).slice(-52);
    clean.lastWeeklyCheckInDate=typeof raw.lastWeeklyCheckInDate==='number'?raw.lastWeeklyCheckInDate:null;
    clean.intentionCue=typeof raw.intentionCue==='string'?raw.intentionCue.slice(0,200):null;
    clean.prescription=validPrescription(raw.prescription)?raw.prescription:null;
    memory.set(uid,clean);return clean;
   }
  }
 }catch{/* Storage may be denied or corrupt. */}
 const empty=emptyAdaptiveTelemetry();memory.set(uid,empty);return empty;
}
function validLog(s:SessionLog){return s&&typeof s.id==='string'&&Number.isFinite(s.date)&&Number.isFinite(s.correct)&&Number.isFinite(s.questionsAnswered)&&s.questionsAnswered>0&&(s.mode==='exam'||s.mode==='tutor')&&typeof s.topic==='string'&&Array.isArray(s.fixedMistakeIds)&&s.fixedMistakeIds.every(x=>typeof x==='string')&&Array.isArray(s.focusCodes)&&s.focusCodes.every(x=>typeof x==='string');}
function validPrescription(p:Prescription|null):p is Prescription{return !!p&&typeof p.courseCode==='string'&&Number.isFinite(p.target)&&p.target>=4&&Number.isFinite(p.issuedAt)&&(p.mode==='exam'||p.mode==='tutor')&&typeof p.topic==='string'&&Array.isArray(p.focusCodes);}
function save(uid:string,data:AdaptiveTelemetry){if(uid!==activeOwner||typeof window==='undefined')return;memory.set(uid,data);try{localStorage.setItem(key(uid),JSON.stringify(data));}catch{/* In-memory counters still work. */}notify();}
export function clearAdaptiveTelemetry(uid:string){memory.delete(uid);if(typeof window!=='undefined'){try{localStorage.removeItem(key(uid));sessionStorage.removeItem('truefluency-mock-launch-intent');sessionStorage.removeItem('truefluency-verilo-pending-prompt');}catch{/* optional storage */}}notify();}
export function prescribeAdaptiveSession(uid:string,p:Prescription){const t=readAdaptiveTelemetry(uid);save(uid,{...t,prescription:p});}
export function qualifiesSession(answered:number,target:number){return answered>=4||(target>0&&answered>=Math.ceil(target*.75));}
export function courseProgress(c:CourseTelemetry|undefined,now:number){return {sessionsCompleted:c?.sessionsCompleted??0,daysSinceLastSession:c?.lastSessionDate==null?0:Math.max(0,dayNumber(now)-dayNumber(c.lastSessionDate)),recent3SessionDelta:c?.recentSessions.length===3?(c.recentSessions[2]??0)-(c.recentSessions[0]??0):0,hold:c?.hold??false};}
export function recordAdaptiveSessionCompletion(uid:string,courseCode:string,input:Omit<SessionLog,'prescribed'|'diagnostic'|'target'|'beganNoData'|'reentry'|'focusCodes'>){
 if(uid!==activeOwner)return null;
 const t=readAdaptiveTelemetry(uid), code=canonicalCourseCode(courseCode);
 const c=t.courses[code]??{sessionsCompleted:0,lastSessionDate:null,recentSessions:[],hold:false,log:[]};
 if(c.log.some(s=>s.id===input.id))return null;
 const p=t.prescription;
 const prescribed=!!p&&canonicalCourseCode(p.courseCode)===code&&p.mode===input.mode&&input.date>=p.issuedAt&&input.date-p.issuedAt<=86400000;
 const target=prescribed&&p?p.target:input.questionsAnswered;
 if(!qualifiesSession(input.questionsAnswered,target))return null;
 const accuracy=input.correct/input.questionsAnswered*100;
 const recent=[...c.recentSessions,accuracy].slice(-3);
 const session:SessionLog={...input,correct:Math.min(input.questionsAnswered,Math.max(0,input.correct)),prescribed,diagnostic:prescribed&&p?.diagnostic===true,target,beganNoData:prescribed&&p?.beganNoData===true,reentry:prescribed&&p?.reentry===true,focusCodes:prescribed&&p?p.focusCodes:[]};
 const next:CourseTelemetry={sessionsCompleted:c.sessionsCompleted+1,lastSessionDate:input.date,recentSessions:recent,hold:accuracy<50&&(c.hold||accuracy<45||(recent.length===3&&(recent[2]??0)-(recent[0]??0)<=-10)),log:[...c.log,session].slice(-100)};
 save(uid,{...t,courses:{...t.courses,[code]:next},prescription:prescribed?null:p});
 return {session,next};
}
export function completePlanDays(t:AdaptiveTelemetry,start:number,end:number){
 const byDay=new Map<number,SessionLog[]>();
 for(const c of Object.values(t.courses))for(const s of c.log){if(!s.prescribed||s.date<start||s.date>=end)continue;const day=dayNumber(s.date);byDay.set(day,[...(byDay.get(day)??[]),s]);}
 let count=0;for(const sessions of byDay.values()){
  const required=sessions[0]?.focusCodes??[];
  if(required.length&&required.every(code=>Object.entries(t.courses).some(([c,v])=>c===canonicalCourseCode(code)&&v.log.some(s=>s.prescribed&&dayNumber(s.date)===dayNumber(sessions[0]?.date??0)))))count++;
 }
 return count;
}
export function dismissAdaptiveWeek(uid:string,week:number,now:number,cue?:string){const t=readAdaptiveTelemetry(uid);save(uid,{...t,dismissedWeeks:[...new Set([...t.dismissedWeeks,week])].slice(-52),lastWeeklyCheckInDate:now,intentionCue:cue??t.intentionCue});}
export type MilestoneContext={now:number;planStart:number;highestLeverageCode:string;units:Record<string,number>;characters:Record<string,string>;targets:Record<string,string>};
export function evaluateMilestones(t:AdaptiveTelemetry,ctx:MilestoneContext):Milestone[]{
 const earned:Milestone[]=[];const week=Math.floor((dayNumber(ctx.now)-dayNumber(ctx.planStart))/7);const weekStart=ctx.planStart+week*7*86400000, weekEnd=weekStart+7*86400000;
 const award=(id:string,name:string,course:string,copy:string,weekly=false)=>{const k=`${id}:${course}:${weekly?`${ctx.planStart}:${week}`:'once'}`;if(!t.earnedMilestones.some(m=>m.key===k))earned.push({key:k,name,course,copy,earnedAt:ctx.now});};
 for(const [code,c] of Object.entries(t.courses)){
  const latest=c.log[c.log.length-1];if(!latest)continue;
  const inWeek=c.log.filter(s=>s.date>=weekStart&&s.date<weekEnd);
  const diagnostic=c.log.find(s=>s.diagnostic&&s.beganNoData&&s.questionsAnswered>=4);
  if(diagnostic)award('baseline','Baseline Locked',code,`Baseline locked for ${code}. Your daily target now uses your real ${Math.round(diagnostic.correct/diagnostic.questionsAnswered*100)}% score.`);
  if(c.log.some((s,i)=>i>=2&&dayNumber(s.date)-dayNumber(c.log[i-2]?.date??s.date)<=4))award('ramp','Ramp Unlocked',code,`Consistency unlocked in ${code}: 3 sessions down. Your daily target is calibrated to full pace.`);
  if(code===canonicalCourseCode(ctx.highestLeverageCode)&&(ctx.units[code]??0)>=4&&new Set(inWeek.filter(s=>s.prescribed).map(s=>dayNumber(s.date))).size>=4)award('anchor','High-Leverage Anchor',code,`4/4 sessions on ${code}. You protected the course that moves your CGPA most.`,true);
  const rolling=c.log.map((_,i)=>{const a=c.log.slice(Math.max(0,i-2),i+1);return {count:a.reduce((n,s)=>n+s.questionsAnswered,0),accuracy:a.reduce((n,s)=>n+s.correct,0)/a.reduce((n,s)=>n+s.questionsAnswered,0)*100};});
  if(rolling.some((r,i)=>r.count>=15&&r.accuracy>=55&&rolling.slice(0,i).some(x=>x.accuracy<45)))award('escape','Danger-Zone Escaped',code,`${code} cleared 55%, moving into the C-grade band.`);
  const threshold=ctx.characters[code]==='calc'?8:10;
  const timed=c.log.filter(s=>s.mode==='exam'&&s.timed);
  if(['first_class','strong_2_1'].includes(ctx.targets[code]??'')&&timed.some((s,i)=>i>0&&s.questionsAnswered>=threshold&&s.correct/s.questionsAnswered>=.7&&(timed[i-1]?.questionsAnswered??0)>=threshold&&(timed[i-1]?.correct??0)/(timed[i-1]?.questionsAnswered??1)>=.7))award('aband','70% A-Band Breakthrough',code,`Two straight 70%+ timed mocks in ${code}. That is A-grade exam pace on the 5.00 scale.`);
  if(new Set(inWeek.filter(s=>s.mode==='tutor').flatMap(s=>s.fixedMistakeIds)).size>=10)award('fixer','Mistake Fixer',code,'10 old mistakes turned into points. Fixing errors beats rereading notes.',true);
  if(inWeek.some(s=>s.prescribed&&s.reentry))award('reentry','Clean Re-Entry',code,'Welcome back. Re-entry session logged, with zero backlog guilt.',true);
 }
 if(completePlanDays(t,weekStart,weekEnd)>=5)award('steady','Steady Five','plan','5 of 7 planned days complete. Steady progress beats late-night cramming.',true);
 return earned;
}
export function persistAdaptiveMilestones(uid:string,awards:Milestone[]){if(!awards.length)return;const t=readAdaptiveTelemetry(uid);const unique=awards.filter(a=>!t.earnedMilestones.some(m=>m.key===a.key));if(unique.length)save(uid,{...t,earnedMilestones:[...t.earnedMilestones,...unique].slice(-200)});}
