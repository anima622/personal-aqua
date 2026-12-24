export function targetTime(base, percent) {
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(percent) || percent <= 0 || percent > 200) return null;
  return base / (percent / 100);
}
export function compareSwim(base, actual, intended) {
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(actual) || actual <= 0) return null;
  const speedPercent = base / actual * 100;
  return {speedPercent, speedDrop:100-speedPercent, timeIncrease:(actual/base-1)*100,
    secondsOver:actual-base, intendedTime:targetTime(base,intended),
    perceptionGap:Number.isFinite(intended)?speedPercent-intended:null};
}

export function checkpointSplits(row,distance){
 const points=Object.entries(row.values)
  .filter(([key,t])=>/^cum\d+$/.test(key)&&Number(key.slice(3))<distance&&Number.isFinite(t))
  .map(([key,t])=>[Number(key.slice(3)),t]).sort((a,b)=>a[0]-b[0]);
 if(distance===100 && !Number.isFinite(row.values.cum50) && Number.isFinite(row.values.head_cum50)){
  points.push([50,row.values.head_cum50]);points.sort((a,b)=>a[0]-b[0]);
 }
 points.push([distance,row.raceTime]);
 let start=0,previous=0;
 return points.map(([end,total])=>{
  const seconds=Math.round((total-previous)*100)/100;
  const part={key:'step'+end,label:start+'〜'+end+'m',kind:'segment',timing:'checkpoint',distance:end-start,end,total,seconds};
  start=end;previous=total;return part;
 });
}

// Local planning range: up to 90 seconds per 50 m.
export const paceLimit=distance=>distance*1.8;
export function extendedPace(chart,target){
 const d=chart.eventDistance;
 if(!Number.isFinite(target)||target<chart.min||target>paceLimit(d))return null;
 const cents=t=>Math.round(t*100);
 const points=new Map([[0,0],[d,cents(target)]]);
 const values={};
 const contact=!!chart.wall && target>=chart.wall[0] && target<=chart.wall[1];
 for(const [m,slope,offset,weight,paired,single] of chart.points){
  const [a,b]=(contact || (chart.band && target>=chart.band[0] && target<=chart.band[1])) && paired ? (target>=paired[0] ? paired.slice(1) : single||paired.slice(1)) : [slope,offset];
  let total=cents(a*Math.min(chart.max,target)+b)+Math.round(Math.max(0,cents(target)-cents(chart.max))*weight);
  if(contact && m===50){
   const [slope,offset]=chart.wall[2];
   total=cents(slope*target+offset);
  }
  points.set(m,total);
  values['cum'+m]=total/100;
 }
 const split=(start,end)=>(points.get(end)-points.get(start))/100;
 values.finish=split(d-(d===200?25:5),d);
 if(d===50){
  values.first25=split(0,25);values.second25=split(25,50);
 }else if(d===100){
  values.head_first50=split(0,50);values.head_second50=split(50,100);
  values.q1=split(0,25);values.head_q2=split(25,50);
  values.head_q3=split(50,75);values.q4=split(75,100);
  for(const m of [15,20,25,30,35,40,45,50]) values['bes'+m]=split(50,50+m);
  for(const m of [10,15,20,25,30,35])values['last'+m]=split(100-m,100);
 }else if(d===200){
  for(let i=1;i<=4;i++)values['lap'+i]=split((i-1)*50,i*50);
  values.fes100=split(0,100);values.mid100=split(50,150);values.bes100=split(100,200);
  for(const m of [25,50,75]){
   values['bes'+m]=split(100,100+m);
   values['last'+m]=split(200-m,200);
  }
  for(const m of [25,50,100])values['avg'+m]=Math.round(target*100*m/d)/100;
 }
 if(d===100){
  if(contact){
   for(const k of ['q2','q3','first50','second50']){
    values[k]=values['head_'+k];delete values['head_'+k];
   }
   for(const [key,[a,b]] of Object.entries(chart.wall[3]))values[key]=cents(a*target+b)/100;
   if(['free','back'].includes(chart.stroke))values.push50=(cents(values.second50)-40)/100;
  }else{
   values.head_cum50=values.cum50;delete values.cum50;
  }
 }
 return {raceTime:target,values,estimated:true,contact,both:false,averaged:[]};
}

// The reference already includes 50 m turns. Adjust only the extra walls.
// Spread the net effect across the first 10 m after each extra wall,
// balancing the swimming pace uniformly to keep the requested finish.
export function shortCourse(row,distance,target,gain){
 if(![50,100,200].includes(distance)||!Number.isFinite(gain)||Math.abs(gain)>2||!Number.isFinite(target)||target<=0)return null;
 const extra=distance/50,values={},columns=[],points=new Map([[0,0]]);
 for(const [raw,time] of Object.entries(row.values)){
  const k=raw==='head_cum50'&&!Number.isFinite(row.values.cum50)?'cum50':raw;
  if(!/^cum\d+$/.test(k))continue;
  const m=Number(k.slice(3));
  let turns=0;
  for(let wall=25;wall<distance;wall+=50)turns+=Math.max(0,Math.min(1,(m-wall)/10));
  points.set(m,Math.round(100*(time*target/row.raceTime+gain*(extra*m/distance-turns))));
 }
 points.set(distance,Math.round(target*100));
 const add=(key,label,start,end,kind='segment')=>{
  values[key]=(points.get(end)-points.get(start))/100;
  columns.push({key,label,distance:end-start,kind,timing:'short-wall'});
 };
 let last=0;
 for(const m of [...points.keys()].sort((a,b)=>a-b)){
  if(!m)continue;
  if(points.get(m)<=last)return null;
  last=points.get(m);
  if(m<distance)add('cum'+m,m+'m'+(m%25?'通過':' ターン'),0,m,'cumulative');
 }
 for(let m=25;m<=distance;m+=25)add('length'+m,(m-25)+'〜'+m+'m',m-25,m);
 const mid=distance/2;
 add('front','前半'+mid+'m',0,mid);
 add('back','後半'+mid+'m',mid,distance);
 for(const m of [35,30,25,20,15,10])if(points.has(distance-m))add('last'+m,'最後の'+m+'m',distance-m,distance);
 return {columns,row:{raceTime:target,values,estimated:true,short:true,gain,contact:false,both:false,averaged:[]}};
}

export function speedRows(base){
 if(!Number.isFinite(base)||base<=0)return [];
 return Array.from({length:21},(_,i)=>{
  const rate=100-i;
  const seconds=Math.round(Math.round(base*100)*100/rate)/100;
  return {rate,seconds};
 });
}
