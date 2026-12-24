const state=document.querySelector('#offline-state');
const install=document.querySelector('#install');
const help=document.querySelector('#install-help');
document.querySelector('#local-only').hidden=!['localhost','127.0.0.1','[::1]'].includes(location.hostname);
let promptEvent;
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();promptEvent=event;install.hidden=false;
});
install.onclick=async()=>{
 const request=promptEvent;promptEvent=null;install.hidden=true;
 try{await request.prompt();await request.userChoice;}catch{help.open=true;}
};
window.addEventListener('appinstalled',()=>{install.hidden=true;help.open=false;promptEvent=null;});
function status(ready){
 state.classList.toggle('ready',ready);
 state.textContent=ready?(navigator.onLine?'オフライン利用可':'オフラインで利用中'):'オフライン未準備';
}
async function check(){
 try{
  if(!isSecureContext||!('serviceWorker' in navigator))return status(false);
  const timeout=setTimeout(()=>status(false),15000);
  await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
  const reg=await navigator.serviceWorker.ready;
  const channel=new MessageChannel();
  channel.port1.onmessage=event=>{
   clearTimeout(timeout);status(event.data===true);channel.port1.close();
  };
  reg.active.postMessage('offline-check',[channel.port2]);
 }catch{status(false);}
}
window.addEventListener('online',check);
window.addEventListener('offline',()=>status(state.classList.contains('ready')));
check();
