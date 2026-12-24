export function parseTime(value) {
  const s=String(value??'').trim();
  if (!/^(?:\d{1,2}:)?\d{1,3}(?:\.\d{1,2})?$/.test(s)) return null;
  let seconds;
  if(s.includes(':')) {const [m,ss]=s.split(':'); if(Number(ss)>=60)return null;seconds=Number(m)*60+Number(ss);}
  else seconds=Number(s);
  return Number.isFinite(seconds)&&seconds>0&&seconds<3600?seconds:null;
}
export function formatTime(seconds) {
  if(!Number.isFinite(Number(seconds)))return '—';
  const cents=Math.round(Number(seconds)*100),m=Math.floor(cents/6000),s=(cents%6000)/100;
  return m?`${m}:${s.toFixed(2).padStart(5,'0')}`:s.toFixed(2);
}
export function nearestRow(rows,target) {
  const sorted=rows.filter(r=>Number.isFinite(r.raceTime)).slice().sort((a,b)=>a.raceTime-b.raceTime);
  if(!sorted.length||!Number.isFinite(target))return {status:'missing'};
  const min=sorted[0].raceTime,max=sorted.at(-1).raceTime;
  if(target<min-.00001||target>max+.00001)return {status:'out-of-range',min,max};
  const row=sorted.reduce((best,r)=>Math.abs(r.raceTime-target)<Math.abs(best.raceTime-target)-1e-9?r:best);
  return {status:Math.abs(row.raceTime-target)<.005?'exact':'nearest',row,min,max,delta:row.raceTime-target};
}
export const strokeNames={free:'自由形',back:'背泳ぎ',breast:'平泳ぎ',fly:'バタフライ',freestyle:'自由形',backstroke:'背泳ぎ',breaststroke:'平泳ぎ',butterfly:'バタフライ',medley:'個人メドレー',im:'個人メドレー'};
export const sexNames={male:'男子',female:'女子',combined:'共通（原資料）',mixed:'共通（原資料）',unisex:'共通（原資料）',all:'共通（原資料）',unspecified:'共通（原資料）'};
export function escapeHTML(value) {return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

// Model assumes 0.4 s foot contact for freestyle and backstroke.
// Do not apply this convention to another provider, stroke or distance.
export function hasFootContactModel(chart) {
  return (chart.columns?.some(c=>c.key==='second50'&&c.timing==='foot-contact-to-hand')) && Number(chart.eventDistance)===100 && ['free','back'].includes(chart.stroke);
}
export function footContactComparison(chart,row) {
  if(!hasFootContactModel(chart))return null;
  const race=row.values?.second50, push=row.values?.push50;
  if(!Number.isFinite(race)||!Number.isFinite(push)||Math.abs(race-push-0.4)>0.015)return null;
  return {race,push,contactSeconds:0.4};
}
