import './training.mjs?v=gauge-10';
import {speedRows,shortCourse,checkpointSplits,extendedPace,paceLimit} from './training-core.mjs?v=gauge-10';

import {parseTime,formatTime,nearestRow,hasFootContactModel,footContactComparison,strokeNames,sexNames,escapeHTML as esc} from './core.mjs?v=movense-1';
const $=s=>document.querySelector(s);
let data={charts:[],inventory:[]},selection={stroke:'free',distance:100,sex:'male',chartId:null},current=null;
let saved=[];try{saved=JSON.parse(localStorage.getItem('movense-pace-saved')||'[]');if(!Array.isArray(saved))saved=[];}catch{}
const unique=a=>[...new Set(a)];
const strokeLabel=s=>strokeNames[s]||s;
const sexLabel=s=>s==='combined'?'共通':sexNames[s]||s;


const available=()=>data.charts;
const filterCharts=()=>available().filter(c=>c.stroke===selection.stroke&&Number(c.eventDistance)===Number(selection.distance)&&c.sex===selection.sex);
function notify(text){$('#toast').textContent=text;$('#toast').hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').hidden=true,2500);}
function options(select,values,label,currentValue){select.innerHTML=values.map(v=>`<option value="${esc(v)}">${esc(label(v))}</option>`).join('');select.value=values.map(String).includes(String(currentValue))?String(currentValue):String(values[0]??'');return select.value;}



let pool='LCM',turnGain=0.3;
const poolName=course=>course==='SCM'?'短水路（25mプール）':'長水路（50mプール）';
const turnName=n=>n===0?'差なし':Math.abs(n).toFixed(1)+'秒'+(n>0?'速い':'遅い');
for(let n=20;n>=-20;n--)$('#turn-gain').add(new Option(turnName(n/10),String(n/10)));
function selectPool(course,gain){
 pool=course==='SCM'?'SCM':'LCM';
 if(Number.isFinite(gain))turnGain=gain;
 $('#turn-gain').value=String(turnGain);
 $('#turn-settings').hidden=pool!=='SCM';
 for(const b of document.querySelectorAll('[data-pool]'))b.setAttribute('aria-pressed',String(b.dataset.pool===pool));
 if(!$('.workspace').hidden)$('.course-tag strong').textContent=poolName(pool);
}
for(const b of document.querySelectorAll('[data-pool]'))b.onclick=()=>{selectPool(b.dataset.pool);renderResult();};
$('#turn-gain').onchange=e=>{turnGain=Number(e.target.value);renderResult();};
selectPool(pool);
function shortNote(row,d){
 return `<section class="estimate-note"><b>短水路の推定ペース</b>　ターン${d/25-1}回（長水路より${d/50}回多い）
 <p>追加のターンは${Array.from({length:d/50},(_,i)=>25+i*50+'m').join('・')}地点。1回あたり「${turnName(row.gain)}」の設定で、ゴールは ${formatTime(row.raceTime)} にそろえています。</p>
 <details><summary>ターンをどう計算した？</summary>
 <p>長水路の${formatTime(row.reference)}の配分を使い、入力タイムに合わせました。${row.anchor?'収録範囲外のため、'+formatTime(row.anchor)+'との差を、収録表でタイムが伸びた割合に応じて各区間に配分しています。':''}50mごとの折り返しは元の配分に含まれます。</p>
 <p>追加の壁で生じる差を折り返し後の10mに配り、全体のタイムが変わらないよう泳ぐペースを距離に応じて調整します。例として0.3秒速くなる設定なら、100mでは2回分の0.6秒を全体に配り、追加の壁の後で各0.3秒を引きます。</p>
 <p>ターンの効果は計算用の仮定です。壁に触れている時間や長水路記録からの公式換算を示すものではありません。</p></details></section>`;
}
let view='laps',lapRate=100;
function lapSheet(chart,row){
 const d=chart.eventDistance;
 const list=[];
 for(let m=25;m<=d;m+=25){
  const key=row.short?'length'+m:d===50?(m===25?'first25':'second25'):d===100?'q'+m/25:'lap25_'+m;
  let col=chart.columns.find(c=>c.key===key);
  const total=m===d?row.raceTime:row.values['cum'+m];
  if(!col||!Number.isFinite(row.values[key])){
   const prev=m===25?0:row.values['cum'+(m-25)];
   col={key,label:(m-25)+'〜'+m+'m',distance:25,kind:'segment',timing:'checkpoint'};
   current.chart={...current.chart,columns:[...current.chart.columns,col]};
   row.values[key]=Math.round((total-prev)*100)/100;
  }
  const tag=m===d?'ゴール':m%(row.short?25:50)===0?'ターン':'';
  list.push({key,col,total,tag,m});
 }
 current.lapList=list.map(({m,key,total,tag})=>({m,base:row.values[key],total,tag}));
 return `<div class="lap-output" aria-live="polite"></div>`;
}
function scaledLaps(){
 const scale=t=>speedRows(t)[100-lapRate].seconds;
 return current.lapList.map(l=>({...l,seconds:scale(l.base),pass:scale(l.total)}));
}
function updateLaps(){
 const scaled=lapRate!==100;
 const sheet=$('.sheet-view[data-page="laps"]');
 const gauge=$('#lap-speed');
 gauge.value=lapRate;
 gauge.setAttribute('aria-valuetext',lapRate+'%');
 gauge.style.setProperty('--fill',(lapRate-80)*5+'%');
 $('.speed-panel output').textContent=lapRate+'%';
 $('.speed-panel .minus').disabled=lapRate===80;
 $('.speed-panel .plus').disabled=lapRate===100;
 sheet.querySelector('.lap-output').innerHTML=`<table class="data-table pace-grid checkpoints lap-sheet"><thead><tr><th scope="col">区間（m）</th>
 ${scaled?'<th scope="col">基準<br>100%</th>':''}<th scope="col">区間タイム<br>${lapRate}%</th><th scope="col">通過タイム<br>${lapRate}%</th></tr></thead>
 <tbody>${scaledLaps().map(l=>`<tr class="${l.tag?'pace-wall':''}"><td>${l.m-25}–${l.m}${l.tag?`<small>${l.tag}</small>`:''}</td>${scaled?`<td>${mark(l.base)}</td>`:''}<td class="lap-target">${mark(l.seconds)}</td><td>${mark(l.pass)}</td></tr>`).join('')}</tbody></table>
 ${scaled?`<p class="read-guide">各区間の基準タイムを${(lapRate/100).toFixed(2)}で割った目安です。通過タイムは基準の通過時刻から計算するため、丸めで区間の合計とずれることがあります。</p>`:''}`;
}
function speedPanel(onSelect){
 const panel=document.createElement('section');
 panel.className='speed-panel';
 panel.innerHTML=`<label for="lap-speed">目標速度</label>
 <button type="button" class="minus" aria-label="速度を1％下げる">−</button>
 <div class="speed-track"><input id="lap-speed" type="range" min="80" max="100" step="1" value="${lapRate}">
 <div aria-hidden="true"><span>80%</span><span>100%</span></div></div>
 <button type="button" class="plus" aria-label="速度を1％上げる">＋</button>
 <output for="lap-speed"></output>`;
 const gauge=panel.querySelector('input');
 function apply(){
  lapRate=gauge.valueAsNumber;
  onSelect();
  updateLaps();
 }
 gauge.oninput=apply;
 panel.querySelector('.minus').onclick=()=>{gauge.stepDown();apply();};
 panel.querySelector('.plus').onclick=()=>{gauge.stepUp();apply();};
 return panel;
}
function present(chart,row,hero){
 const root=$('#result'),d=chart.eventDistance;
 const move=selector=>root.querySelector(selector);
 const extra=[move('.estimate-note')||move('.lookup-info'),move('.contact-explanation'),move('.timing-note'),move('.detail-table')].filter(Boolean);
 const chunks=[['laps','25mごと',null],['fine',d===200?'通過点':'5m詳細',move('.pace-progress')],['last','ラスト',move('.last-segments')],['push','壁蹴り',move('.push-targets')]].filter(([id,,el])=>id==='laps'||el);
 if(!chunks.some(x=>x[0]===view))view='laps';
 const actions=move('.result-actions');
 const summary=document.createElement('div');
 summary.className='swim-board';
 summary.innerHTML=`<div class="race-kicker"><span>${poolName(chart.course).split('（')[0]} ${row.short?25:50}m</span> ${esc(sexLabel(chart.sex))}　/　${row.estimated?'推定ペース':'レースペース'}</div>
 <h2>${esc(strokeLabel(chart.stroke))} ${d}m</h2>
 <div class="race-clock"><div><small>ペース表の基準タイム</small><b>${mark(row.raceTime)}</b></div></div>
 <div class="board-bottom">${hero.map(c=>`<div><span>${esc(niceLabel(c).split('（')[0])}</span>${goal(c,row.values[c.key])}</div>`).join('')}</div>`;
 const shell=document.createElement('section');shell.className='sheet';
 shell.innerHTML=`<div class="sheet-head"><h3>区間タイム</h3></div><div class="sheet-tabs">${chunks.map(([id,label])=>`<button type="button" data-sheet="${id}">${label}</button>`).join('')}</div>
 <div class="sheet-view" data-page="laps"><p class="read-guide">区間タイムはその25mの時間。通過タイムはスタートからの合計です。</p>${lapSheet(chart,row)}</div>
 `;
 const expand=document.createElement('button');
 expand.type='button';expand.className='icon-button';
 function focusMode(on){
  document.body.classList.toggle('presenting',on);
  expand.textContent=on?'戻る':'拡大';
  expand.setAttribute('aria-pressed',String(on));
 }
 expand.onclick=()=>{focusMode(!document.body.classList.contains('presenting'));window.scrollTo(0,0);};
 focusMode(false);
 actions.prepend(expand);
 shell.querySelector('.sheet-head').append(actions);
 for(const [id,,node] of chunks)if(node){node.dataset.page=id;node.classList.add('sheet-view');shell.append(node);}
 function show(id){
  view=id;
  for(const b of shell.querySelectorAll('[data-sheet]'))b.setAttribute('aria-pressed',String(b.dataset.sheet===id));
  for(const page of shell.querySelectorAll('[data-page]'))page.hidden=page.dataset.page!==id;
 }
 for(const b of shell.querySelectorAll('[data-sheet]'))b.onclick=()=>show(b.dataset.sheet);
 show(view);
 const info=document.createElement('details');info.className='race-info';
 info.innerHTML='<summary>計算方法・計測条件と全タイム</summary>';info.append(...extra);
 const context=document.createElement('div');context.className='race-context';
 context.textContent=[row.short?`ターン${d/25-1}回 · 追加1回 ${turnName(row.gain)}（仮定）`:row.contact?'後半は壁に'+(['free','back'].includes(chart.stroke)?'足':'手')+'がついてから計測':'',row.estimated?(row.short?'長水路から推定':d===100&&!row.contact?'区間別に推定 · 50mは頭部通過':'区間別に推定'):current.match.status==='nearest'?`入力 ${formatTime(current.target)} に最も近い値を使用`:row.both?'2値平均を含む':''].filter(Boolean).join('　/　');
 
 root.replaceChildren(summary,context,speedPanel(()=>show('laps')),shell);
 updateLaps();
 $('#extra-info').replaceChildren(info);

}

function setupControls(){
 const charts=available();

 const allStrokes=unique([...charts.map(c=>c.stroke)]);
 const order=['free','back','breast','fly','im','freestyle','backstroke','breaststroke','butterfly'];allStrokes.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 if(!allStrokes.includes(selection.stroke))selection.stroke=allStrokes[0];
 $('#stroke-options').innerHTML=allStrokes.map(s=>`<button type="button" class="stroke-button" data-stroke="${esc(s)}" aria-pressed="${s===selection.stroke}">${esc(strokeLabel(s))}</button>`).join('');
 $('#stroke-options').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{selection.stroke=b.dataset.stroke;selection.chartId=null;setupControls();updateRange();renderResult();}));
 const distances=unique([...charts.filter(c=>c.stroke===selection.stroke).map(c=>Number(c.eventDistance))]).sort((a,b)=>a-b);
 selection.distance=Number(options($('#event-distance'),distances,d=>`${d}m`,selection.distance));
 const sexes=unique([...charts.filter(c=>c.stroke===selection.stroke&&Number(c.eventDistance)===selection.distance).map(c=>c.sex)]);
 selection.sex=options($('#sex'),sexes,sexLabel,selection.sex);
}
function ranges(){return filterCharts().map(c=>({chart:c,min:c.min,max:c.max})).sort((a,b)=>a.min-b.min);}
function updateRange(){
 const [r]=ranges(),d=selection.distance;
 $('#time-help').innerHTML=r?`入力範囲　${formatTime(r.min)}〜${formatTime(paceLimit(d))}<br>区間タイムは推定値です。秒数または分:秒で入力できます。`:'この条件は未収録です。';
 const examples=$('#pace-examples');
 examples.innerHTML=[60*d/50,75*d/50,paceLimit(d)].map(t=>`<button type="button" data-example="${t}">${t/60>=1&&t%60===0?t/60+'分':formatTime(t)}</button>`).join('');
 for(const b of examples.querySelectorAll('button'))b.onclick=()=>{$('#race-time').value=formatTime(+b.dataset.example);$('#pace-form').requestSubmit();};
}
function chooseChart(target){const matches=filterCharts();if(selection.chartId){const c=matches.find(c=>c.id===selection.chartId);if(c)return c;}
 return matches[0];}
const isTraining=c=>c.kind==='training'||c.group==='push'||/push|feet.?off.?wall/i.test(c.timing||'')||/push/i.test(c.label||'');
const isCumulative=c=>c.kind==='cumulative'&&!isTraining(c);
const timingLabel=c=>c.timing==='short-wall'?'短水路・壁で折り返し':c.timing==='checkpoint'?'通過タイムの差から計算':c.timing==='hand-contact-to-hand'?'ターンの手の接触からゴールまで':c.timing==='foot-contact-to-hand'?'壁に足がついてから、ゴールに手が触れるまで':c.kind==='segment'&&c.timing==='gun-to-head'?'レース中の区間時間':({'gun-to-head':'合図から頭部通過まで','gun-to-feet-at-turn':'合図から壁に足がつくまで','gun-to-hand-at-turn':'合図からターン時の手の接触まで','feet-off-wall-to-head':'壁を離れてから、頭部が通過するまで','feet-off-wall-to-hand':'壁を離れてから、ゴールに手が触れるまで','race-derived':'レース中の区間値','arithmetic-average':'算術平均'}[c.timing]||'計測条件');
function niceLabel(c){if(c.displayLabel)return c.displayLabel;if(c.timing==='foot-contact-to-hand')return '後半50m（壁に足がついてから）';if(c.key==='push50'&&c.timing==='feet-off-wall-to-hand')return '50m（壁を離れてから）';let s=c.label||c.key;const replacements=[[/^1st 50m$/i,'前半50m'],[/^2nd 50m$/i,'後半50m'],[/^1st 25(?:m)?(?: 0-25m)?$/i,'第1区間 · 0〜25m'],[/^2nd 25(?:m)?(?: 25-50m)?$/i,'第2区間 · 25〜50m'],[/^3rd 25(?:m)?(?: 50-75m)?$/i,'第3区間 · 50〜75m'],[/^4th 25(?:m)?(?: 75-100m)?$/i,'第4区間 · 75〜100m'],[/^1st 100m$/i,'前半100m'],[/^2nd 100m$/i,'後半100m'],[/^Time$/i,'基準タイム'],[/^Finish$/i,'最後の区間'],[/^Turn$/i,'ターン区間']];for(const [re,v]of replacements)if(re.test(s))return v;return s.replace(/Last /g,'最後の ').replace(/1st /g,'第1 ').replace(/2nd /g,'第2 ').replace(/3rd /g,'第3 ').replace(/4th /g,'第4 ');}
function basis(row,c){if(row.estimated)return '推定';if(c.timing==='checkpoint')return '区間の目安';if(row.both&&['q2','q3'].includes(c.key))return '差し引き計算';return row.averaged.includes(c.key)?'2値平均':'単独値';}
const mark=formatTime;
function goal(c,t){
 if(c.kind==='metadata'||!Number.isFinite(c.distance)||c.distance<=0)return mark(t);
 return `<span class="pace-number">${mark(t)}</span>`;
}
function table(cols,row,empty=''){
 if(!cols.length)return `<p class="segment-note">${esc(empty)}</p>`;
 return `<table class="data-table pace-grid"><thead><tr><th scope="col">区間・距離</th><th scope="col">タイム</th></tr></thead><tbody>${cols.map(c=>`<tr><td>${esc(niceLabel(c))}<small class="timing-label">${esc(timingLabel(c))} · ${basis(row,c)}</small></td><td>${goal(c,row.values[c.key])}</td></tr>`).join('')}</tbody></table>`;
}
function splitPanel(chart,row){
 const parts=checkpointSplits(row,chart.eventDistance);
 current.parts=parts;
 for(const part of parts){
  const key=part.key;
  row.values[key]=part.seconds;
 }
 current.chart={...current.chart,columns:[...current.chart.columns,...parts]};
 const five=parts.some(p=>p.distance===5);
 return `<section class="segment-section pace-progress"><div class="segment-title"><h3>${five?'5mごとの目安と通過タイム':'区間の目安と通過タイム'}</h3></div>
 <p class="segment-note">「区間」はその区間だけにかける時間、「通過」はスタートからの合計です。計測点がない場所は、次の計測点までをまとめています。</p>
 <table class="data-table pace-grid checkpoints"><thead><tr><th scope="col">区間</th><th scope="col">区間タイム</th><th scope="col">通過タイム</th></tr></thead>
 <tbody>${parts.map(p=>`<tr class="${p.end%(row.short?25:50)===0?'pace-wall':''}"><td>${p.label}</td><td>${goal(p,p.seconds)}</td><td>${mark(p.total)}</td></tr>`).join('')}</tbody></table>
 <p class="segment-note">${row.contact?`50mは壁に${['free','back'].includes(chart.stroke)?'足':'手'}がついた時点です。`:''}区間タイムは通過タイムの差から計算します。一区間で遅れても、次の区間で取り戻せます。タイムは泳ぐ速さの目安で、維持できる限界を示すものではありません。</p></section>`;
}

document.addEventListener('keydown',e=>{
 if(!document.body.classList.contains('presenting')||e.target.matches('input,select'))return;
 if(e.key==='Escape')$('#result .result-actions button').click();
 if(['ArrowRight','ArrowLeft'].includes(e.key)){
  const buttons=[...document.querySelectorAll('[data-sheet]')];
  const idx=buttons.findIndex(b=>b.dataset.sheet===view);
  buttons[(idx+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].click();
 }
});
function empty(message,detail,buttons=''){current=null;$('#extra-info').replaceChildren();$('#result').innerHTML=`<div class="empty-state"><p class="eyebrow">CHART COVERAGE</p><h2>${esc(message)}</h2><p>${esc(detail)}</p>${buttons}</div>`;}
const settings=$('#open-settings');
function updateSettingSummary(){
 const value=parseTime($('#race-time').value);
 $('#setting-time').textContent=value?formatTime(value):'未設定';
}
$('#race-time').addEventListener('input',updateSettingSummary);
settings.onclick=()=>settings.setAttribute('aria-expanded',String(settings.getAttribute('aria-expanded')!=='true'));
function renderResult(){
 document.body.classList.remove('presenting');
 updateSettingSummary();
 const target=parseTime($('#race-time').value);$('#time-error').hidden=true;
 if(target===null){current=null;$('#extra-info').replaceChildren();$('#result').innerHTML='<div class="empty-state"><h2>入力したタイムを確認してください</h2><p>数字を直してから、もう一度調べられます。</p></div>';$('#time-error').textContent='タイムを「60.00」または「1:00.00」の形で入力してください。';$('#time-error').hidden=false;$('#race-time').setAttribute('aria-invalid','true');return;}
 $('#race-time').removeAttribute('aria-invalid');let chart=chooseChart(target);
 if(!chart){empty('この条件のタイムがありません。','別の種目を選んでください。');return;}
 const estimate=extendedPace(chart,target);
 let match={status:estimate?'estimated':'out-of-range',row:estimate,delta:0};
 if(match.status==='out-of-range'){const r=ranges();empty('このタイムは、範囲外です。',`入力 ${formatTime(target)} ／ 入力範囲 ${formatTime(r[0].min)}〜${formatTime(paceLimit(chart.eventDistance))}。`,`<div class="range-links">${r.slice(0,3).map(x=>`<button type="button" data-range-time="${x.min}">${formatTime(x.min)} の例を見る</button>`).join('')}</div>`);$('#result').querySelectorAll('[data-range-time]').forEach(b=>b.addEventListener('click',()=>{$('#race-time').value=formatTime(Number(b.dataset.rangeTime));selection.chartId=null;renderResult();}));return;}
 if(match.status==='missing'){empty('確認済みの数値がありません。','入力を確認してください。');return;}
 match.row={...match.row,values:{...match.row.values}};let row=match.row;let columns=chart.columns.filter(c=>Number.isFinite(row.values[c.key])).map(c=>!row.contact&&c.key.startsWith('head_')?{...c,original:c.key,key:c.key.slice(5)}:c);
 if(!row.contact&&columns.some(c=>c.original)){
  for(const c of columns)if(c.original)row.values[c.key]=row.values[c.original];
  chart={...chart,columns};
 }
 if(pool==='SCM'){
  const sc=shortCourse(row,chart.eventDistance,target,turnGain);
  if(!sc){empty('ターンの設定を調整してください。','1回あたりの差を小さくしてください。');return;}
  sc.row.reference=row.raceTime;sc.row.anchor=row.anchor;
  row=match.row=sc.row;columns=sc.columns;
  chart={...chart,columns,course:'SCM'};
 }
 current={chart,match,target,selection:{...selection}};
 const cumulative=columns.filter(isCumulative),training=columns.filter(isTraining),segments=columns.filter(c=>c.kind==='segment'&&!isTraining(c));
 let hero=Number(chart.eventDistance)===100?segments.filter(c=>['first50','second50'].includes(c.key)):[];
 if(row.short)hero=segments.filter(c=>['front','back'].includes(c.key));
 if(hero.length<2&&Number(chart.eventDistance)===200)hero=segments.filter(c=>['fes100','bes100','first100','second100'].includes(c.key));
 if(!hero.length)hero=cumulative.filter(c=>/^(15|25|50)m(?:\s|$)/i.test(c.label||'')).slice(0,3);
 if(!hero.length)hero=cumulative.slice(0,3);if(!hero.length)hero=segments.slice(0,3);
 const contact=row.contact?footContactComparison(chart,row):null;
 const lastSegments=segments.filter(c=>/^last\d+$/.test(c.key)).sort((a,b)=>Number(b.key.slice(4))-Number(a.key.slice(4))).map(c=>({...c,displayLabel:`最後の${Number(c.key.slice(4))}m（${Number(chart.eventDistance)-Number(c.key.slice(4))}〜${chart.eventDistance}m）`}));const timingText=cumulative.every(c=>c.timing==='gun-to-head')?'合図から頭部通過まで':'計測条件';
 $('#result').innerHTML=`<div class="result-heading"><div><p class="result-kicker">YOUR PACE GUIDE</p><h2>${esc(strokeLabel(chart.stroke))} ${chart.eventDistance}m<span class="result-meta"> · ${esc(sexLabel(chart.sex))}</span></h2><p class="result-meta">目標レースタイム <strong>${formatTime(target)}</strong> ／ ${poolName(chart.course)}</p></div><div class="result-actions"><button class="icon-button" id="save-result" type="button">＋ 保存</button><button class="icon-button" id="copy-result" type="button">コピー</button></div></div>
 ${row.short?shortNote(row,chart.eventDistance):row.estimated?`<section class="estimate-note"><b>推定ペース</b>　${chart.eventDistance}mを${formatTime(target)}で泳ぐ場合
 <p>イーブンなら25mあたり ${formatTime(target*25/chart.eventDistance)}、50mあたり ${formatTime(target*50/chart.eventDistance)}。下の表はスタートや後半のペース配分を反映した目安です。</p>
 <details><summary>推定方法を見る</summary><p>泳法・距離・男女区分ごとに、入力タイムから各地点の通過時間を一次式で推定します。長いタイムでは各区間の増加傾向に応じて追加の秒数を配分します。</p><p>通過タイムを0.01秒単位に丸め、隣り合う地点の差を区間タイムとします。マスターズの実測平均や個人の限界を示すものではありません。実際の泳ぎに合わせて調整してください。</p></details></section>`:`<div class="lookup-info ${match.status==='nearest'?'nearest':''}"><span class="badge">${row.both?'2値平均あり':'単独値'}</span><p>${match.status==='exact'?'':`入力に最も近い ${formatTime(row.raceTime)} を使用（差 ${match.delta>=0?'+':'−'}${Math.abs(match.delta).toFixed(2)}秒）。`}${row.both?`同じ条件の数値を等しく平均しました。${chart.eventDistance===100?'男女別の値と男女共通の値を使用。ターンの接触と頭部通過は別々に表示します。':''}条件が異なる区間は単独値です。丸めや計測条件により、各区間の合計と通過タイムには差が出ることがあります。`:'この条件で比較できる値は1つです。'}</p></div>`}

 ${splitPanel(chart,row)}
 ${contact?`<section class="contact-explanation" aria-label="0.4秒の差の説明"><h3>後半50mは、計り始める瞬間が違います</h3><p><strong>${formatTime(contact.race)}秒：壁に足がついてから</strong>、ゴールに手が触れるまで。</p><p><strong>${formatTime(contact.push)}秒：壁を離れてから</strong>、ゴールに手が触れるまで。</p><p class="contact-equation">${formatTime(contact.race)} − 0.40 ＝ ${formatTime(contact.push)}秒</p><p>この計算では、ターンで足が壁についている時間を<strong>0.4秒</strong>と設定しています。上の値はその時間を含み、下の練習用の値は含みません。個人の接触時間を実測した値ではありません。</p></section>`:''}
 <p class="timing-note"><strong>表記：60.00＝60秒、1:00.00＝1分00秒。</strong><br>計測条件を保っています。 レースの通過と、壁を蹴って泳ぐ練習のタイムは別の値です。計測方法による秒数の補正は自動で加えていません。</p>
 ${lastSegments.length||Number(chart.eventDistance)===100?`<section class="segment-section last-segments" aria-label="ゴールから逆算した最後の区間"><div class="segment-title"><h3>ゴールから逆算した最後の区間</h3><span>ゴールまで</span></div><p class="segment-note">ゴールはすべて${chart.eventDistance}m地点です。ゴールから戻って、どこから計り始めるかが変わります。例えば最後の15mは、${Number(chart.eventDistance)-15}m地点からゴールまでの時間です。</p>${table(lastSegments,row,'この条件の終盤タイムはありません。')}<p class="segment-note"><strong>同じ泳ぎの終盤を、違う長さで切り取った数字です。</strong>区間は重なっているので、順番に泳ぐメニューや、足し合わせるタイムではありません。</p></section>`:''}
 ${training.length?`<section class="segment-section push-targets"><div class="segment-title"><h3>壁を離れてからの練習目標タイム</h3><span>壁を蹴ってスタート</span></div><p class="segment-note">ターンで足が壁を離れた瞬間から計ります。15mなら、壁を離れて15m先まで進む時間です。上の「最後の15m」とは、計る場所もスタートの条件も異なります。</p>${table(training.slice(0,8),row)}<p class="segment-note">壁離れから頭部通過までの値です。50mは壁離れから手のタッチまで。レースの累積通過とは区別してください。</p>${training.length>8?`<details class="detail-table"><summary>練習ターゲットをすべて見る（${training.length}項目）</summary>${table(training,row)}</details>`:''}</section>`:''}
 <details class="detail-table"><summary>レースの通過・区間をすべて見る</summary>${cumulative.length?`<div class="segment-title"><h3>スタートからの累積通過</h3><span>${esc(timingText)}</span></div>${table(cumulative,row)}`:''}${segments.length?`<div class="segment-title"><h3>各区間にかかる時間</h3></div>${table(segments,row)}`:''}</details>

 `;
 present(chart,row,hero);
 $('#save-result').addEventListener('click',saveCurrent);$('#copy-result').addEventListener('click',copyCurrent);
}
function saveCurrent(){if(!current)return;const item={course:pool,gain:pool==='SCM'?turnGain:null,stroke:selection.stroke,distance:selection.distance,sex:selection.sex,time:$('#race-time').value,lapRate,chartId:current.chart.id};saved=saved.filter(s=>JSON.stringify(s)!==JSON.stringify(item));saved.unshift(item);saved=saved.slice(0,12);try{localStorage.setItem('movense-pace-saved',JSON.stringify(saved));notify('この端末に条件を保存しました');}catch{notify('このブラウザーでは保存できませんでした');}renderSaved();}
function renderSaved(){$('#saved-count').textContent=saved.length;$('#saved-list').innerHTML=saved.length?saved.map((s,i)=>`<div class="saved-item"><button type="button" data-save-index="${i}">${esc(strokeLabel(s.stroke))} ${s.distance}m · ${esc(s.time)} · ${Number(s.lapRate)||100}%<br><small>${esc(sexLabel(s.sex))} · ${poolName(s.course)}${s.course==='SCM'?' · '+turnName(s.gain):''}</small></button><button type="button" class="remove-save" data-remove-index="${i}" aria-label="保存条件を削除">×</button></div>`).join(''):'<p class="help">気になる条件を、この端末に保存できます。</p>';$('#saved-list').querySelectorAll('[data-save-index]').forEach(b=>b.onclick=()=>{const s=saved[Number(b.dataset.saveIndex)];lapRate=Number.isInteger(s.lapRate)&&s.lapRate>=80&&s.lapRate<=100?s.lapRate:100;selectPool(s.course,s.gain);selection={...selection,stroke:s.stroke,distance:s.distance,sex:s.sex,chartId:s.chartId};$('#race-time').value=s.time;setupControls();updateRange();renderResult();});$('#saved-list').querySelectorAll('[data-remove-index]').forEach(b=>b.onclick=()=>{saved.splice(Number(b.dataset.removeIndex),1);try{localStorage.setItem('movense-pace-saved',JSON.stringify(saved));}catch{}renderSaved();});}
async function copyCurrent(){if(!current)return;const {chart,match,target}=current;const lines=['PACE NOTE',`${strokeLabel(chart.stroke)} ${chart.eventDistance}m / ${sexLabel(chart.sex)} / ${poolName(chart.course)}`,`入力目標 ${formatTime(target)} / 採用タイム ${formatTime(match.row.raceTime)}`,...(match.row.short?[`短水路推定・ターン${chart.eventDistance/25-1}回・追加1回 ${turnName(match.row.gain)}`]:match.row.estimated?[`区間ごとの計算式による推定ペース`]:[]),`25mごと（速度${lapRate}%）`,...scaledLaps().map(l=>`${l.m-25}–${l.m}m 区間 ${mark(l.seconds)} / 通過 ${mark(l.pass)}`),'以下は基準速度（100%）',...current.parts.map(p=>`${p.label} 区間 ${formatTime(p.seconds)} / 通過 ${formatTime(p.total)}`),...chart.columns.filter(c=>c.timing!=='checkpoint'&&Number.isFinite(match.row.values[c.key])).map(c=>`${isTraining(c)?'練習（壁離れ）':isCumulative(c)?'累積通過':'区間'} ${niceLabel(c)}: ${formatTime(match.row.values[c.key])}（${timingLabel(c)} · ${basis(match.row,c)}）`),...(footContactComparison(chart,match.row)?['後半50mは壁に足がついてから。練習用50mは壁を離れてから。足の接触時間設定0.4秒の差。個人の実測値ではありません。']:[]),'計測補正: 自動適用なし','各タイムは練習の目安です。'];try{await navigator.clipboard.writeText(lines.join('\n'));notify('タイムをコピーしました');}catch{notify('コピーできませんでした。表示されているタイムを選択してください。');}}

$('#pace-form').addEventListener('submit',e=>{e.preventDefault();selection.chartId=null;renderResult();if(current)settings.setAttribute('aria-expanded','false');if(current&&innerWidth<721)$('#result').scrollIntoView({behavior:'smooth',block:'start'});});$('#race-time').addEventListener('input',()=>{current=null;$('#extra-info').replaceChildren();$('#result').innerHTML='<div class="empty-state"><p class="eyebrow">READY WHEN YOU ARE</p><h2>タイムを変更しました</h2><p>「ペースを調べる」で結果を更新してください。</p></div>';});$('#event-distance').addEventListener('change',e=>{selection.distance=Number(e.target.value);selection.chartId=null;setupControls();updateRange();renderResult();});$('#sex').addEventListener('change',e=>{selection.sex=e.target.value;selection.chartId=null;updateRange();renderResult();});
window.addEventListener('pace-note:restore-chart',e=>{
 const {chartId,inputTarget}=e.detail;
 const chart=data.charts.find(c=>c.id===chartId)||data.charts.find(c=>c.stroke===e.detail.stroke&&c.eventDistance===Number(chartId.split('-').find(x=>['50','100','200'].includes(x)))&&c.sex===(chartId.includes('female')||chartId.includes('womens')?'female':'male'));
 if(!chart)return;
 selectPool(e.detail.course,e.detail.gain);
 selection={stroke:chart.stroke,distance:chart.eventDistance,sex:chart.sex,chartId};
 $('#race-time').value=formatTime(inputTarget);
 setupControls();updateRange();renderResult();
});
async function init(){try{const response=await fetch('./models.json');if(!response.ok)throw Error();data=await response.json();
 setupControls();updateRange();renderSaved();$('#loading').hidden=true;renderResult();}
 catch(e){$('#loading').hidden=true;empty('数値データを読み込めませんでした。','サーバーからこのページを開き直してください。読み込み中の場合は、少し待って更新してください。');console.error(e);}}
init();

