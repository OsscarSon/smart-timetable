// 通知（网页版）：页面开着时，到提醒时间会弹出系统通知、页面顶部横幅并播放提示音；后台推送要装成手机 App（见 native.js）。
var swReg=null;
if('serviceWorker' in navigator&&!window.Capacitor&&location.protocol!=='file:'){
  navigator.serviceWorker.register('sw.js').then(function(r){swReg=r}).catch(function(){})}

// ---- Web Audio 合成提示音引擎（零外部音频文件，完全离线可用）----
var _audioCtx=null;
function _getAudioCtx(){
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  if(!_audioCtx)_audioCtx=new AC();
  if(_audioCtx.state==='suspended'&&_audioCtx.resume){
    try{_audioCtx.resume().catch(function(){})}catch(e){}
  }
  return _audioCtx;
}
function _unlockAudio(){
  try{
    var ctx=_getAudioCtx();
    if(ctx&&ctx.state==='running'){
      document.removeEventListener('pointerdown',_unlockAudio);
      document.removeEventListener('keydown',_unlockAudio);
    }
  }catch(e){}
}
document.addEventListener('pointerdown',_unlockAudio,{passive:true});
document.addEventListener('keydown',_unlockAudio,{passive:true});

function _playNote(ctx,freq,start,dur,gainPeak,type){
  var osc=ctx.createOscillator();
  var gain=ctx.createGain();
  osc.type=type||'sine';
  osc.frequency.setValueAtTime(freq,start);
  gain.gain.setValueAtTime(0.0001,start);
  gain.gain.linearRampToValueAtTime(gainPeak,start+0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001,start+dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start+dur+0.03);
}

window.playTransitionSound=function(kind,toneOverride,forcePreview){
  var mode=(typeof SET!=='undefined'&&SET.snd)||'sound';
  if(!forcePreview&&(mode==='quiet'||mode==='vib')){
    if(mode==='vib'){
      try{if(navigator.vibrate)navigator.vibrate([200,100,200])}catch(e){}
    }
    return;
  }
  var tone=toneOverride||(typeof SET!=='undefined'&&SET.swTone)||'chime';
  try{
    var ctx=_getAudioCtx();
    if(!ctx)return;
    var now=ctx.currentTime+0.01;
    if(tone==='bell'){
      var strikes=kind==='switch'?2:1;
      for(var s=0;s<strikes;s++){
        var t=now+s*0.38;
        _playNote(ctx,880,t,0.75,0.16,'sine');
        _playNote(ctx,1320,t,0.52,0.06,'sine');
      }
    }else if(tone==='beep'){
      var notes=kind==='switch'?[660,880,660]:(kind==='end'?[880,660]:[660,880]);
      notes.forEach(function(f,i){
        _playNote(ctx,f,now+i*0.16,0.13,0.12,'triangle');
      });
    }else{
      // chime：温暖清脆的渐进提示音
      var seq;
      if(kind==='switch')seq=[523.25,659.25,783.99,1046.5];
      else if(kind==='end')seq=[783.99,659.25,523.25];
      else seq=[659.25,783.99];
      seq.forEach(function(f,i){
        var step=kind==='switch'?0.14:0.17;
        _playNote(ctx,f,now+i*step,i===seq.length-1?0.55:0.32,0.15,i%2===0?'sine':'triangle');
      });
    }
  }catch(e){}
};

// ---- 页面内顶部提醒横幅（#sw-banner）----
var _swBannerTm=null;
function _hideSwitchBanner(){
  var box=document.getElementById('sw-banner');
  if(!box)return;
  box.classList.remove('show');
  box.hidden=true;
  if(_swBannerTm){clearTimeout(_swBannerTm);_swBannerTm=null}
}
window.showSwitchBanner=function(title,body,kind){
  var box=document.getElementById('sw-banner');
  if(!box)return;
  if(_swBannerTm){clearTimeout(_swBannerTm);_swBannerTm=null}
  box.setAttribute('data-kind',kind||'switch');
  box.innerHTML='';
  var content=document.createElement('div');
  content.className='sw-banner-c';
  var tEl=document.createElement('div');
  tEl.className='sw-banner-t';
  tEl.textContent=window.tr?window.tr(title||''):(title||'');
  content.appendChild(tEl);
  if(body){
    var bEl=document.createElement('div');
    bEl.className='sw-banner-b';
    bEl.textContent=window.tr?window.tr(body):body;
    content.appendChild(bEl);
  }
  var closeBtn=document.createElement('button');
  closeBtn.type='button';
  closeBtn.className='sw-banner-x';
  closeBtn.setAttribute('aria-label','关闭提醒');
  closeBtn.textContent='×';
  closeBtn.onclick=_hideSwitchBanner;
  box.appendChild(content);
  box.appendChild(closeBtn);
  box.hidden=false;
  void box.offsetWidth;
  box.classList.add('show');
  _swBannerTm=setTimeout(_hideSwitchBanner,15000);
};

// ---- 设置页按钮 & 系统通知 ----
var ntb=document.getElementById('ntf'),
    ntm=document.getElementById('ntmsg'),
    ntt=document.getElementById('ntt'),
    ntsw=document.getElementById('ntsw');

function ntState(){
  if(window.IS_NATIVE)return;
  if(!('Notification' in window)){
    if(ntb)ntb.disabled=true;
    if(ntt)ntt.disabled=true;
    if(ntm)ntm.textContent='这个浏览器不支持系统通知，但页面打开时仍会显示顶部提醒并播放提示音。装成手机 App 后会用系统通知。';
    return;
  }
  var p=Notification.permission;
  if(ntb){
    ntb.textContent=p==='granted'?'🔔 通知已开启':p==='denied'?'🔕 通知被浏览器禁用':'🔔 开启通知';
    ntb.disabled=p!=='default';
  }
  if(ntt)ntt.disabled=p!=='granted';
  if(p==='denied'&&ntm)ntm.textContent='通知被禁用了：请在浏览器地址栏左边的站点设置里改成“允许”。';
}

function notify(t,b){
  if(window.IS_NATIVE)return;                // 手机 App 里由 native.js 用系统通知处理
  if(!('Notification' in window)||Notification.permission!=='granted')return;
  var tt=window.tr?window.tr(t):t,bb=window.tr?window.tr(b):b;
  var sndMode=(typeof SET!=='undefined'&&SET.snd)||'sound';
  var o={body:bb,tag:tt+bb,icon:'icons/icon-192.png',badge:'icons/icon-192.png'};
  if(sndMode==='quiet')o.silent=true;else o.vibrate=sndMode==='vib'?[250,120,250]:[120,60,120];
  if(swReg&&swReg.showNotification)swReg.showNotification(tt,o);
  else{try{new Notification(tt,o)}catch(e){}}
}

if(ntb)ntb.onclick=function(){
  if(!('Notification' in window)||window.IS_NATIVE)return;
  Notification.requestPermission().then(ntState);
};
if(ntt)ntt.onclick=function(){
  if(window.IS_NATIVE&&window.NATIVE_NOTIF){NATIVE_NOTIF.test();return}
  var title='Mochi 🐱',body='这是一条测试通知';
  window.playTransitionSound('lead');
  window.showSwitchBanner(title,body,'lead');
  notify(title,body);
};
if(ntsw)ntsw.onclick=function(){
  var tone=(typeof SET!=='undefined'&&SET.swTone)||'chime';
  window.playTransitionSound('switch',tone,true);
  window.showSwitchBanner('🔔 时间到了！切换下一个活动','「高等数学」已结束 → 现在开始「小组讨论」（试听示例）','switch');
};

// ---- 轮询触发提醒（每 5 秒检查一次，防止刷新页面 45 秒内重复弹出）----
var SENT_KEY='mochi-sent-alarms';
var sent={};
try{
  var rawSent=sessionStorage.getItem(SENT_KEY);
  if(rawSent){
    var parsed=JSON.parse(rawSent);
    if(parsed&&typeof parsed==='object')sent=parsed;
  }
}catch(e){}

function _saveSent(){
  try{sessionStorage.setItem(SENT_KEY,JSON.stringify(sent))}catch(e){}
}

function tick(){
  if(window.IS_NATIVE||typeof buildAlarms!=='function')return;
  var now=Date.now(),dirty=false;
  buildAlarms(2).forEach(function(a){
    var k=a.ts+'|'+a.title+'|'+a.body;
    if(a.ts<=now&&a.ts>now-45000&&!sent[k]){
      sent[k]=now;
      dirty=true;
      window.playTransitionSound(a.kind);
      window.showSwitchBanner(a.title,a.body,a.kind);
      notify(a.title,a.body);
    }
  });
  // 清理 1 小时前的旧键，避免内存膨胀
  Object.keys(sent).forEach(function(k){
    if(now-(+sent[k]||0)>3600000){delete sent[k];dirty=true}
  });
  if(dirty)_saveSent();
}

setInterval(tick,5000);
ntState();
