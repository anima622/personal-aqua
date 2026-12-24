import {formatTime,escapeHTML as esc} from './core.mjs?v=movense-1';
const $=s=>document.querySelector(s);

const poolText=b=>b.manual?(b.course==='SCM'?'短水路25m':'長水路50m'):b.course==='SCM'?'短水路25m（追加ターン '+(b.gain===0?'差なし':Math.abs(b.gain).toFixed(1)+'秒'+(b.gain>0?'速い':'遅い'))+'）':'長水路50m';
const goalKey='pace-note-goals-v1';
const drawer=$('#pace-goals');
const names={free:'自由形',back:'背泳ぎ',breast:'平泳ぎ',fly:'バタフライ',im:'個人メドレー'};
function readGoals(){
 const list=JSON.parse(localStorage.getItem(goalKey)||'[]');
 if(!Array.isArray(list)||!list.every(g=>g && Object.hasOwn(names,g.stroke) && Number.isFinite(g.distance) && g.distance>0 && Number.isFinite(g.seconds) && g.seconds>0 ))throw Error();
 return list;
}
function renderGoals(list){
 drawer.hidden=!list.length;
 $('#goal-count').textContent=list.length+'件';
 $('#goal-list').innerHTML=list.map((g,i)=>`<article class="pace-goal">
 <strong>${names[g.stroke]} ${g.distance}m · ${esc(g.columnLabel)}</strong>
 <small>${esc(g.timingLabel?.replace('（原表）','').replace('原表の',''))}<br>${poolText(g)}${g.manual?'':' · レース目標 '+formatTime(g.rowTime)}</small>
 <div class="goal-times"><div>基準<strong>${formatTime(g.seconds)}</strong></div>
 ${[90,80].map(p=>`<div>${p}％<strong>${formatTime(g.targets[p])}</strong></div>`).join('')}</div>
 <div class="goal-actions">${g.manual?'':'<button type="button" data-goal="'+i+'">レース条件を呼び出す</button>'}<button type="button" data-delete="${i}">削除</button></div></article>`).join('');
 $('#goal-list').onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(btn.dataset.goal){
   drawer.open=false;
   window.dispatchEvent(new CustomEvent('pace-note:restore-chart',{detail:list[btn.dataset.goal]}));
  }else if(confirm('この練習目標を削除しますか？')){
   writeGoals(items=>items.filter(g=>g.id!==list[btn.dataset.delete].id),'練習目標を削除しました');
  }
 };
}
function writeGoals(change,message){
 try{
  const next=change(readGoals());
  localStorage.setItem(goalKey,JSON.stringify(next));
  renderGoals(next);
  $('#goal-status').textContent=message;
  return true;
 }catch{
  $('#goal-status').textContent='保存できませんでした。ブラウザーの保存設定や空き容量をご確認ください。';
  return false;
 }
}
try{renderGoals(readGoals());}catch{$('#goal-status').textContent='保存した練習目標を読み込めませんでした。';}
