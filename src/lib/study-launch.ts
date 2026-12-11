import type { MockMode } from './profile-store';
import { canonicalCourseCode } from './course-code';
export type StudyLaunchIntent={__v:1;owner:string;courseCode:string;issuedAt:number;count:number;minutes:number;mode:MockMode;timed:boolean;diagnostic:boolean;filter:'flagged'|'weakest'|null;quick:boolean;topicFocus:string[]};
const KEY='truefluency-mock-launch-intent';
export function storeStudyLaunchIntent(intent:StudyLaunchIntent){try{sessionStorage.setItem(KEY,JSON.stringify(intent));}catch{/* remembered settings are the fallback */}}
export function takeStudyLaunchIntent(owner:string|null,courseCode:string,now=Date.now()):StudyLaunchIntent|null{
 try{
  const raw=sessionStorage.getItem(KEY);sessionStorage.removeItem(KEY);if(!raw||!owner)return null;
  const i=JSON.parse(raw) as StudyLaunchIntent;
  if(i.__v!==1||i.owner!==owner||canonicalCourseCode(i.courseCode)!==canonicalCourseCode(courseCode)||!Number.isFinite(i.issuedAt)||now-i.issuedAt>600000||now<i.issuedAt||!Number.isFinite(i.count)||i.count<4||i.count>60||!Number.isFinite(i.minutes)||i.minutes<=0||(i.mode!=='exam'&&i.mode!=='tutor')||!Array.isArray(i.topicFocus)||!i.topicFocus.every(x=>typeof x==='string'))return null;
  return i;
 }catch{return null;}
}
