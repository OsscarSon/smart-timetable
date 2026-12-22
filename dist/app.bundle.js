/* === js/sync.js === */
// 账号 + 云同步（Supabase）。做法：本机 localStorage 里每个 mochi-* 键是一行，按“最后修改者赢”同步。
// 附件文件放 Supabase Storage（bucket: hw-files），附件清单跟着作业数据一起同步。
// 没填 js/config.js 或没加载到 supabase 库时，整个模块安静地不工作。
(function(){
  var C=window.MOCHI_CFG||{},H=window.MOCHI_HOOK,SB=null,USER=null,ST={state:'off',msg:''};
  var MK='mochi-sync-meta',UK='mochi-sync-uid',RK='mochi-sync-rm';
  var META={},pushing=false,syncing=false,timer=null,subs=[],changedPending=false;
  try{META=JSON.parse(localStorage.getItem(MK)||'{}')||{}}catch(e){META={}}
  function saveMeta(){try{H.raw.set(MK,JSON.stringify(META))}catch(e){}}
  function syncKey(k){return k.indexOf('mochi-')===0&&k.indexOf('mochi-sync')!==0}
  function emit(){subs.forEach(function(f){try{f(ST)}catch(e){}})}
  function setSt(s,m){ST.state=s;ST.msg=m||'';emit()}
  function hhmm(){var n=new Date();return pad2(n.getHours())+':'+pad2(n.getMinutes())}
  function emsg(e){return String((e&&e.message)||e).slice(0,120)}

  // META[k] = {t:最后修改时间(ms)，b:上次和云端对上时云端的版本时间，q:修改计数，p:1=还没推到云端，d:1=已删除}
  function touch(k,del){
    if(!syncKey(k))return;
    var m=META[k]||{q:0};m.t=Date.now();m.q=(m.q||0)+1;m.p=1;m.d=del?1:0;META[k]=m;saveMeta();
    if(USER)later(1500)}
  if(H)H.on(touch);
  // 防抖后上传
  function later(ms){clearTimeout(timer);timer=setTimeout(push,ms)}
  function localKeys(){var o=[];for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(syncKey(k))o.push(k)}return o}

  async function push(){
    if(!USER||pushing)return;
    var keys=Object.keys(META).filter(function(k){return META[k].p&&syncKey(k)});
    if(!keys.length)return;
    pushing=true;var ok=false;
    try{
      var snap={},rows=keys.map(function(k){
        snap[k]=META[k].q;var v=localStorage.getItem(k),del=!!META[k].d||v===null;
        return {user_id:USER.id,key:k,value:del?null:v,deleted:del}});
      var r=await SB.from('user_data').upsert(rows,{onConflict:'user_id,key'}).select('key,updated_at');
      if(r.error)throw r.error;
      (r.data||[]).forEach(function(row){var m=META[row.key];if(m&&m.q===snap[row.key]){m.p=0;m.t=Date.parse(row.updated_at);m.b=m.t}});
      saveMeta();ok=true;setSt('ok','已同步 '+hhmm());
    }catch(e){setSt('err','同步失败：'+emsg(e))}
    pushing=false;
    if(ok&&Object.keys(META).some(function(k){return META[k].p&&syncKey(k)}))later(3000);
  }

  function apply(row){
    if(row.deleted||row.value===null)H.raw.del(row.key);else H.raw.set(row.key,row.value);
    META[row.key]={t:Date.parse(row.updated_at),b:Date.parse(row.updated_at),q:(META[row.key]&&META[row.key].q)||0,p:0,d:row.deleted?1:0};
  }
  function label(k){      // 冲突提示里给人看的名字
    var m=k.match(/^mochi-wk:[^:]+:(-?\d+)$/);
    if(m){try{var x=dnDate(wsDn(+m[1]));return x.m+'/'+x.d+' 那一周的安排'}catch(e){return '某一周的安排'}}
    var t=k.replace(/^mochi-/,'').replace(/-t[a-z0-9]+$/,'');
    return ({hw:'任务与作业',fx:'固定课程',rp:'重复活动',rm:'提醒',set:'设置',tts:'课表列表',dn:'完成记录',hol:'假期'})[t]||k}
  async function pull(){
    var r=await SB.from('user_data').select('key,value,deleted,updated_at');
    if(r.error)throw r.error;
    var rem={};(r.data||[]).forEach(function(row){if(syncKey(row.key))rem[row.key]=row});
    var first=localStorage.getItem(UK)!==USER.id,useRemote=true,changed=0,taken={};
    if(first&&localKeys().some(function(k){return rem[k]&&!rem[k].deleted})){
      useRemote=await askConfirm('云端已经有这个账号的数据了。\n选择要保留的版本：',{title:'发现云端数据',okText:'用云端覆盖本机',cancelText:'用本机覆盖云端'});
    }
    var conflicts=[];
    Object.keys(rem).forEach(function(k){
      var row=rem[k],m=META[k],rt=Date.parse(row.updated_at),cur=localStorage.getItem(k),rv=row.deleted?null:row.value,take;
      if(first)take=useRemote||cur===null;            // 第一次登录：按上面的选择；本机没有的一律拿下来
      else if(!m)take=true;
      else{
        var rch=m.b!=null?rt>m.b:rt>m.t;              // 云端自从我们上次对齐后有没有被别的设备改过
        if(m.p){                                      // 本机也有还没推上去的改动
          if(!rch)take=false;
          else if(rv===cur)take=true;                 // 两边内容其实一样
          else if(/^mochi-dn/.test(k)&&rv!==null&&cur!==null){   // 完成记录：只增不冲突，合并
            try{var mg=Object.assign({},JSON.parse(rv),JSON.parse(cur));H.raw.set(k,JSON.stringify(mg));
              META[k]={t:Date.now(),b:rt,q:(m.q||0)+1,p:1,d:0};taken[k]=1;changed++}catch(e){conflicts.push(k)}
            return}
          else{conflicts.push(k);return}              // 真冲突：稍后统一问一次
        }else take=rch;
      }
      if(!take)return;
      taken[k]=1;if(cur!==rv)changed++;
      apply(row)});
    if(conflicts.length){
      var nm={};conflicts.forEach(function(k){nm[label(k)]=1});
      var useR=await askConfirm('有 '+conflicts.length+' 项数据在这台设备和云端都被改过了：\n'+Object.keys(nm).slice(0,8).join('、')+'\n请选择要保留的版本：',{title:'同步冲突',okText:'用云端版本',cancelText:'保留本机版本'});
      conflicts.forEach(function(k){
        if(useR){taken[k]=1;changed++;apply(rem[k])}
        else META[k]={t:Date.now(),b:Date.parse(rem[k].updated_at),q:((META[k]&&META[k].q)||0)+1,p:1,d:0}})}
    localKeys().forEach(function(k){                  // 本机有、云端没有 / 本机更新的，标记要上传
      var m=META[k];
      if(!rem[k]){if(!m||!m.p)META[k]={t:Date.now(),q:((m&&m.q)||0)+1,p:1,d:0};return}
      if(taken[k])return;
      if(first&&!useRemote)META[k]={t:Date.now(),q:((m&&m.q)||0)+1,p:1,d:0}});
    H.raw.set(UK,USER.id);saveMeta();
    return changed;
  }
  async function syncNow(){
    if(!USER||syncing)return;syncing=true;setSt('busy','同步中…');
    try{
      var n=await pull();await push();
      if(window.fileFlush)window.fileFlush();
      if(n){changedPending=true;maybeReload()}
    }catch(e){setSt('err','同步失败：'+emsg(e))}
    syncing=false;
  }
  function maybeReload(){
    if(!changedPending)return;
    if(document.querySelector('.mask.show')){setSt('ok','云端有新数据，关掉窗口后点“立即同步”刷新');return}
    changedPending=false;location.reload();
  }

  // ---- 附件文件：Supabase Storage ----
  function bk(){return SB.storage.from('hw-files')}
  function rmQ(){try{return JSON.parse(localStorage.getItem(RK)||'[]')}catch(e){return []}}
  function rmSave(l){try{H.raw.set(RK,JSON.stringify(l))}catch(e){}}

  window.cloud={
    ready:function(){return !!SB},
    user:function(){return USER},
    state:function(){return ST},
    on:function(f){subs.push(f)},
    syncNow:syncNow,
    token:async function(){if(!SB)return '';try{var r=await SB.auth.getSession();return (r.data&&r.data.session&&r.data.session.access_token)||''}catch(e){return ''}},
    signIn:async function(email,pw){var r=await SB.auth.signInWithPassword({email:email,password:pw});if(r.error)throw r.error;return r.data},
    signInGoogle:async function(){var r=await SB.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});if(r.error)throw r.error;return r.data},
    signUp:async function(email,pw){var r=await SB.auth.signUp({email:email,password:pw});if(r.error)throw r.error;return r.data},
    signOut:async function(clear){
      await SB.auth.signOut();USER=null;H.raw.del(UK);META={};H.raw.del(MK);
      if(clear){var ks=[];for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k.indexOf('mochi-')===0)ks.push(k)}
        ks.forEach(function(k){H.raw.del(k)});try{indexedDB.deleteDatabase('mochi-files')}catch(e){}}
      setSt('out');
    },
    upload:async function(id,blob){var r=await bk().upload(USER.id+'/'+id,blob,{upsert:true,contentType:blob.type||'application/octet-stream'});if(r.error)throw r.error;return true},
    download:async function(id){var r=await bk().download(USER.id+'/'+id);if(r.error)throw r.error;return r.data},
    delFile:function(id){var l=rmQ();if(l.indexOf(id)<0){l.push(id);rmSave(l)}if(USER)this.flushRm()},
    flushRm:async function(){
      var l=rmQ();if(!l.length||!USER)return;
      try{var r=await bk().remove(l.map(function(i){return USER.id+'/'+i}));if(!r.error)rmSave([])}catch(e){}}
  };

  if(!C.supabaseUrl||!C.supabaseKey){setSt('off','未配置（填 js/config.js）');return}
  if(!window.supabase||!window.supabase.createClient){setSt('off','没加载到 supabase 库（检查网络）');return}
  // 容错：网址只取 “https://xxxx.supabase.co” 这一段（有人会把 Data API 页里带 /rest/v1/ 的地址整条贴进来，
  // 那样 Google 登录会跳到 supabase.co/rest/v1/... 并报 “No API key found in request”）；key 去掉前后空格 / 引号
  var SBU=String(C.supabaseUrl).trim(),SBK=String(C.supabaseKey).trim().replace(/^['"]|['"]$/g,'');
  try{SBU=new URL(SBU).origin}catch(e){}
  SB=window.supabase.createClient(SBU,SBK);
  SB.auth.getSession().then(function(r){
    USER=(r.data&&r.data.session&&r.data.session.user)||null;
    if(USER)syncNow();else setSt('out')});
  SB.auth.onAuthStateChange(function(ev,sess){
    setTimeout(function(){                           // 官方建议：别在回调里直接 await supabase 调用
      var u=(sess&&sess.user)||null,was=USER;USER=u;
      if(u&&(!was||was.id!==u.id))syncNow();
      if(!u&&ev==='SIGNED_OUT')setSt('out');else emit()},0)});
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&USER)syncNow()});
  window.addEventListener('online',function(){if(USER)syncNow()});
  setInterval(function(){if(USER&&!document.hidden)syncNow()},5*60*1000);
})();

;
/* === js/api.js === */
// 调后端 /api/*：带上 Supabase 登录令牌（后端要求登录才能用云端 AI），统一错误提示。
async function apiPost(path, body, ms) {
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, ms || 45000);
  try {
    var h = { 'Content-Type': 'application/json' },
        tok = window.cloud && cloud.token ? await cloud.token() : '';
    if (tok) h.Authorization = 'Bearer ' + tok;
    var r = await fetch(((window.MOCHI_CFG && MOCHI_CFG.apiBase) || '') + path, {
      method: 'POST',
      headers: h,
      body: JSON.stringify(Object.assign({ lang: window.LANG || 'zh' }, body)),
      signal: ctl.signal
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) {
      var e = new Error(j.error || ('HTTP ' + r.status));
      e.status = r.status;
      e.code = j.code;
      e.retry = +r.headers.get('retry-after') || 0;
      throw e;
    }
    return j;
  } finally {
    clearTimeout(tm);
  }
}

function apiErr(e) {
  if (!e) return '未知错误';
  if (e.name === 'AbortError') return '请求超时，请稍后再试';
  if (e.status === 401) return '云端 AI 需要先登录账号（设置 → 账号与同步）';
  if (e.status === 429) return e.message || '请求太频繁了，稍等一下再试';
  var msg = String(e.message || e);
  if (/failed to fetch|networkerror|load failed|offline/i.test(msg) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return '当前离线或无法连接 AI 服务，手动添加照常可用';
  }
  return msg.slice(0, 120);
}

;
/* === js/core.js === */
// 共用常量、状态与小工具（所有 js 文件共享）
var d=new Date();
var wk=['日','一','二','三','四','五','六'];
function pad2(x){return String(x).padStart(2,'0')}
function put2(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function lget(k,def){try{var v=JSON.parse(localStorage.getItem(k));return v==null?def:v}catch(e){return def}}
function uid(){return Math.random().toString(36).slice(2,7)+Date.now().toString(36).slice(-4)}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}

// ---- 设置：ws 一周起始日(0=周一 5=周六 6=周日)，hw 隐藏周末，h24 24小时制，theme system/light/dark，acc 主题色 ----
// v7 新增：snap 周视图吸附分钟(15/30)，dens 视图密度(compact/std/roomy)，wkc 折叠周末列，sr/st 列表里显示教室/老师，
//        lead 课前提醒分钟，hwn/hwt/hwe 作业截止提醒，snd 提示方式(sound/vib/quiet)
var SET={h0:8,h1:22,fx:true,lead:10,ws:0,hw:false,h24:true,theme:'system',acc:'',wiz:false,
  snap:15,dens:'std',wkc:false,sr:true,st:true,hwn:true,hwt:'08:00',hwe:true,snd:'sound',swNotif:true,swTone:'chime'};
// 全新用户（本机还没有任何数据）才自动弹出首次向导
var FRESH=['mochi-set','mochi-wk','mochi-fx','mochi-tt','mochi-tts'].every(function(k){return localStorage.getItem(k)===null})&&
  !(function(){for(var i=0;i<localStorage.length;i++)if(localStorage.key(i).indexOf('mochi-wk:')===0)return true;return false})();
try{var s0=JSON.parse(localStorage.getItem('mochi-set')||'null');if(s0)for(var sk in s0)SET[sk]=s0[sk]}catch(e){}
// H0/H1 = 「常用时间」（设置里选的）：只用于默认滚动位置和 AI / 自动排程的可用范围。
// D0/D1 = 课表真正显示和可编辑的范围，固定为完整一天 00:00–24:00。
var DAYS=['一','二','三','四','五','六','日'],H0=SET.h0,H1=SET.h1,D0=0,D1=24,COLS=['pink','mint','sky','lemon','peach'];
var HR={compact:44,std:56,roomy:72}[SET.dens]||56;     // 周视图每小时的高度(px)

// ---- 日期工具：dayNum = 本地日期对应的“天序号”（1970-01-01 为 0，周四）----
var MS=864e5;
function dayNum(dt){return Math.floor(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate())/MS)}
function mondayDn(dn){return dn-((dn+3)%7)}
function dnDate(dn){var x=new Date(dn*MS);return {y:x.getUTCFullYear(),m:x.getUTCMonth()+1,d:x.getUTCDate(),dn:dn,wd:(dn+3)%7}}
function isoOf(dn){var x=dnDate(dn);return x.y+'-'+pad2(x.m)+'-'+pad2(x.d)}
function dnFromIso(s){var p=String(s||'').split('-');if(p.length<3||!+p[0])return null;return Math.floor(Date.UTC(+p[0],+p[1]-1,+p[2])/MS)}
var todayDn=dayNum(d),todayIdx=(d.getDay()+6)%7;
var _todayEl=document.getElementById('today');
if(_todayEl)_todayEl.textContent=(d.getMonth()+1)+'月'+d.getDate()+'日 · 星期'+wk[d.getDay()];

// ---- 全局非阻塞 Toast 提示 ----
var _toastT=null;
function showToast(msg,ms){
  var t=document.getElementById('app-toast');
  if(!t)return;
  clearTimeout(_toastT);
  t.textContent=msg;
  t.hidden=false;
  t.classList.add('show');
  _toastT=setTimeout(function(){t.classList.remove('show');t.hidden=true},ms||2800)}
window.showToast=showToast;

// ---- 全局应用内确认弹窗（替代浏览器原生 confirm）----
var _cfmEl=null,_cfmResolve=null;
function _cfmClose(val){
  if(_cfmEl)_cfmEl.classList.remove('show');
  var r=_cfmResolve;_cfmResolve=null;
  if(r)r(!!val)}
function askConfirm(msg,opts){
  opts=opts||{};
  var L=window.LANG||'zh';
  var defOk=L==='en'?'Confirm':L==='ms'?'Sahkan':'确定';
  var defCancel=L==='en'?'Cancel':L==='ms'?'Batal':'取消';
  var defTitle=L==='en'?'Please confirm':L==='ms'?'Sila sahkan':'请确认';
  if(!_cfmEl){
    var m=el('div','mask');m.id='mask-confirm';
    var d=el('div','dlg cfm');d.setAttribute('role','alertdialog');d.setAttribute('aria-modal','true');
    d.onclick=function(e){e.stopPropagation()};
    var h2=el('h2','cfm-t');
    var p=el('div','msg cfm-msg');
    var acts=el('div','acts');
    var bNo=el('button','cfm-no');bNo.type='button';
    var bOk=el('button','ok cfm-ok');bOk.type='button';
    bNo.onclick=function(){_cfmClose(false)};
    bOk.onclick=function(){_cfmClose(true)};
    acts.appendChild(bNo);acts.appendChild(bOk);
    d.appendChild(h2);d.appendChild(p);d.appendChild(acts);
    m.appendChild(d);
    m.onclick=function(){_cfmClose(false)};
    document.body.appendChild(m);
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&_cfmResolve)_cfmClose(false)});
    _cfmEl=m}
  if(_cfmResolve)_cfmClose(false);
  _cfmEl.querySelector('.cfm-t').textContent=opts.title||defTitle;
  _cfmEl.querySelector('.cfm-msg').textContent=String(msg||'');
  var bNo2=_cfmEl.querySelector('.cfm-no'),bOk2=_cfmEl.querySelector('.cfm-ok');
  bNo2.textContent=opts.cancelText||defCancel;
  bOk2.textContent=opts.okText||defOk;
  bOk2.classList.toggle('dng',!!opts.danger);
  _cfmEl.classList.add('show');
  setTimeout(function(){try{(opts.danger?bNo2:bOk2).focus()}catch(e){}},30);
  return new Promise(function(resolve){_cfmResolve=resolve})}
window.askConfirm=askConfirm;

// ---- 周：week 编号随“一周起始日”变化；data 永远是“正在看的那一周”，所有周存在 WK 里 ----
function weekNum(dt){return Math.floor((dayNum(dt)+3-SET.ws)/7)}
function wsDn(w){return w*7-3+SET.ws}                       // 第 w 周第一列的 dayNum
function dnOf(w,wd){return wsDn(w)+((wd-SET.ws+7)%7)}      // 第 w 周里“星期 wd”的 dayNum
function wkDay(w,wd){return dnDate(dnOf(w,wd))}
function posDay(p){return (SET.ws+p)%7}                     // 第 p 列是星期几
function hiddenDay(wd){return !!SET.hw&&wd>=5}
function visDays(){var o=[];for(var p=0;p<7;p++){var wd=posDay(p);if(!hiddenDay(wd))o.push(wd)}return o}
// 12/24 小时制
function tmin(m){if(m>1440)return (window.LANG==='en'?'next day ':window.LANG==='ms'?'hari berikutnya ':'次日')+tmin(m-1440);var H=Math.floor(m/60),M=m%60;if(SET.h24)return pad2(H)+':'+pad2(M);return ((H%12)||12)+':'+pad2(M)+(H%24<12?'am':'pm')}
function hm(h){return SET.h24?h+':00':((h%12)||12)+(h%24<12?'am':'pm')}
function snapMin(m,s){s=s||SET.snap||15;return Math.round(m/s)*s}
function min2t(m){return pad2(Math.floor(m/60))+':'+pad2(m%60)}                       // 给 <input type=time>
function t2min(s){var p=String(s||'').split(':');return p.length>=2&&p[0]!==''&&!isNaN(+p[0])?(+p[0])*60+(+p[1]):NaN}

// ---- 多课表：每个课表有自己的安排、固定课、重复活动、作业；main 沿用旧 key，老用户数据不会丢 ----
function defPer(){var p=[],t=8*60;for(var i=0;i<8;i++){p.push({s:t,e:t+45});t+=55}return p}
var TTS=lget('mochi-tts',null);
if(!TTS||!TTS.list||!TTS.list.length)TTS={active:'main',list:[{id:'main',name:'学校',arch:false,cyc:1,anc:mondayDn(todayDn),per:defPer()}]};
var TT=TTS.list.filter(function(t){return t.id===TTS.active&&!t.arch})[0]||TTS.list.filter(function(t){return !t.arch})[0]||TTS.list[0];
TTS.active=TT.id;
function ttSave(){put2('mochi-tts',TTS)}
function tkOf(base,id){return id==='main'?base:base+'-'+id}
function tk(base){return tkOf(base,TT.id)}
var K_FX=tk('mochi-fx'),K_DN=tk('mochi-dn'),K_RP=tk('mochi-rp'),K_HW=tk('mochi-hw');

// ---- 活动 / 重复活动：都用“当天分钟数” s、e 表示（v7 起支持任意分钟；旧数据的 h、len 在读取时自动换算）----
function normEv(x){if(x.s===undefined){var h=+x.h||0;x.s=h*60;x.e=(h+(+x.len||1))*60}delete x.h;delete x.len;return x}
function ovl(a,b){return a.s<b.e&&b.s<a.e}

// ---- 活动按周存储：每一周一个键 mochi-wk:<课表id>:<周号>，云同步时两台设备改不同的周不会互相覆盖 ----
// 旧版把所有周放在一个键 mochi-wk 里；第一次读取时自动拆开并删掉旧键。
function wkKeyOf(tid,w){return 'mochi-wk:'+tid+':'+w}
function weeksOf(tid){
  var out={},pre='mochi-wk:'+tid+':',ks=[],i,k;
  for(i=0;i<localStorage.length;i++){k=localStorage.key(i);if(k&&k.indexOf(pre)===0)ks.push(k)}
  ks.forEach(function(k){var w=+k.slice(pre.length),a=lget(k,[]);if(isFinite(w)&&a&&a.length)out[w]=a.map(normEv)});
  var old=tkOf('mochi-wk',tid),o=lget(old,null);
  if(o&&typeof o==='object'){
    Object.keys(o).forEach(function(w){if(out[w]===undefined&&(o[w]||[]).length){out[w]=o[w].map(normEv);put2(wkKeyOf(tid,w),out[w])}});
    try{localStorage.removeItem(old)}catch(e){}}
  return out}
function weekKeysOf(tid){var pre='mochi-wk:'+tid+':',ks=[];for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf(pre)===0)ks.push(k)}return ks}

// ---- 已完成标记：键 = 周-星期-开始分钟-标题（v7 前用的是开始整点，读取时一次性换算）----
var DN=lget(K_DN,{});
if(!DN.__v){var nd={__v:2};Object.keys(DN).forEach(function(k){var m=k.match(/^(-?\d+)-(\d)-(\d+)-(.*)$/);nd[m&&+m[3]<=24?m[1]+'-'+m[2]+'-'+(+m[3]*60)+'-'+m[4]:k]=DN[k]});DN=nd;put2(K_DN,DN)}
function kk(x,w){return (w===undefined?curW:w)+'-'+x.day+'-'+x.s+'-'+x.t}

var thisW=weekNum(d),curW=thisW,WK=weeksOf(TT.id);
if(TT.id==='main'){var oldTT=lget('mochi-tt',null);if(oldTT!==null){          // 更早版本的旧键：迁移一次后必须删掉，否则清空本周后刷新会被它“复活”
  if(Array.isArray(oldTT)&&!Object.keys(WK).length){WK[thisW]=oldTT.map(normEv);put2(wkKeyOf('main',thisW),WK[thisW])}
  try{localStorage.removeItem('mochi-tt')}catch(e){}}}
var data=WK[curW]||[];WK[curW]=data;
var grid=document.getElementById('grid'),cur=null,col='pink';
function saveWeek(w){var a=WK[w],k=wkKeyOf(TT.id,w);
  if(a&&a.length)put2(k,a);else{try{if(localStorage.getItem(k)!==null)localStorage.removeItem(k)}catch(e){}}}
window.saveWeek=saveWeek;
function save(){WK[curW]=data;saveWeek(curW)}
function gotoWeek(w){WK[curW]=data;curW=w;data=WK[w]||[];WK[w]=data}
function startPos(){return curW===thisW?(todayIdx-SET.ws+7)%7:(curW>thisW?0:7)}   // 从第几列开始可排（过去的不排）
function dayOffset(wd){return dnOf(curW,wd)-todayDn}

// ---- 固定课程 FX：{id,day,s,e,t,room,teacher,type,wk,c}，s/e 为当天分钟数；wk 为循环周序号（空=每周）----
var FX=lget(K_FX,[]);
FX.forEach(function(x){
  if(x.s===undefined){x.s=(x.h||0)*60;x.e=((x.h||0)+(x.len||1))*60;delete x.h;delete x.len}
  if(!x.id)x.id=uid();if(!x.c)x.c='sky';if(!x.type)x.type='课';x.room=x.room||'';x.teacher=x.teacher||'';
});
function fxSave(){put2(K_FX,FX)}
// ---- 重复活动 RP：{id,day,s,e,t,c,a0(首次日期),ev(每几周),un(截止日期,可空),sk(跳过的日期)} ----
var RP=lget(K_RP,[]).map(normEv);
function rpSave(){put2(K_RP,RP)}

// ---- 占用判断：固定课程 + 重复活动当周的占位（由 recur.js 的 refreshBlocks 计算）；全部按分钟 ----
var FXW=[],RPW=[];
function fxHit(day,s,e,ign){
  var q={s:s,e:e};
  if(FXW.some(function(x){return x.day===day&&ovl(x,q)}))return true;
  return RPW.some(function(x){return !(ign&&ign.rp&&x.rp===ign.rp)&&x.day===day&&ovl(x,q)})}
// ---- 跨午夜活动：e 可以大于 1440（= 次日 e-1440 分），仍存放在“开始那一天”。旧数据 e≤1440，完全不受影响，不需要迁移 ----
function weekOfDn(dn){return Math.floor((dn+3-SET.ws)/7)}
// 前一天跨午夜延伸到 dn 这一天的活动（手动 + 重复）：[{k:'m'|'r',x,w,s:0,e,t,c}]；w 是它“开始那一天”所在的周
function spillBlocks(dn){
  var p=dn-1,pw=weekOfDn(p),pd=dnDate(p).wd,out=[];
  ((pw===curW?data:WK[pw])||[]).forEach(function(x){if(x.day===pd&&!x.allDay&&x.e>1440)out.push({k:'m',x:x,w:pw,s:0,e:x.e-1440,t:x.t,c:x.c})});
  (pw===curW?RPW:rpBlocks(pw)).forEach(function(b){if(b.dn===p&&!b.allDay&&b.e>1440)out.push({k:'r',x:b,rp:b.rp,w:pw,s:0,e:b.e-1440,t:b.t,c:b.c})});
  return out}
// 某个日历日（dn）上所有被占用的时间段：当天的手动 / 重复 / 固定课（只算到 24:00），加上前一天跨午夜延伸过来的部分
function occ(dn){
  var w=weekOfDn(dn),wd=dnDate(dn).wd,out=[];
  ((w===curW?data:WK[w])||[]).forEach(function(x){if(x.day===wd&&!x.allDay)out.push({s:x.s,e:Math.min(x.e,1440),x:x,t:x.t})});
  (w===curW?RPW:rpBlocks(w)).forEach(function(b){if(b.dn===dn&&!b.allDay)out.push({s:b.s,e:Math.min(b.e,1440),rp:b.rp,t:b.t})});
  (w===curW?FXW:fxBlocks(w)).forEach(function(b){if(b.dn===dn)out.push({s:b.s,e:b.e,t:b.t})});
  spillBlocks(dn).forEach(function(b){out.push({s:0,e:b.e,x:b.k==='m'?b.x:null,rp:b.rp,t:b.t})});
  return out}
// day 这天 s–e（分钟，e 可大于 1440 = 跨午夜）撞上的第一项；没有撞车返回 null。ignore 是正在编辑的那一项（连同它的重复系列和跨午夜尾巴）
function clashOf(day,s,e,ignore,w){
  var dn=dnOf(w===undefined?curW:w,day);
  function hit(d,a,b){
    var r=null;occ(d).forEach(function(o){
      if(r||(ignore&&((o.x&&o.x===ignore)||(o.rp&&ignore.rp&&o.rp===ignore.rp))))return;
      if(a<o.e&&o.s<b)r=o});
    return r}
  return hit(dn,s,Math.min(e,1440))||(e>1440?hit(dn+1,0,e-1440):null)}
// any=true：不限制在「常用时间」内（手动编辑器用，整天都能排）；默认保持原来的行为（自动排程只用常用时间）
function free(day,s,e,ignore,any){            // day 这天 s–e（分钟）有没有空；ignore 是正在编辑的那一项
  if(hiddenDay(day)||!(e>s))return false;
  if(!any&&(s<H0*60||e>H1*60))return false;
  return !clashOf(day,s,e,ignore)}

;
/* === js/dates.js === */
// dayjs 封装。核心仍用 core.js 的“天序号 dayNum”（整数运算，翻周/换起始日不会错），
// dayjs 负责格式化、校验和“加 N 天/周”。没加载到 dayjs 时自动退回手写版本。
var HAS_DJ=typeof dayjs==='function';
function djOf(dn){var x=dnDate(dn);return dayjs(new Date(x.y,x.m-1,x.d))}
function dnOfDj(j){return Math.floor(Date.UTC(j.year(),j.month(),j.date())/MS)}
function dfmt(dn,p){if(HAS_DJ)return djOf(dn).format(p||'M/D');var x=dnDate(dn);return (p&&p.indexOf('YYYY')===0?x.y+'/':'')+x.m+'/'+x.d}
function dAdd(dn,n,unit){if(HAS_DJ)return dnOfDj(djOf(dn).add(n,unit||'day'));return dn+(unit==='week'?n*7:n)}
function isoValid(s){var n=dnFromIso(s);if(n===null)return false;return isoOf(n)===String(s)}   // 往返一次相同才算有效（2026-02-30 会被拒绝）

;
/* === js/theme.js === */
// 外观：亮色 / 暗色 / 跟随系统 + 主题色（预设或自选）。并保证文字对比度：
// --onpri（主色按钮上的字）在黑 / 白里选对比度高的；--pri-ink（用主色写的文字）自动加深 / 提亮到至少 4.5:1。
function hexRgb(h){h=h.replace('#','');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]}
function rgbHex(r){return '#'+r.map(function(v){return pad2(Math.round(Math.max(0,Math.min(255,v))).toString(16))}).join('')}
function mixHex(a,b,t){var x=hexRgb(a),y=hexRgb(b);return rgbHex([0,1,2].map(function(i){return x[i]*(1-t)+y[i]*t}))}
function lumHex(h){return hexRgb(h).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}).reduce(function(s,v,i){return s+v*[.2126,.7152,.0722][i]},0)}
function contrast(a,b){var x=lumHex(a),y=lumHex(b);if(x<y){var t=x;x=y;y=t}return (x+.05)/(y+.05)}
var DEF_ACC='#ff8f4d',INK_DARK='#2b211d';
function isDark(){return SET.theme==='dark'||(SET.theme!=='light'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)}
function applyTheme(){
  var r=document.documentElement;
  if(SET.theme==='light'||SET.theme==='dark')r.setAttribute('data-theme',SET.theme);else r.removeAttribute('data-theme');
  var a=SET.acc,custom=/^#[0-9a-f]{6}$/i.test(a||'')&&a.toLowerCase()!==DEF_ACC,pri=custom?a:DEF_ACC;
  if(custom){
    r.style.setProperty('--pri',a);r.style.setProperty('--pri2',mixHex(a,'#ffffff',.35));r.style.setProperty('--pri3',mixHex(a,'#ff7aa2',.6));
  }else['--pri','--pri2','--pri3'].forEach(function(p){r.style.removeProperty(p)});
  r.style.setProperty('--onpri',contrast(pri,'#ffffff')>=contrast(pri,INK_DARK)?'#ffffff':INK_DARK);
  var dark=isDark(),bg=dark?'#2b211d':'#ffffff',ink=pri,k=0;
  while(contrast(ink,bg)<4.5&&k++<20)ink=mixHex(ink,dark?'#ffffff':'#000000',.08);
  r.style.setProperty('--pri-ink',ink);
}
applyTheme();
if(window.matchMedia)try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme)}catch(e){}

;
/* === js/recur.js === */
// 重复规则与固定课程展开：把“规则”变成某一周里具体的占位块
// 块的格式统一为 {day,s,e,t,...}，day=星期(0=周一)，s/e=当天的开始/结束分钟
function modp(a,n){return ((a%n)+n)%n}
// 假期：{id,n,a,b}，a/b 为起止 dayNum（含）。全局，不分课表。
var HOL=lget('mochi-hol',[]);
function holSave(){put2('mochi-hol',HOL)}
function isHol(dn){return HOL.some(function(h){return dn>=h.a&&dn<=h.b})}
// 复杂重复（rrule.js）：每月第 n 个星期几（n=-1 为最后一个）。r.mo 有值就走这条路。
function rrOK(){return !!(window.rrule&&window.rrule.RRule)}
function rrDays(r,w){                      // 第 w 周里这条规则出现的 dayNum 列表
  if(!rrOK())return [];
  var R=window.rrule.RRule,WD=[R.MO,R.TU,R.WE,R.TH,R.FR,R.SA,R.SU],a=wsDn(w);
  var o={freq:R.MONTHLY,byweekday:[WD[r.day].nth(r.mo)],dtstart:new Date(r.a0*MS)};
  if(r.un!=null)o.until=new Date(r.un*MS);
  try{return new R(o).between(new Date(a*MS),new Date((a+6)*MS),true).map(function(x){return Math.floor(x.getTime()/MS)})}
  catch(e){return []}}
// 日期是当月第几个这个星期几（1–5）
function nthOf(dn){return Math.ceil(dnDate(dn).d/7)}
// 某天落在多周循环的第几周（1 起）。循环以“周一”为界。
function cycIdx(dn){var n=TT.cyc||1;if(n<2)return 1;return modp(Math.floor((dn-(TT.anc||0))/7),n)+1}
// 固定课程：按真实分钟占位（08:00–08:45 只占这 45 分钟）
function fxBlocks(w){
  var out=[];if(!SET.fx)return out;
  FX.forEach(function(x){
    var dn=dnOf(w,x.day);
    if(SET.fxh&&isHol(dn))return;
    if((x.d0!=null&&dn<x.d0)||(x.d1!=null&&dn>x.d1))return;     // 学期起止日期
    if(x.wk&&x.wk.length&&x.wk.indexOf(cycIdx(dn))<0)return;
    out.push({day:x.day,s:x.s,e:x.e,t:x.t,les:x,dn:dn});
  });
  return out}
// 重复活动：当周是否出现（每 ev 周一次，到 un 为止，跳过 sk 里的日期）
function rpBlocks(w){
  var out=[];
  RP.forEach(function(r){
    var days;
    if(r.mo)days=rrDays(r,w);              // 每月第几个星期几
    else{
      var dn0=dnOf(w,r.day);
      if(dn0<r.a0||(dn0-r.a0)%7!==0)return;
      if(r.un!=null&&dn0>r.un)return;
      if(((dn0-r.a0)/7)%r.ev!==0)return;
      days=[dn0]}
    days.forEach(function(dn){
      if(r.sk&&r.sk.indexOf(dn)>=0)return;
      if(r.xh&&isHol(dn))return;           // 假期里不出现
      out.push({day:r.day,s:r.s,e:r.e,t:r.t,c:r.c,rp:r,dn:dn})})
  });
  return out}
function refreshBlocks(){FXW=fxBlocks(curW);RPW=rpBlocks(curW)}
// “这周全部活动”：手动安排 + 重复活动（用于提醒、今日清单）
function thisEvents(){return curW===thisW?data.concat(RPW):(WK[thisW]||[]).concat(rpBlocks(thisW))}
// 给 AI 的“不可移动时段”：固定课程 + 重复活动
function fixedForAI(){
  return fxBlocks(curW).map(function(b){return {day:b.day,s:b.s,e:b.e,t:b.t,type:b.les.type}})
    .concat(rpBlocks(curW).map(function(b){return {day:b.day,s:b.s,e:b.e,t:b.t,type:'重复活动'}}))}
// 今天的课（按时间排序），用于“今天的安排”
function todayLessons(){
  return fxBlocks(thisW).filter(function(b){return b.day===todayIdx&&b.dn===todayDn}).map(function(b){return b.les})
    .sort(function(a,b){return a.s-b.s})}

;
/* === js/timetable.js === */
// ---- 课表：周视图（线格 + 分钟定位 + 拖拽/缩放 + 全天栏 + 当前时间红线）、月视图 与「新增 / 修改活动」编辑页 ----
var mthY=d.getFullYear(),mthM=d.getMonth();
var EN_MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var MS_MON=['Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogs','Sep','Okt','Nov','Dis'];
var justDragged=false;

function syncMonthFromCurW(){
  var mid=dnDate(wsDn(curW)+3);
  mthY=mid.y;mthM=mid.m-1}
function monthTitle(){
  if(window.LANG==='en')return EN_MON[mthM]+' '+mthY;
  if(window.LANG==='ms')return MS_MON[mthM]+' '+mthY;
  return mthY+'年'+(mthM+1)+'月'}

function wtitle(){
  var wt=document.getElementById('wt');if(!wt)return;
  if(typeof VM!=='undefined'&&VM==='month'){
    wt.textContent='🗓️ '+monthTitle();
    return}
  var a=dnDate(wsDn(curW)),b=dnDate(wsDn(curW)+6),y=a.y!==d.getFullYear()?a.y+'/':'';
  var cy=(TT.cyc>1)?' · 第'+cycIdx(dnOf(curW,0))+'周':'';
  wt.textContent='🗓️ '+(curW===thisW?'本周 ':curW===thisW+1?'下周 ':curW===thisW-1?'上周 ':'')+y+a.m+'/'+a.d+'–'+b.m+'/'+b.d+cy}
function ttSel(){
  var s=document.getElementById('ttsel'),L=TTS.list.filter(function(t){return !t.arch});
  if(!s)return;
  s.innerHTML='';s.hidden=L.length<=1;
  L.forEach(function(t){var o=el('option',null,t.name);o.value=t.id;s.appendChild(o)});s.value=TT.id}

// 同一列里时间重叠的块并排显示
function layLanes(L){
  L.sort(function(a,b){return a.s-b.s||a.e-b.e});
  var cl=[],cend=0;
  L.forEach(function(x){
    if(!cl.length||x.s>=cend){cl.push([]);cend=0}
    var c=cl[cl.length-1],ln=0;
    while(c.some(function(y){return y.ln===ln&&y.e>x.s}))ln++;
    x.ln=ln;c.push(x);cend=Math.max(cend,x.e)});
  cl.forEach(function(c){var n=Math.max.apply(null,c.map(function(x){return x.ln}))+1;c.forEach(function(x){x.nl=n})})}

function weekAllDay(){
  var vd=visDays(),out=[];
  data.forEach(function(x){if(x.allDay&&vd.indexOf(x.day)>=0)out.push({k:'m',day:x.day,t:x.t,c:x.c,loc:x.loc||'',x:x,dn:!!DN[kk(x)]})});
  RPW.forEach(function(x){if(x.allDay&&vd.indexOf(x.day)>=0)out.push({k:'r',day:x.day,t:'🔁 '+x.t,c:x.c,loc:x.loc||'',x:x,dn:!!DN[kk(x)]})});
  out.sort(function(a,b){return ((a.day-SET.ws+7)%7)-((b.day-SET.ws+7)%7)});
  return out}

function drawAllDay(){
  var bar=document.getElementById('allday');if(!bar)return;
  bar.innerHTML='';
  if(typeof VM!=='undefined'&&VM==='month'){bar.hidden=true;return}
  var L=weekAllDay();
  if(!L.length){bar.hidden=true;return}
  bar.hidden=false;
  bar.appendChild(el('span','ad-lbl','全天'));
  var wrap=el('div','ad-list');
  L.forEach(function(o){
    var b=el('button','ad-pill c-'+o.c+(o.dn?' dn':''));
    b.type='button';
    b.appendChild(el('span','ad-day','周'+DAYS[o.day]));
    b.appendChild(el('span','ad-t',o.t));
    if(o.loc)b.appendChild(el('small','ad-loc',o.loc));
    b.title=o.t+(o.loc?' · '+o.loc:'');
    b.onclick=function(){openItem(o.x)};
    wrap.appendChild(b)});
  bar.appendChild(wrap)}

function weekItems(){      // 这一周所有要画的定时块（排除全天事件）
  var out=[];
  data.forEach(function(x){if(x.allDay)return;out.push({k:'m',day:x.day,s:x.s,e:x.e,t:x.t,c:x.c,x:x,sub:x.loc||'',dn:!!DN[kk(x)]})});
  RPW.forEach(function(x){if(x.allDay)return;out.push({k:'r',day:x.day,s:x.s,e:x.e,t:'🔁 '+x.t,c:x.c,x:x,sub:x.loc||'',dn:!!DN[kk(x)]})});
  FXW.forEach(function(x){var l=x.les;out.push({k:'f',day:x.day,s:x.s,e:x.e,t:(l.type==='考试'?'📝 ':'🏫 ')+x.t,c:l.c,les:l,
    sub:[(l.bld||'')+(l.room||'')].filter(Boolean).join(' ')})});
  return out}

// 防止中英文标题在窄列里被生硬截断：窄块先去掉前置 emoji，再温和缩小字号，超出用省略号
function fitText(){
  [].forEach.call(document.querySelectorAll('.wk-e .et'),function(t){
    if(!t.clientWidth)return;
    var isCjk=t.classList.contains('cjk');
    var full=t.getAttribute('data-full')||t.textContent;t.setAttribute('data-full',full);
    var m=/^([^\u0000-\u007f]{1,4}) (\S.*)$/.exec(full);
    var pw=t.parentNode?t.parentNode.clientWidth:0;
    t.textContent=(pw>0&&pw<58&&m)?m[2]:full;
    var minF=isCjk?9.5:8.5,f=12;
    t.style.fontSize='';t.style.whiteSpace='';t.style.overflow='hidden';t.style.textOverflow='ellipsis';
    while(t.scrollWidth>t.clientWidth+1&&f>minF){f=Math.round((f-0.5)*10)/10;t.style.fontSize=f+'px'}
    if(t.scrollWidth>t.clientWidth+1&&!isCjk)t.style.whiteSpace='nowrap'})}
if(window.ResizeObserver&&document.getElementById('grid'))new ResizeObserver(function(){fitText()}).observe(document.getElementById('grid'));
window.addEventListener('resize',fitText);

// ---- 拖拽改时间 / 改星期，及底部边缘缩放时长 ----
function attachBlockDrag(b,o,body){
  var dragTimer=null;
  function clearCols(){body.querySelectorAll('.wk-c.drop-over').forEach(function(e){e.classList.remove('drop-over')})}
  b.addEventListener('pointerdown',function(ev){
    if(ev.button!==0||(ev.target&&ev.target.classList&&ev.target.classList.contains('wk-res')))return;
    var startX=ev.clientX,startY=ev.clientY,origDay=o.day,origS=o.s,origE=o.e,dur=Math.max(15,origE-origS);
    var origTop=parseFloat(b.style.top)||0,origCol=b.parentNode,origColRect=origCol.getBoundingClientRect();
    var sn=SET.snap||15,cols=[].slice.call(body.querySelectorAll('.wk-c:not(.mini)'));
    var active=false,cancelled=false,newDay=origDay,newS=origS,curTop=origTop,dxCol=0;
    var isTouch=ev.pointerType==='touch';
    function startDrag(){
      if(cancelled||active)return;
      active=true;b.classList.add('dragging');
      try{b.setPointerCapture(ev.pointerId)}catch(e){}}
    if(isTouch)dragTimer=setTimeout(startDrag,220);
    function move(e){
      var dx=e.clientX-startX,dy=e.clientY-startY;
      if(!active){
        if(isTouch){if(Math.hypot(dx,dy)>8){cancelled=true;clearTimeout(dragTimer);cleanup()}return}
        if(Math.hypot(dx,dy)<6)return;
        startDrag()}
      if(e.cancelable)e.preventDefault();
      var deltaMin=Math.round((dy/HR*60)/sn)*sn;
      var maxS=dur<1440?Math.max(D0*60,D1*60-dur):D1*60-15;
      newS=Math.max(D0*60,Math.min(maxS,origS+deltaMin));
      curTop=(newS-D0*60)/60*HR;
      var tgt=origCol;
      for(var i=0;i<cols.length;i++){
        var cr=cols[i].getBoundingClientRect();
        if(e.clientX>=cr.left&&e.clientX<=cr.right){tgt=cols[i];break}}
      clearCols();
      if(tgt&&tgt.dataset.wd!==undefined){
        newDay=+tgt.dataset.wd;
        dxCol=tgt.getBoundingClientRect().left-origColRect.left;
        if(tgt!==origCol)tgt.classList.add('drop-over')}
      b.style.transform='translate('+dxCol+'px,'+(curTop-origTop)+'px)';
      var tmEl=b.querySelector('.tm2');
      if(tmEl)tmEl.textContent=tmin(newS)+'–'+tmin(newS+dur)}
    function cleanup(){
      clearTimeout(dragTimer);clearCols();
      b.classList.remove('dragging');
      b.style.transform='';
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',cancel)}
    function up(){
      var wasActive=active;cleanup();
      if(!wasActive)return;
      justDragged=true;setTimeout(function(){justDragged=false},140);
      if(newDay===origDay&&newS===origS){drawGrid();nowLine();return}
      var _sn=(window.Undo&&Undo.snap)?Undo.snap():null;
      var oldK=kk(o.x),wasDone=!!DN[oldK];
      o.x.day=newDay;o.x.s=newS;o.x.e=newS+dur;
      if(wasDone){delete DN[oldK];DN[kk(o.x)]=1;put2(K_DN,DN)}
      save();draw();
      if(_sn&&Undo.toast)Undo.toast('已移至 周'+DAYS[newDay]+' '+tmin(newS),_sn);
      else if(typeof showToast==='function')showToast('已移至 周'+DAYS[newDay]+' '+tmin(newS))}
    function cancel(){cleanup();if(active){drawGrid();nowLine()}}
    window.addEventListener('pointermove',move,{passive:false});
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',cancel)})}

function attachResize(res,b,o){
  res.addEventListener('pointerdown',function(ev){
    if(ev.button!==0)return;
    ev.stopPropagation();if(ev.cancelable)ev.preventDefault();
    var startY=ev.clientY,origS=o.s,origE=o.e,sn=SET.snap||15,newE=origE,moved=false;
    try{res.setPointerCapture(ev.pointerId)}catch(e){}
    function move(e){
      var dy=e.clientY-startY;
      if(!moved&&Math.abs(dy)<4)return;
      moved=true;b.classList.add('resizing');
      if(e.cancelable)e.preventDefault();
      var deltaMin=Math.round((dy/HR*60)/sn)*sn;
      newE=Math.max(origS+15,Math.min(D1*60,origE+deltaMin));
      var hh=Math.max(18,(newE-origS)/60*HR-2);
      b.style.height=hh+'px';
      var tmEl=b.querySelector('.tm2');
      if(tmEl)tmEl.textContent=tmin(origS)+'–'+tmin(newE)}
    function cleanup(){
      b.classList.remove('resizing');
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',up)}
    function up(){
      cleanup();
      if(!moved)return;
      justDragged=true;setTimeout(function(){justDragged=false},140);
      if(newE===origE){drawGrid();nowLine();return}
      var _sn=(window.Undo&&Undo.snap)?Undo.snap():null;
      o.x.e=newE;save();draw();
      if(_sn&&Undo.toast)Undo.toast('已调整至 '+tmin(origS)+'–'+tmin(newE),_sn);
      else if(typeof showToast==='function')showToast('已调整至 '+tmin(origS)+'–'+tmin(newE))}
    window.addEventListener('pointermove',move,{passive:false});
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',up)})}

function drawGrid(){
  drawAllDay();
  var vd=visDays(),n=D1-D0,Ht=n*HR,mini=function(wd){return !!SET.wkc&&wd>=5&&vd.length>5};
  grid.innerHTML='';
  grid.className='grid wk'+(vd.some(mini)?' wkc':'');
  grid.style.setProperty('--hr',HR+'px');
  grid.style.setProperty('--cols',vd.map(function(wd){return mini(wd)?'.4fr':'1fr'}).join(' '));
  // 日期头（吸顶）
  var hd=el('div','wk-h');hd.appendChild(el('div','wk-cor'));
  vd.forEach(function(wd){
    var wdt=wkDay(curW,wd),isH=typeof isHol==='function'&&isHol(wdt.dn);
    var c=el('div','wk-d'+(curW===thisW&&wd===todayIdx?' today':'')+(isH?' hol':'')+(mini(wd)?' mini':''));
    c.appendChild(el('span','wn',DAYS[wd]));c.appendChild(el('span','dt',mini(wd)?'':wdt.m+'/'+wdt.d));
    if(mini(wd)){c.title='展开周末';c.onclick=function(){SET.wkc=false;saveSet();drawGrid();nowLine()}}
    hd.appendChild(c)});
  grid.appendChild(hd);
  // 主体：时间轴 + 每天一列
  var body=el('div','wk-b'),gut=el('div','wk-g');body.style.height=Ht+'px';
  for(var h=D0;h<D1;h++){var t=el('span','wk-tl'+(h===D0?' first':''),hm(h));t.style.top=((h-D0)*HR)+'px';gut.appendChild(t)}
  var tz=el('span','wk-tl last',hm(D1));tz.style.top=Ht+'px';gut.appendChild(tz);
  body.appendChild(gut);
  var items=weekItems();
  vd.forEach(function(wd){
    var c=el('div','wk-c'+(curW===thisW&&wd===todayIdx?' td':'')+(mini(wd)?' mini':''));
    c.dataset.wd=wd;
    c.onclick=function(ev){if(ev.target!==c||justDragged)return;
      var y=ev.clientY-c.getBoundingClientRect().top,sn=SET.snap||15,
          s=D0*60+Math.floor(y/HR*60/sn)*sn;
      s=Math.max(D0*60,Math.min(s,D1*60-sn));
      var e=Math.min(s+60,D1*60);
      items.forEach(function(o){if(o.day===wd&&o.s>s&&o.s<e)e=o.s});
      if(e-s<sn)e=Math.min(s+sn,D1*60);
      openDlg({day:wd,s:s,e:e,t:'',c:'pink'},true)};
    var L=items.filter(function(o){return o.day===wd});
    // 前一天跨午夜延伸过来的尾巴
    spillBlocks(dnOf(curW,wd)).forEach(function(b){
      L.push({k:b.k,sp:b.w,day:wd,s:0,e:b.e,t:'↩ '+b.t,c:b.c,x:b.x,dn:!!DN[kk(b.x,b.w)],full:tmin(b.x.s)+'–'+tmin(b.x.e)})});
    L.forEach(function(o){o.s0=Math.max(o.s,D0*60);o.e0=Math.min(o.e,D1*60)});
    layLanes(L);
    L.forEach(function(o){
      var top=(o.s0-D0*60)/60*HR,hh=Math.max(18,(o.e0-o.s0)/60*HR-2),
          b=el('button','wk-e c-'+o.c+(o.k==='f'?' fx':'')+(o.k==='r'?' rp':'')+(o.dn?' dn':'')+(hh<36?' sm':''));
      b.type='button';
      b.style.top=top+'px';b.style.height=hh+'px';
      b.style.left='calc(2px + (100% - 4px) * '+o.ln+' / '+o.nl+')';b.style.width='calc((100% - 4px) / '+o.nl+' - 1px)';
      var tx=el('span','et'+(/[\u3000-\u9fff\uac00-\ud7af]/.test(o.t)?' cjk':''),o.t);b.appendChild(tx);
      if(hh>=54){var tm=el('span','tm2',o.sp!==undefined?o.full:tmin(o.s)+'–'+tmin(o.e));b.appendChild(tm)}
      if(o.sub&&hh>=70)b.appendChild(el('span','tm2',o.sub));
      var tipParts=[o.t,o.sp!==undefined?o.full:tmin(o.s)+'–'+tmin(o.e)];
      if(o.sub)tipParts.push(o.sub);
      if(o.les&&o.les.teacher)tipParts.push(o.les.teacher);
      b.title=tipParts.join(' · ');
      b.setAttribute('aria-label',b.title);
      b.onclick=function(ev){ev.stopPropagation();if(justDragged)return;if(o.k==='f')openLesson(o.les);else openItem(o.x,o.sp)};
      if(o.k==='m'&&o.sp===undefined&&!o.x.allDay&&!mini(wd)){
        var res=el('div','wk-res');res.setAttribute('aria-hidden','true');res.style.touchAction='none';
        attachResize(res,b,o);
        b.appendChild(res);
        attachBlockDrag(b,o,body)}
      c.appendChild(b)});
    body.appendChild(c)});
  if(typeof isBlank==='function'&&isBlank()){var cta=emptyCTA();cta.classList.add('over');body.appendChild(cta)}
  grid.appendChild(body);
  fitText();setTimeout(fitText,0);
  nowLine();
}

// ---- 月视图 ----
function eventsOnDn(dn){
  var w=weekOfDn(dn),wd=dnDate(dn).wd,out=[];
  ((w===curW?data:WK[w])||[]).forEach(function(x){
    if(x.day===wd)out.push({k:'m',s:x.allDay?-1:x.s,t:x.t,c:x.c,allDay:!!x.allDay,dn:!!DN[kk(x,w)]})});
  (w===curW?RPW:rpBlocks(w)).forEach(function(b){
    if(b.dn===dn)out.push({k:'r',s:b.allDay?-1:b.s,t:b.t,c:b.c,allDay:!!b.allDay,dn:!!DN[kk(b,w)]})});
  (w===curW?FXW:fxBlocks(w)).forEach(function(b){
    if(b.dn===dn)out.push({k:'f',s:b.s,t:b.t,c:(b.les&&b.les.c)||'sky',allDay:false,dn:false})});
  out.sort(function(a,b){if(a.allDay!==b.allDay)return a.allDay?-1:1;return a.s-b.s});
  return out}

function drawMonth(){
  var adBar=document.getElementById('allday');if(adBar)adBar.hidden=true;
  wtitle();
  var vd=visDays(),cols=vd.length;
  grid.innerHTML='';
  grid.className='grid mth';
  grid.style.setProperty('--mcols',cols);
  var hd=el('div','mth-h');
  hd.style.display='grid';hd.style.gridTemplateColumns='repeat('+cols+',1fr)';
  vd.forEach(function(wd){hd.appendChild(el('div','mth-wd','周'+DAYS[wd]))});
  grid.appendChild(hd);
  var body=el('div','mth-b');
  var firstDn=dnFromIso(mthY+'-'+pad2(mthM+1)+'-01');
  var lastDay=new Date(Date.UTC(mthY,mthM+1,0)).getUTCDate();
  var lastDn=firstDn+lastDay-1;
  var firstWd=dnDate(firstDn).wd;
  var startDn=firstDn-((firstWd-SET.ws+7)%7);
  for(var row=startDn;row<=lastDn;row+=7){
    var r=el('div','mth-r');
    r.style.display='grid';r.style.gridTemplateColumns='repeat('+cols+',1fr)';
    for(var p=0;p<7;p++){
      var wd=posDay(p);if(hiddenDay(wd))continue;
      var dn=row+p,dt=dnDate(dn);
      var outM=(dt.m-1)!==mthM||dt.y!==mthY;
      var isT=dn===todayDn,isH=typeof isHol==='function'&&isHol(dn);
      var cell=el('button','mth-c'+(outM?' out':'')+(isT?' today':'')+(isH?' hol':''));
      cell.type='button';
      var top=el('div','mth-top');
      top.appendChild(el('span','mth-dn',dt.d===1?(dt.m+'/1'):String(dt.d)));
      if(isH)top.appendChild(el('span','mth-hdot','休'));
      cell.appendChild(top);
      var evs=eventsOnDn(dn),show=evs.slice(0,3);
      var pills=el('div','mth-pills');
      show.forEach(function(e){
        var pl=el('div','mth-pill c-'+e.c+(e.allDay?' ad':'')+(e.k==='f'?' fx':'')+(e.dn?' dn':''),e.t);
        pills.appendChild(pl)});
      if(evs.length>3)pills.appendChild(el('div','mth-more','+'+(evs.length-3)));
      cell.appendChild(pills);
      (function(tDn,tWd){
        cell.onclick=function(){
          var tw=weekOfDn(tDn);
          if(tw!==curW){gotoWeek(tw);refreshBlocks()}
          if(typeof lastW!=='undefined')lastW=curW;
          if(typeof selWd!=='undefined')selWd=tWd;
          if(typeof setVM==='function')setVM('day');else draw()}})(dn,dt.wd);
      r.appendChild(cell)}
    body.appendChild(r)}
  grid.appendChild(body)}
window.drawMonth=drawMonth;

function nowLine(){          // 当前时间线（只在看本周周视图时出现）
  grid.querySelectorAll('.wk-now,.wk-now-d,.wk-nt').forEach(function(e){e.remove()});
  var body=grid.querySelector('.wk-b');if(!body)return;
  var g=body.querySelector('.wk-g');
  if(g)g.querySelectorAll('.wk-tl').forEach(function(tl){tl.classList.remove('hide-near');tl.style.opacity=''});
  if(curW!==thisW)return;
  var m=nowMin();if(m<D0*60||m>=D1*60)return;
  var py=(m-D0*60)/60*HR,y=py+'px';
  var ln=el('div','wk-now');ln.style.top=y;body.appendChild(ln);
  var td=body.querySelector('.wk-c.td');if(td){var nd=el('div','wk-now-d');nd.style.top=y;td.appendChild(nd)}
  if(g){
    g.querySelectorAll('.wk-tl').forEach(function(tl){
      var ty=parseFloat(tl.style.top);
      var near=isFinite(ty)&&Math.abs(ty-py)<18;
      tl.classList.toggle('hide-near',near);
      tl.style.opacity=near?'0':''});
    var t=el('span','wk-nt',tmin(m));t.style.top=y;g.appendChild(t)}}

function wkScrollNow(){      // 只滚动 #grid 到白天常用时段（不滚动 window）
  var b=grid.querySelector('.wk-b');if(!b||!b.offsetParent)return;
  var hNow=new Date().getHours()+new Date().getMinutes()/60;
  var targetHour=(hNow>=SET.h0&&hNow<=SET.h1-1)?Math.max(SET.h0,hNow-1.5):SET.h0;
  grid.scrollTop=Math.max(0,(targetHour-D0-0.35)*HR)}

function draw(){
  refreshBlocks();
  wtitle();
  if(typeof VM!=='undefined'&&VM==='month')drawMonth();else drawGrid();
  if(typeof rf==='function')rf();
  if(typeof drawDay==='function')drawDay();
  if(typeof fabHint==='function')fabHint();
}

// ---- 新增 / 修改活动（全屏编辑页）----
var mask=document.getElementById('mask'),dn=document.getElementById('dn'),sw=document.getElementById('sw');
COLS.forEach(function(n){var i=document.createElement('i');i.className='c-'+n;i.onclick=function(){col=n;paint()};sw.appendChild(i)});
function paint(){[].forEach.call(sw.children,function(i,x){i.classList.toggle('on',COLS[x]===col)})}
var isNew=false;
var ddate=document.getElementById('ddate'),dall=document.getElementById('dall'),dtimebox=document.getElementById('dtimebox'),
    dloc=document.getElementById('dloc'),dlink=document.getElementById('dlink'),dnote=document.getElementById('dnote'),
    dclash=document.getElementById('dclash'),
    dh=document.getElementById('dh'),de=document.getElementById('de'),ddur=document.getElementById('ddur'),
    drp=document.getElementById('drp'),dun=document.getElementById('dun'),drw=document.getElementById('drw'),dxh=document.getElementById('dxh'),dxr=document.getElementById('dxr');
var DURS=[[30,'30 分'],[45,'45 分'],[60,'1 小时'],[90,'1.5 小时'],[120,'2 小时'],[180,'3 小时'],[480,'8 小时']];
var dnxc=document.getElementById('dnxc'),dtdv=document.getElementById('dtdv'),dtdw=document.getElementById('dtdw');

function curDateInfo(){
  var dnv=ddate&&ddate.value?dnFromIso(ddate.value):null;
  if(dnv===null)dnv=(cur&&cur.dn!=null)?cur.dn:dnOf(curW,cur?cur.day:0);
  return {dn:dnv,w:weekOfDn(dnv),wd:dnDate(dnv).wd}}

function edTimes(){
  var s=t2min(dh.value),t=t2min(de.value);
  if(isNaN(s)||isNaN(t))return {err:'empty'};
  var e=dnxc.checked?1440+t:t,dv=e-s;
  if(!dnxc.checked&&e===s)return {err:'equal',s:s,e:e};
  if(e<s)return {err:'rev',s:s,e:e};
  if(dv>1440)return {err:'long',s:s,e:e};
  return {s:s,e:e,d:dv}}
var ED_ERR={empty:'请选择开始和结束时间',equal:'开始和结束时间不能相同。如果活动跨午夜，请勾选「结束于次日」',
  rev:'结束时间早于开始时间。如果活动跨午夜（例如 22:00 → 次日 06:00），请勾选「结束于次日」',long:'活动最长 24 小时'};
function edSetEnd(e){
  dnxc.checked=e>=1440;de.value=min2t(e>=1440?e-1440:e)}
function durPaint(){
  var isAll=dall&&dall.checked;
  if(dtimebox)dtimebox.hidden=!!isAll;
  if(isAll){
    if(dclash){dclash.hidden=true;dclash.textContent=''}
    return}
  var r=edTimes(),dur=r.d;ddur.innerHTML='';
  DURS.forEach(function(p){var b=el('button','chip'+(dur===p[0]?' on':''),p[1]);b.type='button';
    b.onclick=function(){var s2=t2min(dh.value);if(isNaN(s2))return;var tot=s2+p[0];if(tot>1440+1439){tot=1440+1439}edSetEnd(tot);durPaint()};ddur.appendChild(b)});
  dtdv.className=r.err?'bad':'';dtdw.className=r.err?'bad':'';
  if(r.err){
    dtdv.textContent=r.err==='empty'?'--':'请选择有效时间';
    dtdw.textContent=ED_ERR[r.err];
    if(dclash){dclash.hidden=true;dclash.textContent=''}
    return}
  dtdv.textContent=fmtDur(r.d);
  dtdw.textContent=tmin(r.s)+' → '+tmin(r.e);
  var info=curDateInfo();
  var c=clashOf(info.wd,r.s,r.e,cur,info.w);
  if(dclash){
    if(c){dclash.hidden=false;dclash.textContent='⚠️ 与「'+c.t+'」时间重叠，仍可保存'}
    else{dclash.hidden=true;dclash.textContent=''}}}
var lastS=null;
dh.onchange=function(){
  var s=t2min(dh.value),e0=t2min(de.value);
  if(!isNaN(s)&&!dnxc.checked&&!isNaN(e0)&&lastS!==null&&e0>lastS){
    var tot=s+(e0-lastS);if(tot<1440)de.value=min2t(tot)}
  if(!isNaN(s))lastS=s;
  durPaint()};
de.onchange=durPaint;de.oninput=durPaint;dh.oninput=durPaint;dnxc.onchange=durPaint;
if(dall)dall.onchange=durPaint;
if(ddate)ddate.onchange=function(){moLabels();durPaint()};
drp.onchange=function(){var on=drp.value!=='0';drw.hidden=!on;dxr.hidden=!on};
function moLabels(){
  var info=curDateInfo(),wd=info.wd,n=nthOf(info.dn);
  var om=drp.querySelector('option[value=m]'),oml=drp.querySelector('option[value=ml]');
  if(om)om.textContent='每月第 '+n+' 个周'+DAYS[wd];
  if(oml)oml.textContent='每月最后一个周'+DAYS[wd]}
function applyEvMeta(obj,allDay,loc,link,note){
  if(allDay)obj.allDay=true;else delete obj.allDay;
  if(loc)obj.loc=loc;else delete obj.loc;
  if(link)obj.link=link;else delete obj.link;
  if(note)obj.note=note;else delete obj.note}
function openDlg(x,nw){
  cur=x;isNew=nw;col=x.c||'pink';dn.value=x.t||'';
  var initDn=x.dn!=null?x.dn:dnOf(curW,x.day);
  if(ddate)ddate.value=isoOf(initDn);
  var isAll=!!x.allDay;
  if(dall)dall.checked=isAll;
  if(dtimebox)dtimebox.hidden=isAll;
  if(dloc)dloc.value=x.loc||'';
  if(dlink)dlink.value=x.link||'';
  if(dnote)dnote.value=x.note||'';
  var s0=isAll?9*60:x.s,e0=isAll?10*60:x.e;
  dh.value=min2t(s0);edSetEnd(e0);lastS=s0;
  var r=x.rp;moLabels();durPaint();
  drp.value=r?(r.mo?(r.mo===-1?'ml':'m'):String(r.ev)):'0';dun.value=r&&r.un!=null?isoOf(r.un):'';drw.hidden=!r;
  dxh.checked=r?!!r.xh:true;dxr.hidden=!r;
  if(!rrOK()){[].forEach.call(drp.querySelectorAll('option[value=m],option[value=ml]'),function(o){o.disabled=true})}
  var dt=dnDate(initDn);
  document.getElementById('dt').textContent=(nw?'新增':r?'修改重复活动':'修改')+' · '+dt.m+'/'+dt.d+' 周'+DAYS[dt.wd];
  document.getElementById('dd').hidden=nw;
  document.getElementById('dd').textContent=r?'删整个系列':'删除';
  document.getElementById('ddo').hidden=!r;
  paint();mask.classList.add('show');
  var eb=mask.querySelector('.ed-body');if(eb)eb.scrollTop=0;
  setTimeout(function(){dn.focus()},50);
}
function close(){mask.classList.remove('show')}
mask.onclick=close;document.getElementById('dx').onclick=close;
document.getElementById('ds').onclick=function(){
  var t=dn.value.trim();if(!t){dn.focus();return}
  var info=curDateInfo(),targetDn=info.dn,targetW=info.w,nd=info.wd;
  var allDay=!!(dall&&dall.checked);
  var loc=dloc?dloc.value.trim():'',link=dlink?dlink.value.trim():'',note=dnote?dnote.value.trim():'';
  var rv=drp.value,un=dun.value?dnFromIso(dun.value):null,xh=dxh.checked,s=0,e=0;
  if(!allDay){
    var tm=edTimes();if(tm.err){showToast(ED_ERR[tm.err]);return}
    s=tm.s;e=tm.e}
  var ev=(rv==='m'||rv==='ml')?0:+rv,mo=rv==='m'?nthOf(targetDn):rv==='ml'?-1:0,rep=ev||mo;
  if(rep&&un!==null&&un<targetDn){showToast('“重复到”的日期不能早于这次活动的日期');return}
  var r=cur.rp;
  if(r){                                   // 正在编辑一个重复系列
    if(!rep){                              // 改为不重复：删掉系列，只在目标周留一个
      RP=RP.filter(function(z){return z!==r});
      var single={day:nd,s:s,e:e,t:t,c:col};applyEvMeta(single,allDay,loc,link,note);
      if(targetW===curW)data.push(single);
      else{WK[targetW]=WK[targetW]||[];WK[targetW].push(single);saveWeek(targetW)}}
    else{
      var shift=targetDn-cur.dn;
      r.a0+=shift;r.sk=(r.sk||[]).map(function(v){return v+shift});
      r.day=nd;r.s=s;r.e=e;r.t=t;r.c=col;r.ev=ev;r.mo=mo;r.un=un;r.xh=xh;if(!mo)delete r.mo;
      applyEvMeta(r,allDay,loc,link,note)}
    rpSave();save();
    if(targetW!==curW){showToast('已保存并跳转至 '+(dnDate(targetDn).m)+'/'+(dnDate(targetDn).d));go2(targetW)}else draw();
    close();return}
  if(rep){                                 // 单次活动改为重复
    if(!isNew){data=data.filter(function(z){return z!==cur});save()}
    var nr={id:uid(),day:nd,s:s,e:e,t:t,c:col,a0:targetDn,ev:ev,un:un,sk:[],xh:xh};
    if(mo)nr.mo=mo;applyEvMeta(nr,allDay,loc,link,note);
    RP.push(nr);rpSave();
    if(targetW!==curW){showToast('已保存并跳转至 '+(dnDate(targetDn).m)+'/'+(dnDate(targetDn).d));go2(targetW)}else draw();
    close();return}
  // 普通手动事件（支持跨周移动并保留完成标记）
  var oldK=!isNew?kk(cur,curW):null,wasDone=oldK?!!DN[oldK]:false;
  if(!isNew&&targetW!==curW){
    data=data.filter(function(z){return z!==cur});
    save();
    cur.t=t;cur.c=col;cur.day=nd;cur.s=s;cur.e=e;delete cur.a;applyEvMeta(cur,allDay,loc,link,note);
    WK[targetW]=WK[targetW]||[];WK[targetW].push(cur);saveWeek(targetW);
    if(wasDone){delete DN[oldK];DN[kk(cur,targetW)]=1;put2(K_DN,DN)}
    close();
    showToast('已移至 '+(dnDate(targetDn).m)+'/'+(dnDate(targetDn).d));
    go2(targetW);return}
  if(wasDone)delete DN[oldK];
  cur.t=t;cur.c=col;cur.day=nd;cur.s=s;cur.e=e;delete cur.a;applyEvMeta(cur,allDay,loc,link,note);
  if(isNew)data.push(cur);
  if(wasDone){DN[kk(cur,curW)]=1;put2(K_DN,DN)}
  save();draw();close()};
document.getElementById('dd').onclick=async function(){
  if(cur.rp){if(!(await askConfirm('删除整个重复系列？（只想删这一周，请点“只删本周”）',{okText:'删除系列',danger:true})))return;RP=RP.filter(function(z){return z!==cur.rp});rpSave()}
  else data=data.filter(function(x){return x!==cur});
  save();draw();close()};
document.getElementById('ddo').onclick=function(){
  var r=cur.rp;if(!r)return;(r.sk=r.sk||[]).push(cur.dn);rpSave();draw();close()};

// 点一个“前一天跨午夜延伸过来的尾巴”：原活动可能在上一周，先切到那一周再编辑
function openItem(x,w){if(w!==undefined&&w!==curW)go2(w);openDlg(x,false)}

// ---- 切换周 / 月 / 跳到某一天 ----
function go2(w){gotoWeek(w);syncMonthFromCurW();draw()}
document.getElementById('wp').onclick=function(){
  if(typeof VM!=='undefined'&&VM==='month'){
    mthM--;if(mthM<0){mthM=11;mthY--}
    gotoWeek(weekOfDn(dnFromIso(mthY+'-'+pad2(mthM+1)+'-01')));draw();return}
  go2(curW-1)};
document.getElementById('wn').onclick=function(){
  if(typeof VM!=='undefined'&&VM==='month'){
    mthM++;if(mthM>11){mthM=0;mthY++}
    gotoWeek(weekOfDn(dnFromIso(mthY+'-'+pad2(mthM+1)+'-01')));draw();return}
  go2(curW+1)};
document.getElementById('wn0').onclick=function(){
  mthY=d.getFullYear();mthM=d.getMonth();
  go2(thisW);
  if((typeof VM==='undefined'||VM!=='month')&&typeof wkScrollNow==='function'&&grid.offsetParent)wkScrollNow()};
var wj=document.getElementById('wjump');
document.getElementById('wt').onclick=function(){
  wj.value=(typeof VM!=='undefined'&&VM==='month')?(mthY+'-'+pad2(mthM+1)+'-01'):isoOf(wsDn(curW));
  try{wj.showPicker()}catch(e){wj.focus();wj.click()}};
wj.onchange=function(){
  var n=dnFromIso(wj.value);
  if(n!==null){var dt=dnDate(n);mthY=dt.y;mthM=dt.m-1;go2(weekOfDn(n))}};
document.getElementById('ttsel').onchange=function(){TTS.active=this.value;ttSave();location.reload()};

// ---- 「⋯」菜单：次要操作（导出图片 / 复制到下周 / 折叠周末 / 清空）----
var wpop=document.getElementById('wpop'),wmore=document.getElementById('wmore'),wkcb=el('button',null,'');
wpop.insertBefore(wkcb,document.getElementById('clr'));
function popShow(on){wpop.hidden=!on;wmore.setAttribute('aria-expanded',on?'true':'false');if(on)wkcb.textContent=SET.wkc?'展开周末列':'折叠周末列'}
wmore.onclick=function(ev){ev.stopPropagation();popShow(wpop.hidden)};
document.addEventListener('click',function(ev){if(!wpop.hidden&&!wpop.contains(ev.target))popShow(false)});
document.addEventListener('keydown',function(ev){if(ev.key==='Escape')popShow(false)});
wkcb.onclick=function(){SET.wkc=!SET.wkc;saveSet();popShow(false);if(typeof VM!=='undefined'&&VM==='month')drawMonth();else drawGrid();var c=document.getElementById('vwkc');if(c)c.checked=!!SET.wkc};
document.getElementById('wcp').onclick=async function(){
  popShow(false);
  var nx=curW+1;if(!data.length){showToast('本周还没有手动安排可以复制');return}
  if((WK[nx]||[]).length&&!(await askConfirm('下一周已有安排，要追加复制进去吗？',{okText:'追加复制'})))return;
  WK[nx]=WK[nx]||[];
  data.forEach(function(x){
    var y={day:x.day,s:x.s,e:x.e,t:x.t,c:x.c};
    if(x.a)y.a=x.a;if(x.allDay)y.allDay=true;if(x.loc)y.loc=x.loc;if(x.link)y.link=x.link;if(x.note)y.note=x.note;
    if(!WK[nx].some(function(z){return z.day===y.day&&z.s===y.s&&z.t===y.t&&!!z.allDay===!!y.allDay}))WK[nx].push(y)});
  save();saveWeek(nx);showToast('已复制到下周');go2(nx)};
document.getElementById('clr').onclick=async function(){
  popShow(false);
  if(!data.length){showToast('本周没有手动安排');return}
  if(!(await askConfirm('清空本周的 '+data.length+' 项手动安排？\n（固定课表和重复活动不受影响，清空后无法恢复）',{title:'清空本周',okText:'清空',danger:true})))return;
  data=[];save();draw();showToast('已清空本周手动安排')};

;
/* === js/dayview.js === */
// 日视图（窄屏默认）：日期条 + 当天列表 + 「进行中 / 下一项」倒计时 + 日/周/月切换 + ＋菜单。
// 宽屏（≥768px）：左侧周/月视图，右侧当天详情。
var VM='day';try{var _vm=localStorage.getItem('mochi-sync-vm');VM=(_vm==='week'||_vm==='month')?_vm:'day'}catch(e){}
var selWd=null,lastW=null,pendSel=null;
var WIDE=window.matchMedia?window.matchMedia('(min-width:768px)'):{matches:false};
document.documentElement.setAttribute('data-dens',SET.dens||'std');

function defSel(){var vd=visDays();return(curW===thisW&&vd.indexOf(todayIdx)>=0)?todayIdx:vd[0]}
function nowMin(){var n=new Date();return n.getHours()*60+n.getMinutes()}
function fmtDur(m){m=Math.max(1,Math.round(m));if(m<60)return m+' 分钟';var h=Math.floor(m/60),r=m%60;return h+' 小时'+(r?' '+r+' 分钟':'')}
function isBlank(){return !FX.length&&!RP.length&&!Object.keys(WK).some(function(w){return (WK[w]||[]).length})}
function fabHint(){var f=document.getElementById('fab');if(f)f.classList.toggle('hint',isBlank())}

function safeEvLink(u){
  u=String(u||'').trim();if(!u)return '';
  if(/^https?:\/\//i.test(u)||u.charAt(0)==='/')return u;
  if(/^[a-z][a-z0-9+.-]*:/i.test(u))return '';
  return 'https://'+u}

// 课程的副标题：按「视图」设置决定显示教室 / 老师
function lessonMeta(l){return [SET.sr?(l.bld||'')+(l.room||''):'',SET.st?l.teacher:'',l.type!=='课'?l.type:''].filter(Boolean).join(' · ')}

// 某一天的全部项目（手动安排 + 重复活动 + 固定课程），按开始时间排序（全天事件置顶）
function itemsOf(wd){
  var out=[];
  data.forEach(function(x){if(x.day!==wd)return;out.push({s:x.s,e:x.e,t:x.t,c:x.c,kind:'m',x:x,allDay:!!x.allDay,loc:x.loc||'',note:x.note||'',link:x.link||'',done:!!DN[kk(x)]})});
  RPW.forEach(function(x){if(x.day!==wd)return;out.push({s:x.s,e:x.e,t:'🔁 '+x.t,c:x.c,kind:'r',x:x,allDay:!!x.allDay,loc:x.loc||'',note:x.note||'',link:x.link||'',done:!!DN[kk(x)]})});
  FXW.forEach(function(x){if(x.day!==wd)return;var l=x.les;
    out.push({s:l.s,e:l.e,t:(l.type==='考试'?'📝 ':'🏫 ')+x.t,c:l.c,kind:'f',les:l,meta:lessonMeta(l),allDay:false})});
  spillBlocks(dnOf(curW,wd)).forEach(function(b){out.push({s:0,e:b.e,t:'↩ '+b.t,c:b.c,kind:b.k,x:b.x,sp:true,w:b.w,allDay:false,loc:(b.x&&b.x.loc)||'',note:(b.x&&b.x.note)||'',link:(b.x&&b.x.link)||'',done:!!DN[kk(b.x,b.w)]})});
  out.sort(function(a,b){if(!!a.allDay!==!!b.allDay)return a.allDay?-1:1;return a.s-b.s||a.e-b.e});
  return out}

function greet(){
  var h=new Date().getHours(),g;
  if(window.LANG==='en'){
    g=h<12?'Good morning ☀️':h<18?'Good afternoon 🌤️':'Good evening 🌙';
  }else if(window.LANG==='ms'){
    g=h<12?'Selamat pagi ☀️':h<14?'Selamat tengah hari ☀️':h<18?'Selamat petang 🌤️':'Selamat malam 🌙';
  }else{
    g=h<12?'早上好 ☀️':h<14?'中午好 ☀️':h<18?'下午好 🌤️':'晚上好 🌙';
  }
  var ge=document.getElementById('greet');if(ge)ge.textContent=g;
  var tdn=document.getElementById('tdn');if(tdn)tdn.textContent=new Date().getDate()}

// 「进行中 / 下一项」卡片（只在看本周时显示）
function drawNow(){
  var box=document.getElementById('dnow');if(!box)return;box.innerHTML='';
  if(curW!==thisW||hiddenDay(todayIdx)){box.hidden=true;return}
  box.hidden=false;
  var all=itemsOf(todayIdx).filter(function(i){return !i.allDay}),L=all.filter(function(i){return !i.done}),n=nowMin();
  var go=L.filter(function(i){return i.s<=n&&n<i.e})[0],nx=L.filter(function(i){return i.s>n})[0];
  if(go){
    box.appendChild(el('small',null,'进行中'));box.appendChild(el('b',null,go.t));
    var gm=go.meta||go.loc||'';
    box.appendChild(el('small',null,tmin(go.s)+'–'+tmin(go.e)+' · 还剩 '+fmtDur(go.e-n)+(gm?' · '+gm:'')));
    var pb=el('div','pb'),bar=el('i');bar.style.width=Math.min(100,Math.max(0,(n-go.s)/(go.e-go.s)*100))+'%';pb.appendChild(bar);box.appendChild(pb)}
  else if(nx){
    box.appendChild(el('small',null,'下一项'));box.appendChild(el('b',null,nx.t));
    var nm=nx.meta||nx.loc||'';
    box.appendChild(el('small',null,tmin(nx.s)+' 开始 · '+(nx.s-n<=180?fmtDur(nx.s-n)+'后':'今天')+(nm?' · '+nm:'')))}
  else box.appendChild(el('b',null,all.length?'今天的安排都结束了 🎉':'今天没有定时安排 ☕'))}

function drawStrip(){
  var s=document.getElementById('dstrip');if(!s)return;s.innerHTML='';
  visDays().forEach(function(wd){
    var dt=wkDay(curW,wd),b=el('button','dd'+(wd===selWd?' on':'')+(curW===thisW&&wd===todayIdx?' td':''));
    b.appendChild(el('span','w','周'+DAYS[wd]));b.appendChild(el('span','n',String(dt.d)));
    b.appendChild(el('i',itemsOf(wd).length?'dot':'dot e'));
    b.onclick=function(){selWd=wd;drawDay()};s.appendChild(b)})}

// 新增一项：在选中的这一天找一个空档（今天从现在之后开始），默认 1 小时
function addOnDay(){
  var isT=curW===thisW&&selWd===todayIdx,sn=SET.snap||15,from=isT?Math.max(H0*60,Math.ceil((nowMin()+1)/sn)*sn):H0*60,s=null,t;
  for(t=from;t+60<=H1*60&&s===null;t+=sn)if(free(selWd,t,t+60))s=t;
  for(t=H0*60;t+60<=H1*60&&s===null;t+=sn)if(free(selWd,t,t+60))s=t;
  if(s===null)s=Math.min(from,H1*60-60);
  openDlg({day:selWd,s:s,e:s+60,t:'',c:'pink'},true)}

// 紧凑空状态提示（不再渲染巨大猫插画）
function emptyCTA(){
  var b=el('div','dempty compact');
  b.appendChild(el('span',null,'还没有安排，点右上或 ＋ 开始添加'));
  return b}

// 日视图顶部的全天事件条 (#allday-d)
function drawAllDayDay(list){
  var bar=document.getElementById('allday-d');if(!bar)return;
  bar.innerHTML='';
  if(!list.length){bar.hidden=true;return}
  bar.hidden=false;
  bar.appendChild(el('span','ad-lbl','全天'));
  var wrap=el('div','ad-list');
  list.forEach(function(i){
    var p=el('button','ad-pill c-'+i.c+(i.done?' dn':''));
    p.type='button';
    p.appendChild(el('span','ad-t',i.t));
    if(i.loc)p.appendChild(el('small','ad-loc','📍 '+i.loc));
    p.onclick=function(){openItem(i.x,i.sp?i.w:undefined)};
    wrap.appendChild(p)});
  bar.appendChild(wrap)}

function drawList(){
  var box=document.getElementById('dlist');if(!box)return;box.innerHTML='';
  var all=itemsOf(selWd),ad=all.filter(function(i){return i.allDay}),L=all.filter(function(i){return !i.allDay});
  var dt=wkDay(curW,selWd),isT=curW===thisW&&selWd===todayIdx,n=nowMin();
  drawAllDayDay(ad);
  box.appendChild(el('div','dh0',dt.m+'月'+dt.d+'日 · 星期'+DAYS[selWd]+(isT?'（今天）':'')));
  if(!L.length){
    var e=el('div','dempty compact');
    e.appendChild(el('div',null,ad.length?'今天没有具体时段的安排 ☕':'这天还没有安排 ☕'));
    var ab=el('button','chip','＋ 添加安排');ab.onclick=addOnDay;e.appendChild(ab);
    box.appendChild(e);return}
  L.forEach(function(i){
    var r=el('div','lc'+(isT&&!i.done&&i.s<=n&&n<i.e?' now':'')+(i.done?' dn':'')),
        tm=el('div','tmc'),cd=el('div','cd c-'+i.c+(i.kind==='f'?' fxc':'')),tx=el('div','tx');
    tm.appendChild(el('b',null,tmin(i.s)));tm.appendChild(el('small',null,tmin(i.e)));
    tx.appendChild(el('b',null,i.t));
    if(i.meta)tx.appendChild(el('small',null,i.meta));
    if(i.loc)tx.appendChild(el('small','ev-loc','📍 '+i.loc));
    if(i.note){var sn=el('small','ev-note',i.note);tx.appendChild(sn)}
    var href=safeEvLink(i.link);
    if(href){
      var a=el('a','ev-link','🔗 '+(i.link.length>32?i.link.slice(0,30)+'…':i.link));
      a.href=href;a.target='_blank';a.rel='noopener';
      a.onclick=function(ev){ev.stopPropagation()};
      tx.appendChild(a)}
    cd.appendChild(tx);
    if(i.kind!=='f'){
      var ck=el('button','ck',i.done?'✓':'');ck.setAttribute('aria-label','完成');
      ck.onclick=function(ev){ev.stopPropagation();var dk=i.sp?kk(i.x,i.w):kk(i.x);if(DN[dk])delete DN[dk];else DN[dk]=1;put2(K_DN,DN);draw()};
      cd.appendChild(ck)}
    cd.onclick=function(){if(i.kind==='f')openLesson(i.les);else openItem(i.x,i.sp?i.w:undefined)};
    r.appendChild(tm);r.appendChild(cd);box.appendChild(r)})}

// 课表页右侧 / 底部的「近期任务」小结（点一下去任务页）
function drawSideHw(){
  var box=document.getElementById('sidehw');if(!box)return;box.innerHTML='';
  if(typeof HW==='undefined')return;
  var t=isoOf(todayDn),L=HW.filter(function(h){return !h.done}).sort(function(a,b){return (a.due||'9')<(b.due||'9')?-1:1}).slice(0,3);
  if(!L.length)return;
  box.appendChild(el('h3','hss','📝 近期任务'));
  L.forEach(function(h){
    var r=el('button','mrow sm'),m=el('div'),b=el('b',null,h.t),s=el('small',null,(h.sb?h.sb+' · ':'')+(h.due?(h.due<t?'已逾期 · ':'')+dueLabel(h.due):'没有截止日期'));
    if(h.due&&h.due<t)s.classList.add('over');
    m.appendChild(b);m.appendChild(s);r.appendChild(m);r.appendChild(el('i',null,'›'));r.onclick=function(){showView('hw')};box.appendChild(r)})}

function drawDay(){
  if(lastW!==curW){lastW=curW;selWd=pendSel!=null?pendSel:defSel();pendSel=null}
  if(visDays().indexOf(selWd)<0)selWd=defSel();
  var v=document.getElementById('v-tt');
  if(v){
    v.classList.toggle('vm-day',VM==='day');
    v.classList.toggle('vm-week',VM==='week');
    v.classList.toggle('vm-month',VM==='month')}
  var bD=document.getElementById('vmd'),bW=document.getElementById('vmw'),bM=document.getElementById('vmm');
  if(bD)bD.classList.toggle('on',VM==='day');
  if(bW)bW.classList.toggle('on',VM==='week');
  if(bM)bM.classList.toggle('on',VM==='month');
  greet();drawNow();drawStrip();drawList();drawSideHw()}

function setVM(m){
  if(m!=='day'&&m!=='week'&&m!=='month')m='day';
  VM=m;try{localStorage.setItem('mochi-sync-vm',m)}catch(e){}
  if(m==='month'&&typeof syncMonthFromCurW==='function')syncMonthFromCurW();
  if(typeof draw==='function')draw();else drawDay();
  if(m==='week'&&typeof wkScrollNow==='function')setTimeout(wkScrollNow,30)}
var _vmd=document.getElementById('vmd'),_vmw=document.getElementById('vmw'),_vmm=document.getElementById('vmm');
if(_vmd)_vmd.onclick=function(){setVM('day')};
if(_vmw)_vmw.onclick=function(){setVM('week')};
if(_vmm)_vmm.onclick=function(){setVM('month')};
var _wn0=document.getElementById('wn0');
if(_wn0)_wn0.addEventListener('click',function(){selWd=defSel();drawDay()});

// ＋ 菜单：手动添加 / 添加固定课程 / 一句话 AI / 拍照导入
(function(){
  var fab=document.getElementById('fab'),m=document.getElementById('fabm');
  if(!fab||!m)return;
  function show(on){m.hidden=!on;fab.setAttribute('aria-expanded',on?'true':'false');fab.classList.toggle('open',on)}
  fab.onclick=function(ev){ev.stopPropagation();show(m.hidden)};
  document.addEventListener('click',function(ev){if(!m.hidden&&!m.contains(ev.target))show(false)});
  document.addEventListener('keydown',function(ev){if(ev.key==='Escape')show(false)});
  var fm0=document.getElementById('fm0'),fm1=document.getElementById('fm1'),fm2=document.getElementById('fm2'),fm3=document.getElementById('fm3');
  if(fm0)fm0.onclick=function(){show(false);addOnDay()};
  if(fm3)fm3.onclick=function(){show(false);if(typeof openLesson==='function')openLesson(null)};
  if(fm1)fm1.onclick=function(){show(false);if(typeof openAI==='function')openAI('quick')};
  if(fm2)fm2.onclick=function(){show(false);if(typeof openAI==='function')openAI('photo')};
  window.fabClose=function(){show(false)};
})();

// 可选顶栏「今天」按钮（如不存在则安全跳过）
var _tdp=document.getElementById('tdp');
if(_tdp)_tdp.onclick=function(){
  if(typeof showView==='function')showView('tt');
  if(curW!==thisW)go2(thisW);selWd=defSel();drawDay();
  if((VM==='week'||WIDE.matches)&&VM!=='month'&&typeof wkScrollNow==='function')wkScrollNow()};

// 左右滑动切换前一天 / 后一天（滑到本周尽头就翻到相邻一周）
function stepDay(k){
  var vd=visDays(),i=vd.indexOf(selWd)+k;
  if(i>=0&&i<vd.length){selWd=vd[i];drawDay();return}
  pendSel=k>0?vd[0]:vd[vd.length-1];go2(curW+k)}
(function(){
  var box=document.getElementById('dlist'),x0=null,y0=null;
  if(!box)return;
  box.addEventListener('touchstart',function(e){var t=e.touches[0];x0=t.clientX;y0=t.clientY},{passive:true});
  box.addEventListener('touchend',function(e){
    if(x0===null)return;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;
    if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5)return;stepDay(dx<0?1:-1)},{passive:true})})();

// 桌面端首次加载自动滚到白天常用时段
if(WIDE.matches)setTimeout(function(){if(VM!=='month'&&typeof wkScrollNow==='function')wkScrollNow()},60);

// 每 30 秒刷新倒计时和红线
setInterval(function(){if(!document.hidden){drawNow();drawList();if(VM!=='month'&&typeof nowLine==='function')nowLine()}},30000);

;
/* === js/log.js === */
// 整周重排：一次性安排交给 AI（失败时用本地规则）并重排。界面在「AI 助手 → 整周重排」（ai.js），这里只放逻辑。
  var NUM={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'两':2};
  function num(x){if(/^\d+$/.test(x))return +x;if(x.length===1)return NUM[x];if(x.length===2&&x[0]==='十')return 10+NUM[x[1]];if(x.length===2&&x[1]==='十')return NUM[x[0]]*10;return 0}
  // 时间：3点 / 3点半 / 3点15分 / 三点一刻 / 15:30，可带 上午 下午 晚上 …
  var TIME_RE=/(上午|早上|中午|下午|晚上|傍晚)?\s*(\d{1,2}|[一二三四五六七八九十两]{1,3})\s*(?:点钟?|时|:|：)\s*(半|一刻|三刻|\d{1,2})?\s*分?/;
  var TIME_G=new RegExp(TIME_RE.source,'g');
  var DUR_G=/(?:(?:\d+(?:\.\d+)?|[一二三四五六七八九十两]+)\s*个?\s*(?:半)?\s*小时|半小时|\d+\s*分钟)(?:半)?/g;
  function durOf(c){
    var m;if((m=c.match(/(\d+)\s*分钟/)))return +m[1];
    if(/一个半小时/.test(c))return 90;if(/半小时/.test(c))return 30;
    if((m=c.match(/(\d+(?:\.\d+)?|[一二三四五六七八九十两]+)\s*个?\s*小时/))){var v=/^[\d.]+$/.test(m[1])?parseFloat(m[1]):num(m[1]);return v>0?Math.round(v*60):0}
    return 0}
  function parse(clause){
    var day=-1,m;
    if((m=clause.match(/(?:周|礼拜|星期)([一二三四五六日天1-7])/))){var c=m[1];day=(c==='日'||c==='天'||c==='7')?6:(NUM[c]||+c)-1}
    else if(/今天/.test(clause))day=todayIdx;else if(/明天/.test(clause))day=todayIdx+1;else if(/后天/.test(clause))day=todayIdx+2;
    if(day<0||day>6)return null;
    var s=14*60,t=clause.match(TIME_RE);
    if(t){var h=num(t[2]),mi=0,q=t[3];
      if(q==='半')mi=30;else if(q==='一刻')mi=15;else if(q==='三刻')mi=45;else if(q)mi=Math.min(59,+q);
      if(/(下午|晚上|傍晚)/.test(t[1]||'')&&h<12)h+=12;if(t[1]==='中午'&&h<11)h+=12;s=h*60+mi}
    else if(/早上|上午/.test(clause))s=9*60;else if(/中午/.test(clause))s=12*60;else if(/晚上|晚饭/.test(clause))s=19*60;
    var dur=durOf(clause)||(/考试|比赛|旅行|聚会|看电影/.test(clause)?180:120);
    s=Math.max(H0*60,Math.min(s,H1*60-30));var e=Math.min(s+dur,H1*60);
    var ti=clause.replace(/(这|下)?(周|礼拜|星期)[一二三四五六日天1-7]|今天|明天|后天/g,'').replace(TIME_G,'').replace(DUR_G,'').replace(/^[\s,，我有要会想去和与跟]+/,'').replace(/[。！!]/g,'').trim()||'活动';
    var ic=/球|跑|运动|健身|游泳|比赛/.test(ti)?'🏃 ':/吃|饭|聚|火锅/.test(ti)?'🍽️ ':/考/.test(ti)?'📝 ':'📌 ';
    return {day:day,s:s,e:e,t:ic+ti.slice(0,12),c:/考/.test(ti)?'pink':/球|跑|运动|比赛/.test(ti)?'lemon':'peach'};
  }
  // 给 x 找一个新位置（同样时长，离原来最近；今天以后的天里找）
  function relocate(x){
    var dur=x.e-x.s;
    for(var dd=0;dd<7;dd++){var day=(x.day+dd)%7,best=null;
      for(var t=H0*60;t+dur<=H1*60;t+=15){
        if(!free(day,t,t+dur,x))continue;
        var dist=Math.abs(t-x.s);if(best===null||dist<best.d)best={t:t,d:dist}}
      if(best!==null){x.day=day;x.s=best.t;x.e=best.t+dur;return true}}
    return false;
  }
  function addEvent(ev){
    var moved=[];
    data.filter(function(x){return x.day===ev.day&&ovl(x,ev)}).forEach(function(x){
      data.push(ev);                       // 暂时放入新活动，避免挪回原位
      var ok=relocate(x);
      data.pop();
      if(ok)moved.push('「'+x.t+'」→周'+DAYS[x.day]+' '+tmin(x.s));
      else{data=data.filter(function(y){return y!==x});moved.push('「'+x.t+'」排不下，已暂时移除')}
    });
    data.push(ev);
    return moved;
  }
  function localPlan(txt,say){
    var raw=txt.split(/[，,；;。\n]+/).filter(Boolean),cl=[],n=0,miss=[];
    raw.forEach(function(c){      // “…打球，一个半小时”：只有时长 / 时间、没有日期的片段，并回上一句
      var hasDay=/(?:周|礼拜|星期)[一二三四五六日天1-7]|今天|明天|后天/.test(c);
      if(!hasDay&&cl.length&&(durOf(c)||TIME_RE.test(c)))cl[cl.length-1]+='，'+c;else cl.push(c)});
    cl.forEach(function(c){var ev=parse(c);if(!ev){miss.push(c);return}
      var mv=addEvent(ev);n++;
      say('✅ 周'+DAYS[ev.day]+' '+tmin(ev.s)+'–'+tmin(ev.e)+' '+ev.t+(mv.length?'；已重排 '+mv.join('、'):''))});
    if(miss.length)say('🤔 没看懂时间：'+miss.join('、')+'（请写“周六”“明天”等）');
    if(n){save();draw()}
  }
  function str14(v){return String(v).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,14)}
  // 校验 AI / 本机模型给的整周安排（既认新格式 s/e 分钟，也认旧格式 h/len）：任何一条不合格就整体放弃，退回本地规则
  function clean(l){
    if(!Array.isArray(l))return null;var out=[];
    for(var i=0;i<l.length;i++){var x=l[i]||{},day=+x.day,s,e;
      if(x.s!=null){s=Math.round(+x.s);e=Math.round(+x.e)}else{s=Math.round(+x.h*60);e=s+Math.round(+x.len*60)}
      if(!(day>=0&&day<=6)||day%1||!isFinite(s)||!isFinite(e)||e<=s||e-s>240||s<D0*60||e>D1*60||!x.t||hiddenDay(day))return null;
      if(fxHit(day,s,e))return null;
      var o={day:day,s:s,e:e,t:str14(x.t),c:COLS.indexOf(x.c)>=0?x.c:'peach'};
      if(out.some(function(y){return y.day===o.day&&ovl(y,o)}))return null;out.push(o)}
    return out}
  // 整周重排：云端 AI → 本地规则。say(文字) 用来显示进度和说明。
  async function replan(txt,say,onDone){
    var body={text:txt,events:data.map(function(x){return {day:x.day,s:x.s,e:x.e,t:x.t,c:x.c}}),today:(curW===thisW?todayIdx:-1),hours:[H0,H1],fixed:fixedForAI(),
      hidden:DAYS.filter(function(n,i){return hiddenDay(i)}).map(function(n){return '周'+n}),
      week:isoOf(wsDn(curW))+' 起的一周（一周从周'+DAYS[SET.ws]+'开始，列顺序：'+visDays().map(function(i){return DAYS[i]}).join('')+'）',
      homework:(typeof hwPending==='function'?hwPending():[])},j;
    try{
      j=await apiPost('/api/plan',body,60000);
      var ev=clean(j.events);
      if(!ev)throw new Error('AI 的结果排到了固定时段/隐藏的日子，或格式不对');
      data=ev;save();draw();
      say('🤖 AI 已重排');(j.notes||[]).slice(0,4).forEach(function(n){say('💡 '+String(n).slice(0,60))});
    }catch(e){
      say('🔌 AI 未连接（'+apiErr(e)+'），先用本地规则排');
      localPlan(txt,say);
    }
    if(onDone)onDone()}

;
/* === js/remind.js === */
// 提醒与课表页顶部提示（支持具体日期 YYYY-MM-DD，兼容旧版仅含星期的提醒）
  var RM=[];
  try{RM=JSON.parse(localStorage.getItem('mochi-rm')||'[]')}catch(e){}
  function rmMatchesToday(m,todayIso){
    if(m.date)return m.date===todayIso;
    return +m.day===todayIdx}
  function rRm(){
    var box=document.getElementById('rml');if(!box)return;
    box.innerHTML='';
    if(!RM.length)box.appendChild(el('div','msg','点下面“加一条提醒”～'));
    RM.forEach(function(m,i){var r=el('div','tp rm');
      var cb=el('input');cb.type='checkbox';cb.checked=!!m.d;cb.setAttribute('aria-label','完成');cb.onchange=function(){m.d=cb.checked;put2('mochi-rm',RM);bnr()};
      var t=el('input');t.type='text';t.value=m.t||'';t.placeholder='要提醒自己什么？';t.setAttribute('aria-label','提醒内容');t.oninput=function(){m.t=t.value;put2('mochi-rm',RM)};
      var dt=el('input');dt.type='date';dt.value=m.date||'';dt.setAttribute('aria-label','日期');
      dt.onchange=function(){m.date=dt.value||'';var dnv=m.date?dnFromIso(m.date):null;m.day=dnv!==null?dnDate(dnv).wd:-1;put2('mochi-rm',RM);bnr()};
      var tm=el('input');tm.type='time';tm.value=m.tm||'';tm.setAttribute('aria-label','时间');tm.onchange=function(){m.tm=tm.value;put2('mochi-rm',RM);bnr()};
      var x=el('button',null,'×');x.setAttribute('aria-label','删除提醒');x.onclick=function(){RM.splice(i,1);put2('mochi-rm',RM);rRm();bnr()};
      r.appendChild(el('span',null,(i+1)+'.'));[cb,t,dt,tm,x].forEach(function(e){r.appendChild(e)});box.appendChild(r)});
  }
  document.getElementById('rma').onclick=function(){RM.push({t:'',date:isoOf(todayDn),day:todayIdx,tm:'',d:false});put2('mochi-rm',RM);rRm();bnr()};
  function bnr(){
    var b=document.getElementById('bn');if(!b)return;
    var todayIso=isoOf(todayDn);
    var n=thisEvents().filter(function(x){return x.day===todayIdx&&!DN[kk(x,thisW)]}).length+RM.filter(function(m){return !m.d&&rmMatchesToday(m,todayIso)}).length;
    var now=pad2(new Date().getHours())+':'+pad2(new Date().getMinutes());
    var od=RM.filter(function(m){
      if(m.d||!m.tm)return false;
      if(m.date)return m.date<todayIso||(m.date===todayIso&&m.tm<=now);
      return +m.day===todayIdx&&m.tm<=now})[0];
    var ex='';var hn=(typeof hwDue==='function')?hwDue():null;
    if(hn&&(hn.over||hn.today))ex+='　📝 任务：'+(hn.over?'逾期 '+hn.over+' 项 ':'')+(hn.today?'今天截止 '+hn.today+' 项':'');
    var had=thisEvents().filter(function(x){return x.day===todayIdx}).length+RM.filter(function(m){return rmMatchesToday(m,todayIso)}).length+(typeof fxBlocks==='function'?fxBlocks(thisW).filter(function(x){return x.day===todayIdx}).length:0);
    var head=od?'⏰ 该做啦：'+od.t:(n?'📌 今天还有 '+n+' 件事要完成，加油！':(had?'🎉 今天的事都完成啦！':'')),
        msg=head?head+ex:ex.replace(/^\s+/,'');
    b.textContent=msg;b.title=msg}
  rf=function(){bnr()};

;
/* === js/store.js === */
// 本地附件（照片 / 文件）：Dexie 封装 IndexedDB。文件本体只在这台设备；登录云同步后会上传到 Supabase Storage。
var FDB=null,MAXF=15*1024*1024;
try{if(typeof Dexie==='function'){FDB=new Dexie('mochi-files');FDB.version(1).stores({files:'id,hw'});
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}}catch(e){FDB=null}
function fileOK(){return !!FDB}
function fmtSize(n){return n>1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round(n/1024))+'KB'}
function shrinkImg(file,max,q){return new Promise(function(ok){   // 照片压到最长边 1600px，省空间
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)||!window.createImageBitmap){ok(file);return}
  createImageBitmap(file).then(function(bm){
    var s=Math.min(1,max/Math.max(bm.width,bm.height));if(s===1&&file.size<600*1024){ok(file);return}
    var c=document.createElement('canvas');c.width=Math.round(bm.width*s);c.height=Math.round(bm.height*s);
    c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
    c.toBlob(function(b){ok(b&&b.size<file.size?b:file)},'image/jpeg',q)
  }).catch(function(){ok(file)})})}
async function fileAdd(hwId,file){
  if(!FDB)throw new Error('这个浏览器不支持本地附件');
  var b=await shrinkImg(file,1600,.82);
  if(b.size>MAXF)throw new Error('「'+file.name+'」超过 15MB');
  var id=uid()+uid(),rec={id:id,hw:hwId,name:file.name.slice(0,60),type:b.type||file.type||'application/octet-stream',size:b.size,blob:b,ts:Date.now(),up:0};
  await FDB.files.put(rec);return {id:id,name:rec.name,type:rec.type,size:rec.size}}
async function fileBlob(m,hwId){
  var r=FDB&&await FDB.files.get(m.id);if(r&&r.blob)return r.blob;
  if(window.cloud&&cloud.user()){var b=await cloud.download(m.id);
    if(FDB)await FDB.files.put({id:m.id,hw:hwId||'',name:m.name,type:m.type,size:m.size,blob:b,ts:Date.now(),up:1});return b}
  throw new Error('这台设备上没有这个文件（登录云同步后可以下载）')}
function fileDel(id){try{if(FDB)FDB.files.delete(id)}catch(e){}if(window.cloud)cloud.delFile(id)}
async function fileOpen(m,hwId){
  var w=window.open('','_blank');                 // 先同步开窗，避免被浏览器拦截
  try{var b=await fileBlob(m,hwId),u=URL.createObjectURL(b);
    if(w&&!w.closed)w.location.href=u;
    else{var a=document.createElement('a');a.href=u;a.download=m.name;document.body.appendChild(a);a.click();a.remove()}
    setTimeout(function(){URL.revokeObjectURL(u)},60000)
  }catch(e){if(w)w.close();showToast(String(e.message||e))}}
// 把还没上传的文件传到云端（已登录时）
window.fileFlush=async function(){
  if(!FDB||!window.cloud||!cloud.user())return;
  try{var L=await FDB.files.filter(function(r){return !r.up}).toArray();
    for(var i=0;i<L.length;i++){await cloud.upload(L[i].id,L[i].blob);await FDB.files.update(L[i].id,{up:1})}}catch(e){}
  cloud.flushRm()};

;
/* === js/hw.js === */
// 作业与任务：按截止日期分组、科目标签、搜索 / 筛选、链接。每个课表各有一份。
// 附件（照片 / 文件）需要云存储，等账号与云同步做好后再接。
var HW=lget(K_HW,[]);
var HF={st:'todo',sb:'',q:''};            // st: todo 待办 / all 全部 / done 已完成
function hwSave(){put2(K_HW,HW)}
function safeUrl(s){                      // 只允许 http(s)，其他协议的链接一律丢弃
  s=String(s||'').trim();if(!s)return '';
  try{var u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(s)?s:'https://'+s);return /^https?:$/.test(u.protocol)?u.href:''}catch(e){return ''}}
function subjCol(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return COLS[h%COLS.length]}
function subjList(){
  var o=[];function add(s){s=String(s||'').trim();if(s&&o.indexOf(s)<0)o.push(s)}
  (typeof ST!=='undefined'?ST.subs:[]).forEach(add);FX.forEach(function(x){add(x.t)});HW.forEach(function(h){add(h.sb)});(typeof SUBJ!=='undefined'?SUBJ.names():[]).forEach(add);return o}
function dueLabel(iso){
  var dn=dnFromIso(iso),df=dn-todayDn,x=dnDate(dn);
  return dfmt(dn,'M/D')+' 周'+DAYS[x.wd]+(df===0?' · 今天':df===1?' · 明天':df===-1?' · 昨天':df>1&&df<=14?' · '+df+' 天后':'')}
function hwDue(){var t=isoOf(todayDn),r={over:0,today:0};HW.forEach(function(h){if(h.done||!h.due)return;if(h.due<t)r.over++;else if(h.due===t)r.today++});return r}
function hwPending(){                     // 给 AI 排程用：没做完的作业
  return HW.filter(function(h){return !h.done}).slice(0,20).map(function(h){return {t:h.t,sb:h.sb||'',due:h.due||''}})}

function hwMatch(h){
  if(HF.st==='todo'&&h.done)return false;if(HF.st==='done'&&!h.done)return false;
  if(HF.sb&&h.sb!==HF.sb)return false;
  if(HF.q){var q=HF.q.toLowerCase();if((h.t+' '+(h.sb||'')+' '+(h.note||'')).toLowerCase().indexOf(q)<0)return false}
  return true}
function hwRow(h){
  var r=el('div','tp hw'),cb=el('input');cb.type='checkbox';cb.checked=!!h.done;
  cb.onchange=function(){h.done=cb.checked?Date.now():0;hwSave();rHw();if(typeof bnr==='function')bnr()};
  var n=el('div','n'),ti=el('div','hwt');
  if(h.sb)ti.appendChild(el('span','tag c-'+subjCol(h.sb),h.sb));
  var tx=el('span',null,h.t);if(h.done)tx.style.opacity='.5';ti.appendChild(tx);n.appendChild(ti);
  if(h.note)n.appendChild(el('small',null,h.note.length>70?h.note.slice(0,70)+'…':h.note));
  if(h.att&&h.att.length)n.appendChild(el('small',null,'📎 '+h.att.length+' 个附件'));
  n.style.cursor='pointer';n.onclick=function(){openHw(h)};
  r.appendChild(cb);r.appendChild(n);
  var u=safeUrl(h.link);if(u){var a=el('a','lk','🔗');a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.title=u;r.appendChild(a)}
  return r}
function group(box,title,list,cls){
  if(!list.length)return;var g=el('div','hwg'+(cls?' '+cls:''),title);box.appendChild(g);list.forEach(function(h){box.appendChild(hwRow(h))})}
function rHw(){
  var f=document.getElementById('hwf');f.innerHTML='';
  [['todo','待办'],['all','全部'],['done','已完成']].forEach(function(p){var b=el('button','chip'+(HF.st===p[0]?' on':''),p[1]);b.onclick=function(){HF.st=p[0];rHw()};f.appendChild(b)});
  var subs=[];HW.forEach(function(h){if(h.sb&&subs.indexOf(h.sb)<0)subs.push(h.sb)});
  if(HF.sb&&subs.indexOf(HF.sb)<0)HF.sb='';
  if(subs.length){var all=el('button','chip'+(!HF.sb?' on':''),'全部类别');all.onclick=function(){HF.sb='';rHw()};f.appendChild(all);
    subs.forEach(function(s){var b=el('button','chip'+(HF.sb===s?' on':''),s);b.onclick=function(){HF.sb=HF.sb===s?'':s;rHw()};f.appendChild(b)})}
  var box=document.getElementById('hwl');box.innerHTML='';
  var L=HW.filter(hwMatch),todo=L.filter(function(h){return !h.done}),done=L.filter(function(h){return h.done});
  if(!L.length){box.appendChild(el('div','msg',HW.length?'没有符合条件的任务～':'还没有任务，点上面的“＋ 新任务”记一条吧'));return}
  var t=isoOf(todayDn),by={},nod=[],over=[];
  todo.forEach(function(h){if(!h.due)nod.push(h);else if(h.due<t)over.push(h);else(by[h.due]=by[h.due]||[]).push(h)});
  over.sort(function(a,b){return a.due<b.due?-1:1});
  group(box,'⚠️ 已逾期',over,'over');
  Object.keys(by).sort().forEach(function(k){group(box,dueLabel(k),by[k])});
  group(box,'📭 没有截止日期',nod);
  done.sort(function(a,b){return b.done-a.done});
  group(box,'✅ 已完成',done,'dn2');
}
document.getElementById('hwq').oninput=function(){HF.q=this.value.trim();rHw()};

// ---- 弹窗 ----
var hm5=document.getElementById('mask5'),hwn=document.getElementById('hwn'),hwsb=document.getElementById('hwsb'),hwdu=document.getElementById('hwdu'),hwno=document.getElementById('hwno'),hwli=document.getElementById('hwli');
var HC=null,HAT=[],HNEW=[],HRM=[],HWID='';
var hwat=document.getElementById('hwat'),hwfi=document.getElementById('hwfi'),hwam=document.getElementById('hwam');
function rAt(){
  hwat.innerHTML='';
  HAT.forEach(function(m,i){
    var b=el('button','chip',(/^image\//.test(m.type)?'🖼 ':'📄 ')+m.name+' · '+fmtSize(m.size));
    b.onclick=function(){fileOpen(m,HWID)};
    var u=el('u',null,'×');u.onclick=function(e){e.stopPropagation();HAT.splice(i,1);
      var k=HNEW.indexOf(m.id);if(k>=0){HNEW.splice(k,1);fileDel(m.id)}else HRM.push(m.id);rAt()};
    b.appendChild(u);hwat.appendChild(b)});
  hwam.textContent=fileOK()?'':'附件功能没加载（缺少 Dexie 库，检查网络）'}
hwfi.onchange=async function(){
  var fs=[].slice.call(hwfi.files);hwfi.value='';
  for(var i=0;i<fs.length;i++){
    try{hwam.textContent='处理中…';var m=await fileAdd(HWID,fs[i]);HAT.push(m);HNEW.push(m.id)}
    catch(e){showToast(String(e.message||e))}}
  rAt()};
function hwCancel(){HNEW.forEach(fileDel);HNEW=[];closeHw()}   // 取消：这次新加的文件也删掉
[['今天',0],['明天',1],['下周同一天',7]].forEach(function(p){var b=el('button','chip',p[0]);b.onclick=function(){hwdu.value=isoOf(todayDn+p[1])};document.getElementById('hwqd').appendChild(b)});
var noDue=el('button','chip','不设截止');noDue.onclick=function(){hwdu.value=''};document.getElementById('hwqd').appendChild(noDue);
function openHw(h){
  HC=h||null;document.getElementById('hwt').textContent=h?'修改任务':'新任务';
  HWID=h?h.id:uid();HAT=h&&h.att?h.att.slice():[];HNEW=[];HRM=[];rAt();
  hwn.value=h?h.t:'';hwsb.value=h?(h.sb||''):(HF.sb||'');hwdu.value=h?(h.due||''):isoOf(todayDn+1);hwno.value=h?(h.note||''):'';hwli.value=h?(h.link||''):'';
  var dl3=document.getElementById('hwsl');dl3.innerHTML='';subjList().forEach(function(s){var o=document.createElement('option');o.value=s;dl3.appendChild(o)});
  document.getElementById('hwd').style.display=h?'':'none';
  hm5.classList.add('show');setTimeout(function(){hwn.focus()},50)}
function closeHw(){hm5.classList.remove('show')}
hm5.onclick=hwCancel;document.getElementById('hwx').onclick=hwCancel;
document.getElementById('hwa').onclick=function(){openHw(null)};
document.getElementById('hwd').onclick=async function(){if(!HC||!(await askConfirm('删除这条任务？',{okText:'删除',danger:true})))return;(HC.att||[]).forEach(function(a){fileDel(a.id)});HNEW.forEach(fileDel);HNEW=[];HW=HW.filter(function(z){return z!==HC});hwSave();closeHw();rHw();if(typeof bnr==='function')bnr()};
document.getElementById('hwok').onclick=function(){
  var t=hwn.value.trim();if(!t){hwn.focus();return}
  var lk=hwli.value.trim();if(lk&&!safeUrl(lk)){showToast('链接要以 http:// 或 https:// 开头（或直接写网址）');return}
  var o=HC||{id:HWID,done:0,ts:Date.now()};
  o.t=t.slice(0,60);o.sb=hwsb.value.trim().slice(0,12);o.due=hwdu.value||'';o.note=hwno.value.trim().slice(0,300);o.link=lk;
  o.att=HAT.slice();if(!o.att.length)delete o.att;HRM.forEach(fileDel);HNEW=[];HRM=[];
  if(!HC)HW.push(o);hwSave();closeHw();if(window.fileFlush)fileFlush();rHw();if(typeof bnr==='function')bnr()};

;
/* === js/lessons.js === */
// 固定课表：节次时间模板、课程（教室 / 老师 / 类型 / 多周循环）
// 课程按“当天分钟数”存储，所以改节次时间、删节次都不会弄乱已有课程。
var TYPES=['课','实验','考试','自习','活动'];
function genPer(st,len,gap,n){var o=[],t=st;for(var i=0;i<n;i++){o.push({s:t,e:t+len});t+=len+gap}return o}
function perIdx(s,e){var a=-1,b=-1;TT.per.forEach(function(p,i){if(p.s===s)a=i;if(p.e===e)b=i});return [a,b]}
function perLabel(s,e){var ab=perIdx(s,e),a=ab[0],b=ab[1];return (a>=0&&b>=a)?(a===b?'第'+(a+1)+'节':'第'+(a+1)+'–'+(b+1)+'节'):''}

// ---- 节次时间 ----
function rPer(){
  var box=document.getElementById('perl');box.innerHTML='';
  TT.per.forEach(function(p,i){
    var r=el('div','tp rm'),a=el('input'),b=el('input'),x=el('button',null,'×');
    a.type=b.type='time';a.value=min2t(p.s);b.value=min2t(p.e);
    function upd(){var s=t2min(a.value),e=t2min(b.value);if(isNaN(s)||isNaN(e)||e<=s){a.value=min2t(p.s);b.value=min2t(p.e);return}p.s=s;p.e=e;ttSave();draw();rFx()}
    a.onchange=b.onchange=upd;
    x.onclick=function(){if(TT.per.length<=1)return;TT.per.splice(i,1);ttSave();rPer();rFx()};
    [el('span',null,'第'+(i+1)+'节'),a,el('span',null,'–'),b,x].forEach(function(e){r.appendChild(e)});box.appendChild(r)});
}
document.getElementById('perg').onclick=async function(){
  var s=t2min(document.getElementById('g0').value),l=+document.getElementById('g1').value,g=+document.getElementById('g2').value,n=+document.getElementById('g3').value;
  if(isNaN(s)||!(l>=15)||!(g>=0)||!(n>=1)){showToast('请把四个数字填完整');return}
  if(TT.per.length&&!(await askConfirm('会替换现在的节次时间（已有课程不受影响）。继续吗？',{okText:'继续'})))return;
  TT.per=genPer(s,l,g,Math.min(16,n));ttSave();rPer();rFx();draw()};
document.getElementById('pera').onclick=function(){
  var last=TT.per[TT.per.length-1]||{s:7*60+50,e:8*60+35},len=last.e-last.s,s=last.e+10;
  if(TT.per.length>=20)return;TT.per.push({s:s,e:s+len});ttSave();rPer();rFx()};

// ---- 多周循环 ----
var cycS=document.getElementById('cyc'),cywS=document.getElementById('cyw');
for(var ci=1;ci<=4;ci++){var co=el('option',null,ci===1?'每周都一样':ci+' 周一循环');co.value=ci;cycS.appendChild(co)}
function rCyc(){
  cycS.value=TT.cyc||1;cywS.innerHTML='';cywS.hidden=!(TT.cyc>1);
  for(var k=1;k<=(TT.cyc||1);k++){var o=el('option',null,'这周是第 '+k+' 周');o.value=k;cywS.appendChild(o)}
  cywS.value=cycIdx(todayDn)}
cycS.onchange=function(){
  TT.cyc=+cycS.value;if(TT.anc==null)TT.anc=mondayDn(todayDn);
  FX.forEach(function(x){if(x.wk){x.wk=x.wk.filter(function(k){return k<=TT.cyc});if(!x.wk.length||x.wk.length>=TT.cyc)x.wk=null}});
  fxSave();ttSave();rCyc();rFx();draw()};
cywS.onchange=function(){TT.anc=mondayDn(todayDn)-(+cywS.value-1)*7;ttSave();rFx();draw()};

// ---- 课程列表 ----
function rFx(){
  var box=document.getElementById('fxl');box.innerHTML='';
  if(!FX.length)box.appendChild(el('div','msg','开学后在这里填上学校的上课时间（现在可以先空着）'));
  FX.slice().sort(function(a,b){return ((a.day-SET.ws+7)%7)-((b.day-SET.ws+7)%7)||a.s-b.s}).forEach(function(x){
    var r=el('div','tp'),n=el('div','n'),pl=perLabel(x.s,x.e);
    n.appendChild(el('div',null,'周'+DAYS[x.day]+' '+tmin(x.s)+'–'+tmin(x.e)+(pl?'（'+pl+'）':'')+' '+(x.type==='考试'?'📝 ':'')+x.t));
    var sm=[(x.bld||'')+(x.room||''),x.teacher,x.type!=='课'?x.type:'',(x.wk&&x.wk.length)?'第 '+x.wk.join('、')+' 周':'',(x.d0!=null||x.d1!=null)?(x.d0!=null?isoOf(x.d0):'…')+' ~ '+(x.d1!=null?isoOf(x.d1):'…'):'',(x.lk&&x.lk.length)?'🔗'+x.lk.length:'',(x.fl&&x.fl.length)?'📎'+x.fl.length:''].filter(Boolean).join(' · ');
    if(sm)n.appendChild(el('small',null,sm));
    n.style.cursor='pointer';n.onclick=function(){openLesson(x)};
    var dl2=el('button',null,'×');dl2.onclick=async function(){if(!(await askConfirm('删除「'+x.t+'」？',{okText:'删除',danger:true})))return;FX=FX.filter(function(z){return z!==x});fxSave();rFx();draw()};
    r.appendChild(n);r.appendChild(dl2);box.appendChild(r)});
  rCyc();
}
document.getElementById('fxon').checked=!!SET.fx;
document.getElementById('fxon').onchange=function(){SET.fx=this.checked;put2('mochi-set',SET);draw()};

// ---- 课程弹窗 ----
var LS={cur:null,days:[],wks:[],col:'sky'},lm=document.getElementById('mask2');
var lsn=document.getElementById('lsn'),lsp0=document.getElementById('lsp0'),lsp1=document.getElementById('lsp1'),lst0=document.getElementById('lst0'),lst1=document.getElementById('lst1');
var lsrm=document.getElementById('lsrm'),lstc=document.getElementById('lstc'),lsty=document.getElementById('lsty'),lsbld=document.getElementById('lsbld'),
    lsd0=document.getElementById('lsd0'),lsd1=document.getElementById('lsd1'),lstp=document.getElementById('lstp');
var LK=[],FL=[],NEWF=[],TMP='';                      // 编辑中的链接 / 文件 / 新传的文件（取消时要清掉）/ 临时 id
function fileUsed(id,except){return FX.some(function(z){return z!==except&&(z.fl||[]).some(function(f){return f.id===id})})}
function rLk(){
  var box=document.getElementById('lkl');box.innerHTML='';document.getElementById('lkc').textContent=LK.length?LK.length:'';
  if(!LK.length)box.appendChild(el('div','msg','还没有链接'));
  LK.forEach(function(u,i){var r=el('div','tp'),n=el('div','n'),a=el('a',null,u);a.href=u;a.target='_blank';a.rel='noopener';n.appendChild(a);
    var x=el('button',null,'×');x.onclick=function(){LK.splice(i,1);rLk()};r.appendChild(n);r.appendChild(x);box.appendChild(r)})}
document.getElementById('lka').onclick=function(){
  var i=document.getElementById('lki'),u=i.value.trim();if(!u)return;
  if(!/^https?:\/\//i.test(u))u='https://'+u;if(LK.length>=10||LK.indexOf(u)>=0){i.value='';return}
  LK.push(u.slice(0,300));i.value='';rLk()};
function rFl(){
  var box=document.getElementById('fll');box.innerHTML='';document.getElementById('flc').textContent=FL.length?FL.length:'';
  if(!FL.length)box.appendChild(el('div','msg','还没有文件'));
  FL.forEach(function(m,i){var r=el('div','tp'),n=el('div','n',(/^image\//.test(m.type)?'🖼️ ':'📄 ')+m.name);n.appendChild(el('small',null,fmtSize(m.size)));
    n.style.cursor='pointer';n.onclick=function(){fileOpen(m,TMP)};
    var x=el('button',null,'×');x.onclick=function(){FL.splice(i,1);var k=NEWF.indexOf(m.id);if(k>=0){NEWF.splice(k,1);fileDel(m.id)}rFl()};
    r.appendChild(n);r.appendChild(x);box.appendChild(r)})}
document.getElementById('lsfi').onchange=async function(){
  var fs=[].slice.call(this.files),msg=document.getElementById('flm');this.value='';
  for(var i=0;i<fs.length;i++){
    if(FL.length>=8){msg.textContent='最多 8 个文件';break}
    try{msg.textContent='正在添加「'+fs[i].name+'」…';var m=await fileAdd(TMP,fs[i]);FL.push(m);NEWF.push(m.id);rFl();msg.textContent=''}
    catch(e){msg.textContent=String(e.message||e)}}};
function togglePanel(btn,pn){btn.onclick=function(){var p=document.getElementById(pn);p.hidden=!p.hidden}}
togglePanel(document.getElementById('lklb'),'lkp');togglePanel(document.getElementById('flb'),'flp');
// 模板：存下科目 / 类型 / 楼栋 / 教室 / 老师 / 颜色 / 链接，下次一键套用
function tpls(){return lget('mochi-tpl',[])}
function rTp(){lstp.innerHTML='';var o=el('option',null,'不使用模板');o.value='';lstp.appendChild(o);
  tpls().forEach(function(t,i){var q=el('option',null,t.t+(t.room||t.bld?' · '+(t.bld||'')+(t.room||''):''));q.value=i;lstp.appendChild(q)})}
lstp.onchange=function(){var t=tpls()[+lstp.value];if(!t)return;
  lsn.value=t.t;lsty.value=t.type||'课';lsbld.value=t.bld||'';lsrm.value=t.room||'';lstc.value=t.teacher||'';LK=(t.lk||[]).slice();LS.col=t.c||LS.col;lsPaint();rLk()};
document.getElementById('lstps').onclick=function(){
  var t=lsn.value.trim();if(!t){lsn.focus();return}
  var L=tpls().filter(function(x){return x.t!==t});
  L.unshift({t:t.slice(0,20),type:lsty.value,bld:lsbld.value.trim().slice(0,20),room:lsrm.value.trim().slice(0,20),teacher:lstc.value.trim().slice(0,20),c:LS.col,lk:LK.slice()});
  put2('mochi-tpl',L.slice(0,20));rTp();lstp.value='0'};
TYPES.forEach(function(t){var o=el('option',null,t);o.value=t;lsty.appendChild(o)});
COLS.forEach(function(n){var i=el('i','c-'+n);i.onclick=function(){LS.col=n;lsPaint()};document.getElementById('lssw').appendChild(i)});
function lsPaint(){[].forEach.call(document.getElementById('lssw').children,function(i,x){i.classList.toggle('on',COLS[x]===LS.col)})}
function chipSet(box,items,sel,single){
  box.innerHTML='';
  items.forEach(function(it){var b=el('button','chip'+(sel.indexOf(it[0])>=0?' on':''),it[1]);
    b.onclick=function(){var i=sel.indexOf(it[0]);if(single){sel.length=0;sel.push(it[0])}else if(i>=0)sel.splice(i,1);else sel.push(it[0]);chipSet(box,items,sel,single)};
    box.appendChild(b)})}
function lsFillPer(){
  [[lsp0,'开始节次…'],[lsp1,'结束节次…']].forEach(function(p){
    p[0].innerHTML='';var o=el('option',null,p[1]);o.value=-1;p[0].appendChild(o);
    TT.per.forEach(function(q,i){var o2=el('option',null,'第'+(i+1)+'节 '+tmin(q.s)+(p[0]===lsp1?'–'+tmin(q.e):''));o2.value=i;p[0].appendChild(o2)})})}
lsp0.onchange=function(){var i=+lsp0.value;if(i>=0){lst0.value=min2t(TT.per[i].s);if(+lsp1.value<i){lsp1.value=i;lst1.value=min2t(TT.per[i].e)}}};
lsp1.onchange=function(){var i=+lsp1.value;if(i>=0)lst1.value=min2t(TT.per[i].e)};
lst0.onchange=lst1.onchange=function(){var ab=perIdx(t2min(lst0.value),t2min(lst1.value));lsp0.value=ab[0];lsp1.value=ab[1]};
function openLesson(x,preDay){
  LS.cur=x||null;LS.col=x?x.c:COLS[FX.length%COLS.length];
  lsFillPer();
  document.getElementById('lst').textContent=x?'修改课程':'添加课程';
  lsn.value=x?x.t:'';lsrm.value=x?x.room:'';lstc.value=x?x.teacher:'';lsty.value=x?x.type:'课';lsbld.value=x&&x.bld?x.bld:'';
  lsd0.value=x&&x.d0!=null?isoOf(x.d0):'';lsd1.value=x&&x.d1!=null?isoOf(x.d1):'';
  LK=x&&x.lk?x.lk.slice():[];FL=x&&x.fl?x.fl.slice():[];NEWF=[];TMP=x?x.id:uid();rLk();rFl();rTp();
  document.getElementById('lkp').hidden=!LK.length;document.getElementById('flp').hidden=!FL.length;document.getElementById('flm').textContent='';
  var def=TT.per[0]||{s:480,e:525};
  lst0.value=min2t(x?x.s:def.s);lst1.value=min2t(x?x.e:def.e);
  var ab=perIdx(x?x.s:def.s,x?x.e:def.e);lsp0.value=ab[0];lsp1.value=ab[1];
  LS.days=x?[x.day]:[preDay!==undefined?preDay:posDay(0)];
  var dItems=[];for(var p=0;p<7;p++){var wd=posDay(p);dItems.push([wd,'周'+DAYS[wd]])}
  chipSet(document.getElementById('lsd'),dItems,LS.days,false);
  LS.wks=x&&x.wk?x.wk.slice():[];
  var wItems=[];for(var k=1;k<=(TT.cyc||1);k++)wItems.push([k,'第 '+k+' 周']);
  document.getElementById('lsww').hidden=!(TT.cyc>1);
  chipSet(document.getElementById('lsw'),wItems,LS.wks,false);
  document.getElementById('lsdel').hidden=!x;
  lsPaint();lm.classList.add('show');var _eb=lm.querySelector('.ed-body');if(_eb)_eb.scrollTop=0;if(!x)setTimeout(function(){lsn.focus()},50)}
function closeLesson(keep){lm.classList.remove('show');if(!keep)NEWF.forEach(function(id){fileDel(id)});NEWF=[]}
lm.onclick=function(){};document.getElementById('lsx').onclick=function(){closeLesson()};
document.getElementById('lsdel').onclick=async function(){
  if(!LS.cur||!(await askConfirm('删除「'+LS.cur.t+'」？',{okText:'删除',danger:true})))return;
  var gone=LS.cur;FX=FX.filter(function(z){return z!==gone});(gone.fl||[]).forEach(function(f){if(!fileUsed(f.id))fileDel(f.id)});fxSave();closeLesson(true);rFx();draw()};
document.getElementById('lsok').onclick=function(){
  var t=lsn.value.trim(),s=t2min(lst0.value),e=t2min(lst1.value);
  if(!t){lsn.focus();return}
  if(isNaN(s)||isNaN(e)||e<=s){showToast('请填好开始和结束时间（结束要晚于开始）');return}
  if(!LS.days.length){showToast('请至少选一天');return}
  var wk2=(TT.cyc>1&&LS.wks.length&&LS.wks.length<TT.cyc)?LS.wks.slice().sort():null;
  var d0=lsd0.value?dnFromIso(lsd0.value):null,d1=lsd1.value?dnFromIso(lsd1.value):null;
  if(d0!=null&&d1!=null&&d1<d0){showToast('结束日期不能早于开始日期');return}
  var base={t:t.slice(0,20),s:s,e:e,room:lsrm.value.trim().slice(0,20),bld:lsbld.value.trim().slice(0,20),teacher:lstc.value.trim().slice(0,20),type:lsty.value,wk:wk2,c:LS.col,
    d0:d0,d1:d1,lk:LK.slice(),fl:FL.slice()};
  var x=LS.cur,days=LS.days.slice(),oldFl=x&&x.fl?x.fl.slice():[];
  if(x&&days.indexOf(x.day)>0){days.splice(days.indexOf(x.day),1);days.unshift(x.day)}   // 原来那天优先更新原课程
  days.forEach(function(dv,i){
    if(x&&i===0){for(var k in base)x[k]=base[k];x.day=dv}
    else{var o={id:uid(),day:dv};for(var k2 in base)o[k2]=base[k2];FX.push(o)}});
  oldFl.forEach(function(f){if(!FL.some(function(g){return g.id===f.id})&&!fileUsed(f.id))fileDel(f.id)});   // 编辑时被移除的旧文件，没人用了就删
  fxSave();closeLesson(true);rFx();draw()};
document.getElementById('fxa').onclick=function(){openLesson(null)};

;
/* === js/subjects.js === */
// 科目库：加过一次就记住，之后在课程编辑器里点「📚」直接选，不用每次打字。
// 数据：mochi-subj = [{n:名称, c:颜色, bl:楼栋, rm:教室, tc:老师}]（mochi-* 开头，会自动跟着云同步）
(function(){
  var KEY='mochi-subj';
  function lib(){var a=lget(KEY,[]);return Array.isArray(a)?a:[]}
  function save(a){put2(KEY,a.slice(0,200))}
  function find(a,n){for(var i=0;i<a.length;i++)if(a[i].n.toLowerCase()===String(n).toLowerCase())return i;return -1}
  // 第一次用：把已有课程里出现过的名字收进来
  function seed(){
    if(lget(KEY,null)!==null)return;
    var a=[];(typeof FX!=='undefined'?FX:[]).forEach(function(x){var n=String(x.t||'').trim();
      if(n&&find(a,n)<0)a.push({n:n,c:x.c||'sky',bl:x.bld||'',rm:x.room||'',tc:x.teacher||''})});
    save(a)}
  // 保存课程后：新名字自动入库；老名字更新记住的教室 / 老师
  function learn(x){
    var n=String(x.t||'').trim();if(!n)return;var a=lib(),i=find(a,n);
    var rec={n:n,c:x.c||'sky',bl:x.bld||'',rm:x.room||'',tc:x.teacher||''};
    if(i<0)a.push(rec);else{rec.n=a[i].n;a[i]=rec}save(a)}
  window.SUBJ={lib:lib,learn:learn,names:function(){return lib().map(function(s){return s.n})}};

  var mk=document.createElement('div');mk.className='mask full';mk.id='masksub';
  mk.innerHTML='<div class="dlg ed sub"><div class="ed-top"><button class="ed-x" id="sbx" aria-label="关闭">✕</button><h2 id="sbt">科目</h2></div><div class="ed-body" id="sbb"></div></div>';
  document.body.appendChild(mk);
  var body=mk.querySelector('#sbb'),title=mk.querySelector('#sbt'),onPick=null,curName='';
  function close(){mk.classList.remove('show')}
  mk.querySelector('#sbx').onclick=function(){if(mk._edit)list();else close()};

  function list(){
    mk._edit=false;title.textContent='科目';body.innerHTML='';
    var card=el('div','ed-card'),all=lib();
    var none=el('button','er sb-row');none.appendChild(el('span','sb-dot'));none.appendChild(el('span','sb-n','无'));
    if(!curName)none.appendChild(el('span','sb-ck','✓'));
    none.onclick=function(){if(onPick)onPick(null);close()};card.appendChild(none);
    all.forEach(function(s,i){
      var r=el('div','er sb-row sb-i'),pick=el('button','sb-pick'),d=el('span','sb-dot c-'+s.c);
      pick.appendChild(d);pick.appendChild(el('span','sb-n',s.n));
      if(s.n===curName)pick.appendChild(el('span','sb-ck','✓'));
      pick.onclick=function(){if(onPick)onPick(s);close()};
      var ed=el('button','sb-ed','✎');ed.setAttribute('aria-label','编辑');ed.onclick=function(){form(i)};
      r.appendChild(pick);r.appendChild(ed);card.appendChild(r)});
    mkSort(card,{item:'.sb-i',get:lib,done:function(a){save(a);list()}});
    body.appendChild(card);
    if(!all.length)body.appendChild(el('div','msg','还没有科目。点右下角 ＋ 添加，之后就能一点选中～'));
    var fab=el('button','sb-fab','＋');fab.setAttribute('aria-label','添加科目');fab.onclick=function(){form(-1)};body.appendChild(fab)}

  function form(i){
    mk._edit=true;var a=lib(),s=i>=0?a[i]:{n:'',c:COLS[a.length%COLS.length],bl:'',rm:'',tc:''},col=s.c;
    title.textContent=i>=0?'编辑科目':'添加科目';body.innerHTML='';
    function inp(ph){var x=el('input');x.placeholder=ph;x.maxLength=20;return x}
    var n=inp('科目名，如：数学'),bl=inp('常用楼栋（可选）'),rm=inp('常用教室（可选）'),tc=inp('常用老师（可选）');
    n.value=s.n;bl.value=s.bl||'';rm.value=s.rm||'';tc.value=s.tc||'';
    var c1=el('div','ed-card'),r0=el('label','er name');r0.appendChild(n);c1.appendChild(r0);body.appendChild(c1);
    var c2=el('div','ed-card');[['楼栋',bl],['教室',rm],['老师',tc]].forEach(function(p){var r=el('label','er');r.appendChild(el('span',null,p[0]));r.appendChild(p[1]);c2.appendChild(r)});body.appendChild(c2);
    var c3=el('div','ed-card'),r3=el('div','er');r3.appendChild(el('span',null,'颜色'));var sw=el('div','sw');
    function paint(){[].forEach.call(sw.children,function(k,x){k.classList.toggle('on',COLS[x]===col)})}
    COLS.forEach(function(cn){var k=el('i','c-'+cn);k.onclick=function(){col=cn;paint()};sw.appendChild(k)});paint();
    r3.appendChild(sw);c3.appendChild(r3);body.appendChild(c3);
    var ok=el('button','er-btn ok','保存');
    ok.onclick=async function(){var nm=n.value.trim();if(!nm){n.focus();return}
      var b=lib(),j=find(b,nm);if(j>=0&&j!==i){showToast('已经有这个科目了');return}
      var rec={n:nm,c:col,bl:bl.value.trim(),rm:rm.value.trim(),tc:tc.value.trim()};
      if(i>=0){var old=b[i].n;b[i]=rec;if(old!==nm&&typeof FX!=='undefined'&&(await askConfirm('把已有的「'+old+'」课程也改成「'+nm+'」？',{okText:'同步改名',cancelText:'不改'}))){FX.forEach(function(x){if(x.t===old)x.t=nm});if(typeof fxSave==='function')fxSave();if(typeof draw==='function')draw()}}
      else b.push(rec);
      save(b);list()};
    var c4=el('div','ed-card');c4.appendChild(ok);body.appendChild(c4);
    if(i>=0){var del=el('button','er-btn','删除这个科目（不影响已有课程）');
      del.onclick=async function(){if(!(await askConfirm('从科目库删除「'+s.n+'」？',{okText:'删除',danger:true})))return;var b=lib();b.splice(i,1);save(b);list()};c4.appendChild(del)}}

  // 对外：打开选择器。cur = 当前名字，cb(科目或 null)
  window.openSubjects=function(cur,cb){seed();curName=cur||'';onPick=cb;list();mk.classList.add('show');mk.scrollTop=0};

  // ---- 接进课程编辑器 ----
  var lsn=document.getElementById('lsn'),host=lsn&&lsn.parentNode;
  if(host){
    var b=el('button','sb-open','📚');b.type='button';b.title='从科目库选';b.setAttribute('aria-label','从科目库选');
    b.onclick=function(){openSubjects(lsn.value.trim(),function(s){
      if(!s){lsn.value='';return}
      lsn.value=s.n;LS.col=s.c;lsPaint();
      var f=[['lsbld',s.bl],['lsrm',s.rm],['lstc',s.tc]];
      f.forEach(function(p){var e=document.getElementById(p[0]);if(e&&!e.value&&p[1])e.value=p[1]})})};
    host.appendChild(b);
    // 输入时给建议（datalist）
    var dl=document.createElement('datalist');dl.id='lssl';host.appendChild(dl);lsn.setAttribute('list','lssl');
    lsn.addEventListener('focus',function(){dl.innerHTML='';SUBJ.names().forEach(function(x){var o=document.createElement('option');o.value=x;dl.appendChild(o)})});
    // 输入已记住的名字后，空的教室 / 老师自动带出
    lsn.addEventListener('change',function(){var a=lib(),i=find(a,lsn.value.trim());if(i<0||LS.cur)return;var s=a[i];
      LS.col=s.c;lsPaint();[['lsbld',s.bl],['lsrm',s.rm],['lstc',s.tc]].forEach(function(p){var e=document.getElementById(p[0]);if(e&&!e.value&&p[1])e.value=p[1]})});
    // 保存成功（编辑器已关）后入库
    document.getElementById('lsok').addEventListener('click',function(){
      if(document.getElementById('mask2').classList.contains('show'))return;
      var n=lsn.value.trim();if(!n)return;
      var x=null;for(var i=FX.length-1;i>=0;i--)if(FX[i].t===n){x=FX[i];break}
      SUBJ.learn(x||{t:n,c:LS.col})})}
})();

;
/* === js/timepick.js === */
// 课程编辑页与活动编辑页的时间提示 + 自定义 24h/12h 时间选择器（严格遵循 SET.h24，摆脱浏览器本地 AM/PM 限制）。
(function(){
  var i0=document.getElementById('lst0'),i1=document.getElementById('lst1'),out=document.getElementById('lstdv');
  function paint(){
    if(!i0||!i1||!out)return;
    var s=t2min(i0.value),e=t2min(i1.value);
    if(isNaN(s)||isNaN(e)){out.className='';out.textContent='--';return}
    if(e<=s){out.className='bad';out.textContent='结束时间要晚于开始时间';return}
    out.className='';out.textContent=fmtDur(e-s)+' · '+tmin(s)+'–'+tmin(e)}
  if(i0&&i1&&out){
    ['input','change'].forEach(function(ev){i0.addEventListener(ev,paint);i1.addEventListener(ev,paint)});
    ['lsp0','lsp1'].forEach(function(id){var n=document.getElementById(id);if(n)n.addEventListener('change',function(){setTimeout(function(){paint();refreshTimePickers()},0)})});
    var oL=window.openLesson;
    if(typeof oL==='function')window.openLesson=function(){var r=oL.apply(this,arguments);paint();refreshTimePickers();return r};
    paint()}

  // 活动编辑器：兼容 #ddate（替代旧 #dday）与 #dall 切换，刷新冲突提示
  var dall=document.getElementById('dall'),ddate=document.getElementById('ddate'),dday=document.getElementById('dday');
  function syncEvRuler(){
    var dnv=ddate&&ddate.value?dnFromIso(ddate.value):null;
    var wd=dnv!==null?dnDate(dnv).wd:(dday&&dday.value!==''?+dday.value:null);
    if(typeof durPaint==='function')durPaint();
    var clash=document.getElementById('dclash');
    if(clash&&dall&&dall.checked){clash.hidden=true;clash.textContent=''}
    void wd}
  if(dall)dall.addEventListener('change',syncEvRuler);
  if(ddate)ddate.addEventListener('change',syncEvRuler);

  // ---- 自定义 24h / 12h 时间选择器 ----
  function is24(){return !!(typeof SET!=='undefined'&&SET.h24)}
  function formatTimeVal(val){
    if(!val)return '--:--';
    var m=t2min(val);
    if(isNaN(m))return '--:--';
    var h=Math.floor(m/60)%24,mm=m%60;
    if(is24())return pad2(h)+':'+pad2(mm);
    return ((h%12)||12)+':'+pad2(mm)+(h<12?' am':' pm')}
  function loc(zh,en,ms){var L=window.LANG||'zh';return L==='en'?en:L==='ms'?ms:zh}

  function syncBtn(inp){
    var b=inp._tpBtn;if(!b)return;
    var txt=formatTimeVal(inp.value);
    if(b.textContent!==txt)b.textContent=txt;
    b.classList.toggle('empty',!inp.value);
    var dis=!!inp.disabled;
    if(b.disabled!==dis)b.disabled=dis;
    var lb=inp.getAttribute('aria-label');
    if(lb){var nextLb=lb+': '+txt;if(b.getAttribute('aria-label')!==nextLb)b.setAttribute('aria-label',nextLb)}}

  // 弹窗单例
  var tpMask=null,tpState={inp:null,h:9,m:0,allowClear:false};
  function buildPicker(){
    if(tpMask)return tpMask;
    var mk=el('div','mask sheet');mk.id='mask-tp';
    var dlg=el('div','dlg tp-dlg');dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');
    dlg.onclick=function(e){e.stopPropagation()};
    var head=el('div','tp-head');
    var prev=el('b','tp-preview');prev.id='tp-prev';
    var x=el('button','ed-x','×');x.type='button';x.setAttribute('aria-label',loc('关闭','Close','Tutup'));
    x.onclick=closePicker;
    head.appendChild(prev);head.appendChild(x);

    var ampm=el('div','tp-ampm');ampm.id='tp-ampm';
    var bAm=el('button','chip','AM');bAm.type='button';bAm.setAttribute('data-ap','0');
    var bPm=el('button','chip','PM');bPm.type='button';bPm.setAttribute('data-ap','1');
    bAm.onclick=function(){if(tpState.h>=12)tpState.h-=12;paintPicker()};
    bPm.onclick=function(){if(tpState.h<12)tpState.h+=12;paintPicker()};
    ampm.appendChild(bAm);ampm.appendChild(bPm);

    var lblH=el('div','tp-lbl',loc('小时','Hour','Jam'));
    var gridH=el('div','tp-grid-h');gridH.id='tp-gh';

    var lblM=el('div','tp-lbl',loc('分钟','Minute','Minit'));
    var gridM=el('div','tp-grid-m');gridM.id='tp-gm';

    var nudge=el('div','tp-nudge');
    var bm1=el('button','chip','−1');bm1.type='button';bm1.setAttribute('aria-label',loc('减 1 分钟','Minus 1 minute','Tolak 1 minit'));
    var bp1=el('button','chip','+1');bp1.type='button';bp1.setAttribute('aria-label',loc('加 1 分钟','Plus 1 minute','Tambah 1 minit'));
    var mNow=el('span','tp-mnow');mNow.id='tp-mnow';
    bm1.onclick=function(){var tot=(tpState.h*60+tpState.m+1439)%1440;tpState.h=Math.floor(tot/60);tpState.m=tot%60;paintPicker()};
    bp1.onclick=function(){var tot=(tpState.h*60+tpState.m+1)%1440;tpState.h=Math.floor(tot/60);tpState.m=tot%60;paintPicker()};
    nudge.appendChild(bm1);nudge.appendChild(mNow);nudge.appendChild(bp1);

    var acts=el('div','acts');
    var bClr=el('button','tp-clr',loc('清除','Clear','Kosongkan'));bClr.type='button';bClr.id='tp-clr';
    var bCancel=el('button',null,loc('取消','Cancel','Batal'));bCancel.type='button';
    var bOk=el('button','ok',loc('确定','OK','OK'));bOk.type='button';
    bClr.onclick=function(){commitPicker('')};
    bCancel.onclick=closePicker;
    bOk.onclick=function(){commitPicker(pad2(tpState.h)+':'+pad2(tpState.m))};
    acts.appendChild(bClr);acts.appendChild(bCancel);acts.appendChild(bOk);

    dlg.appendChild(head);dlg.appendChild(ampm);dlg.appendChild(lblH);dlg.appendChild(gridH);
    dlg.appendChild(lblM);dlg.appendChild(gridM);dlg.appendChild(nudge);dlg.appendChild(acts);
    mk.appendChild(dlg);
    mk.onclick=closePicker;
    document.body.appendChild(mk);
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&mk.classList.contains('show'))closePicker()});
    tpMask=mk;return mk}

  function paintPicker(){
    if(!tpMask)return;
    var h24=is24(),val=pad2(tpState.h)+':'+pad2(tpState.m);
    tpMask.querySelector('#tp-prev').textContent=formatTimeVal(val);
    tpMask.querySelector('#tp-mnow').textContent=pad2(tpState.m)+loc(' 分',' min',' min');
    var ampm=tpMask.querySelector('#tp-ampm');
    ampm.hidden=h24;
    if(!h24){
      ampm.querySelector('[data-ap="0"]').classList.toggle('on',tpState.h<12);
      ampm.querySelector('[data-ap="1"]').classList.toggle('on',tpState.h>=12)}
    var gh=tpMask.querySelector('#tp-gh');gh.innerHTML='';
    gh.classList.toggle('h12',!h24);
    var hours=h24?[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23]:[12,1,2,3,4,5,6,7,8,9,10,11];
    hours.forEach(function(hv){
      var isOn=h24?(tpState.h===hv):(((tpState.h%12)||12)===hv);
      var b=el('button','tp-cell'+(isOn?' on':''),h24?pad2(hv):String(hv));
      b.type='button';
      b.onclick=function(){
        if(h24)tpState.h=hv;
        else{var pm=tpState.h>=12;tpState.h=(hv%12)+(pm?12:0)}
        paintPicker()};
      gh.appendChild(b)});
    var gm=tpMask.querySelector('#tp-gm');gm.innerHTML='';
    for(var mv=0;mv<60;mv+=5){
      (function(mVal){
        var b=el('button','tp-cell'+(tpState.m===mVal?' on':''),pad2(mVal));
        b.type='button';
        b.onclick=function(){tpState.m=mVal;paintPicker()};
        gm.appendChild(b)})(mv)}
    tpMask.querySelector('#tp-clr').hidden=!tpState.allowClear}

  function openPicker(inp){
    if(inp.disabled)return;
    buildPicker();
    var m=t2min(inp.value);
    if(isNaN(m)){var now=new Date();tpState.h=now.getHours();tpState.m=Math.floor(now.getMinutes()/5)*5}
    else{tpState.h=Math.floor(m/60)%24;tpState.m=m%60}
    tpState.inp=inp;
    tpState.allowClear=!!(inp.closest&&inp.closest('#rml'));
    paintPicker();
    tpMask.classList.add('show')}

  function closePicker(){if(tpMask)tpMask.classList.remove('show');tpState.inp=null}
  function commitPicker(val){
    var inp=tpState.inp;
    closePicker();
    if(!inp)return;
    if(inp.value!==val){
      inp.value=val;
      try{inp.dispatchEvent(new Event('input',{bubbles:true}))}catch(e){}
      try{inp.dispatchEvent(new Event('change',{bubbles:true}))}catch(e){}}
    syncBtn(inp)}

  function enhanceTimeInput(inp){
    if(!inp||inp.tagName!=='INPUT'||inp.type!=='time')return;
    if(inp._tpBtn){syncBtn(inp);return}
    var b=document.createElement('button');
    b.type='button';
    b.className='tp-btn'+(inp.classList.contains('sel')?' sel':'');
    b.onclick=function(ev){ev.preventDefault();ev.stopPropagation();openPicker(inp)};
    inp.classList.add('tp-native');
    inp.tabIndex=-1;
    inp.setAttribute('aria-hidden','true');
    inp._tpBtn=b;
    if(inp.nextSibling)inp.parentNode.insertBefore(b,inp.nextSibling);
    else inp.parentNode.appendChild(b);
    ['input','change'].forEach(function(ev){inp.addEventListener(ev,function(){syncBtn(inp)})});
    syncBtn(inp)}

  function refreshTimePickers(root){
    var scope=(root&&root.querySelectorAll)?root:document;
    var list=scope.querySelectorAll('input[type="time"]');
    for(var i=0;i<list.length;i++)enhanceTimeInput(list[i])}
  window.refreshTimePickers=refreshTimePickers;

  // 挂钩常见触发点，保证按钮文本与禁用状态即时同步
  var _oDlg=window.openDlg;
  if(typeof _oDlg==='function')window.openDlg=function(){var r=_oDlg.apply(this,arguments);refreshTimePickers();return r};
  var h24cb=document.getElementById('h24');
  if(h24cb)h24cb.addEventListener('change',function(){setTimeout(refreshTimePickers,0)});
  var nhwcb=document.getElementById('nhw');
  if(nhwcb)nhwcb.addEventListener('change',function(){setTimeout(refreshTimePickers,0)});
  var ddur=document.getElementById('ddur');
  if(ddur)ddur.addEventListener('click',function(){setTimeout(refreshTimePickers,0)});

  // 监听会动态生成 <input type="time"> 的 3 个容器（仅在存在未增强输入框时执行，且断开观察避免自触发死循环）
  if(window.MutationObserver){
    ['perl','rml','ail'].forEach(function(id){
      var box=document.getElementById(id);if(!box)return;
      var obs=new MutationObserver(function(){
        if(!box.querySelector('input[type="time"]:not(.tp-native)'))return;
        obs.disconnect();
        try{refreshTimePickers(box)}finally{obs.observe(box,{childList:true,subtree:true})}});
      obs.observe(box,{childList:true,subtree:true})})}

  refreshTimePickers();
})();

;
/* === js/settings.js === */
// 设置：外观、日历、多课表与归档、课表时间范围、备份
var THEMES=[['system','🌗 跟随系统'],['light','☀️ 亮色'],['dark','🌙 暗色']];
var ACCS=['#ff8f4d','#ff7aa2','#e85d75','#9b7bff','#4da3ff','#2ec4a6','#7bc043','#f5b700'];
var WSS=[[0,'周一'],[6,'周日'],[5,'周六']];
function saveSet(){put2('mochi-set',SET)}

// ---- 外观（向导也会用到这两个组件）----
function mkThemeChips(box,after){
  box.innerHTML='';
  THEMES.forEach(function(t){var b=el('button','chip'+(SET.theme===t[0]?' on':''),t[1]);
    b.onclick=function(){SET.theme=t[0];saveSet();applyTheme();mkThemeChips(box,after);if(after)after()};box.appendChild(b)})}
function mkAccSw(box,after){
  box.innerHTML='';
  var curA=(SET.acc||DEF_ACC).toLowerCase();
  ACCS.forEach(function(c){var i=el('i',curA===c?'on':'');i.style.background=c;i.title=c;
    i.onclick=function(){SET.acc=c===DEF_ACC?'':c;saveSet();applyTheme();mkAccSw(box,after);if(after)after()};box.appendChild(i)});
  var lab=el('label','custom'),ci=el('input');ci.type='color';ci.value=/^#[0-9a-f]{6}$/i.test(SET.acc||'')?SET.acc:DEF_ACC;
  ci.oninput=function(){SET.acc=ci.value;applyTheme()};
  ci.onchange=function(){SET.acc=ci.value;saveSet();applyTheme();mkAccSw(box,after);if(after)after()};
  lab.appendChild(el('span',null,'自选'));lab.appendChild(ci);box.appendChild(lab)}
if(window.mkWpRow)mkWpRow(document.getElementById('wprow'));if(window.mkLangRow)mkLangRow(document.getElementById('lngrow'));mkThemeChips(document.getElementById('thm'));mkAccSw(document.getElementById('acc'));

// ---- 日历 ----
// 一周起始日变了：按真实日期把所有已存的周重新归位，数据不会丢也不会错位
function rebucketAll(o,n){
  if(o===n)return;
  function nw(w,wd){var dn=w*7-3+o+((wd-o+7)%7);return Math.floor((dn+3-n)/7)}
  TTS.list.forEach(function(t){
    var W=weeksOf(t.id),kd=tkOf('mochi-dn',t.id),D=lget(kd,null),N={};
    Object.keys(W).forEach(function(w){W[w].forEach(function(e){var w2=nw(+w,e.day);(N[w2]=N[w2]||[]).push(e)})});
    weekKeysOf(t.id).forEach(function(k){localStorage.removeItem(k)});
    Object.keys(N).forEach(function(w){put2(wkKeyOf(t.id,w),N[w])});
    if(D){var M={};Object.keys(D).forEach(function(k){var m=k.match(/^(-?\d+)-(\d)-(.*)$/);if(!m){M[k]=D[k];return}M[nw(+m[1],+m[2])+'-'+m[2]+'-'+m[3]]=D[k]});put2(kd,M)}
  })}
var wsel=document.getElementById('wsel');
WSS.forEach(function(p){var o=el('option',null,p[1]);o.value=p[0];wsel.appendChild(o)});wsel.value=SET.ws;
wsel.onchange=function(){var o=SET.ws,n=+wsel.value;rebucketAll(o,n);SET.ws=n;saveSet();location.reload()};
var hwk=document.getElementById('hwk'),h24=document.getElementById('h24');hwk.checked=!!SET.hw;h24.checked=!!SET.h24;
function redrawAll(){draw();rFx();rPer();if(typeof rHw==='function')rHw();if(typeof dlgRefill==='function')dlgRefill()}
hwk.onchange=function(){SET.hw=hwk.checked;saveSet();redrawAll()};
h24.onchange=function(){SET.h24=h24.checked;saveSet();redrawAll()};
var sh0=document.getElementById('sh0'),sh1=document.getElementById('sh1');
for(var hi=0;hi<=22;hi++){var o0=el('option',null,'常用时间 从 '+hi+':00');o0.value=hi;sh0.appendChild(o0)}
sh0.value=Math.max(0,Math.min(22,+SET.h0||0));
for(var hj=2;hj<=24;hj++){var o1=el('option',null,'到 '+hj+':00');o1.value=hj;sh1.appendChild(o1)}
sh1.value=Math.max(2,Math.min(24,+SET.h1||22));
function saveHours(src){
  var h0=+sh0.value,h1=+sh1.value;
  if(h1<=h0){
    if(src===sh0){h1=Math.min(24,h0+1);sh1.value=h1}
    else{h0=Math.max(0,h1-1);sh0.value=h0}
  }
  SET.h0=h0;SET.h1=h1;H0=SET.h0;H1=SET.h1;saveSet();draw();
  if(typeof wkScrollNow==='function')wkScrollNow();
  if(window.showToast)showToast('常用时间已更新：'+h0+':00–'+h1+':00');
}
sh0.onchange=function(){saveHours(sh0)};
sh1.onchange=function(){saveHours(sh1)};


// ---- 视图：密度 / 吸附 / 折叠周末 / 列表里显示的字段 ----
(function(){
  var dn=document.getElementById('vdens'),sn=document.getElementById('vsnap'),wc=document.getElementById('vwkc'),sr=document.getElementById('vsr'),st=document.getElementById('vst');
  dn.value=SET.dens||'std';sn.value=String(SET.snap||15);wc.checked=!!SET.wkc;sr.checked=SET.sr!==false;st.checked=SET.st!==false;
  dn.onchange=function(){SET.dens=dn.value;saveSet();location.reload()};
  sn.onchange=function(){SET.snap=+sn.value;saveSet()};
  wc.onchange=function(){SET.wkc=wc.checked;saveSet();draw()};
  sr.onchange=function(){SET.sr=sr.checked;saveSet();draw()};
  st.onchange=function(){SET.st=st.checked;saveSet();draw()};
})();

// ---- 多课表与归档 ----
function cntLessons(t){return lget(tkOf('mochi-fx',t.id),[]).length}
function switchTT(id){TTS.active=id;ttSave();location.reload()}
function liveList(){return TTS.list.filter(function(t){return !t.arch})}
function rTT(){
  var box=document.getElementById('ttl');box.innerHTML='';document.getElementById('ttn').textContent=TT.name;
  function row(t){
    var r=el('div','tp'),n=el('div','n'),act=t.id===TT.id;
    n.appendChild(el('b',null,(act?'✅ ':'')+t.name));
    n.appendChild(el('small',null,cntLessons(t)+' 门固定课'+(t.cyc>1?' · '+t.cyc+' 周循环':'')));
    r.appendChild(n);
    if(!t.arch&&!act){var go=el('button',null,'切换');go.onclick=function(){switchTT(t.id)};go.style.fontSize='13px';r.appendChild(go)}
    var rn=el('button',null,'✏️');rn.title='重命名';
    rn.onclick=function(){var v=prompt('课表名称',t.name);if(v&&v.trim()){t.name=v.trim().slice(0,12);ttSave();rTT();ttSel()}};r.appendChild(rn);
    var ar=el('button',null,t.arch?'♻️':'📦');ar.title=t.arch?'恢复':'归档';
    ar.onclick=function(){
      if(!t.arch&&liveList().length<=1){showToast('至少要保留一个正在用的课表');return}
      t.arch=!t.arch;ttSave();
      if(t.arch&&act){var o=liveList()[0];switchTT(o.id)}else{rTT();ttSel()}};r.appendChild(ar);
    var dl2=el('button',null,'🗑');dl2.title='删除';
    dl2.onclick=async function(){
      if(TTS.list.length<=1){showToast('这是唯一的课表，不能删');return}
      if(!t.arch&&liveList().length<=1){showToast('至少要保留一个正在用的课表');return}
      if(!(await askConfirm('删除课表「'+t.name+'」及里面所有安排、课程、任务？不能恢复。（想保留请用“归档”）',{okText:'删除课表',danger:true})))return;
      lget(tkOf('mochi-hw',t.id),[]).forEach(function(h){(h.att||[]).forEach(function(a){fileDel(a.id)})});   // 作业附件一起删
      ['mochi-fx','mochi-dn','mochi-rp','mochi-hw'].forEach(function(b){try{localStorage.removeItem(tkOf(b,t.id))}catch(e){}});weekKeysOf(t.id).forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});try{localStorage.removeItem(tkOf('mochi-wk',t.id))}catch(e){}
      TTS.list=TTS.list.filter(function(z){return z!==t});ttSave();
      if(act)switchTT(liveList()[0].id);else{rTT();ttSel()}};r.appendChild(dl2);
    return r}
  liveList().forEach(function(t){box.appendChild(row(t))});
  var ar2=TTS.list.filter(function(t){return t.arch});
  if(ar2.length){box.appendChild(el('div','msg','📦 已归档（数据保留，不再出现在切换列表）'));ar2.forEach(function(t){box.appendChild(row(t))})}
}
document.getElementById('tta').onclick=async function(){
  var v=prompt('新课表叫什么？例如：运动、备考','');if(!v||!v.trim())return;
  var t={id:'t'+uid(),name:v.trim().slice(0,12),arch:false,cyc:1,anc:mondayDn(todayDn),per:TT.per.map(function(p){return {s:p.s,e:p.e}})};
  TTS.list.push(t);ttSave();
  if(await askConfirm('已创建「'+t.name+'」。现在切换过去吗？',{okText:'切换',cancelText:'稍后'}))switchTT(t.id);else{rTT();ttSel()}};

// ---- 备份（可选连附件一起导出）----
function backupObj(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k.indexOf('mochi-')===0&&k.indexOf('mochi-sync')!==0)o[k]=localStorage.getItem(k)}return o}
function b64Of(blob){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){var s=String(r.result);ok(s.slice(s.indexOf(',')+1))};r.onerror=no;r.readAsDataURL(blob)})}
function saveJson(o,name){
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.download=name;
  document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500)}
function bname(x){return 'mochi-backup'+(x||'')+'-'+d.getFullYear()+pad2(d.getMonth()+1)+pad2(d.getDate())+'.json'}
document.getElementById('bex').onclick=function(){
  saveJson(backupObj(),bname());
  document.getElementById('semsg').textContent='已导出（不含附件）。请把文件存好，例如传到云盘。'};
document.getElementById('bexf').onclick=async function(){
  var msg=document.getElementById('semsg');
  if(typeof FDB==='undefined'||!FDB){msg.textContent='附件功能没加载（缺少 Dexie 库），只能导出普通备份。';return}
  try{
    msg.textContent='正在打包附件…';var o=backupObj(),L=await FDB.files.toArray(),F=[];
    for(var i=0;i<L.length;i++){var r=L[i];if(!r.blob)continue;F.push({id:r.id,hw:r.hw,name:r.name,type:r.type,size:r.size,data:await b64Of(r.blob)})}
    o.__files=F;saveJson(o,bname('-附件'));
    msg.textContent='已导出，含 '+F.length+' 个附件。文件可能比较大，请存好。'
  }catch(e){msg.textContent='导出失败：'+String(e.message||e).slice(0,80)}};
document.getElementById('bim').onclick=function(){document.getElementById('bfile').click()};
document.getElementById('bfile').onchange=function(){
  var f=this.files[0];if(!f)return;var fr=new FileReader(),inp=this;
  fr.onload=async function(){try{
    var o=JSON.parse(fr.result),ks=Object.keys(o).filter(function(k){return k.indexOf('mochi-')===0&&k.indexOf('mochi-sync')!==0});
    if(!ks.length)throw 0;if(!(await askConfirm('导入会覆盖目前的内容，确定吗？',{okText:'覆盖导入',danger:true})))return;
    if(Array.isArray(o.__files)&&o.__files.length&&typeof FDB!=='undefined'&&FDB){
      for(var i=0;i<o.__files.length;i++){var x=o.__files[i];
        var bin=atob(x.data),u8=new Uint8Array(bin.length);for(var j=0;j<bin.length;j++)u8[j]=bin.charCodeAt(j);
        await FDB.files.put({id:x.id,hw:x.hw||'',name:x.name,type:x.type,size:x.size,blob:new Blob([u8],{type:x.type}),ts:Date.now(),up:0})}}
    // 旧备份里是“所有周一个键”，导入时先清掉现有的按周键，避免新旧混在一起
    if(ks.some(function(k){return /^mochi-wk(-|$)/.test(k)||k.indexOf('mochi-wk:')===0}))
      TTS.list.forEach(function(t){weekKeysOf(t.id).forEach(function(k){localStorage.removeItem(k)})});
    ks.forEach(function(k){localStorage.setItem(k,String(o[k]))});location.reload()
  }catch(e){document.getElementById('semsg').textContent='这个文件不是有效的备份。'}inp.value=''};
  fr.readAsText(f)};

;
/* === js/wizard.js === */
// 首次向导（3 步极简）：欢迎与语言 → 日历基础 → 主题与配色。全新用户自动弹出，也可在设置里重新运行。
var WZ = { i: 0, ws: SET.ws, hw: SET.hw, h24: SET.h24, cyc: TT.cyc || 1 };
var wzm = document.getElementById('mask4'),
    wzb = document.getElementById('wzb'),
    wzt = document.getElementById('wzt'),
    wzs = document.getElementById('wzs');
var STEPS = ['welcome', 'habit', 'look'], WZN = STEPS.length - 1;
var WZT = {
  welcome: '欢迎来到 Mochi',
  habit: '日历习惯',
  look: '挑个样子'
};
var CYC_LABELS = ['不轮换', '每 2 周轮换', '每 3 周轮换', '每 4 周轮换'];

function wzField(label, input) {
  var l = el('label', 'wzf');
  l.appendChild(el('span', null, label));
  l.appendChild(input);
  return l;
}
function wzToggle(label, input) {
  var l = el('label', 'wzf wzf-tgl');
  l.appendChild(input);
  l.appendChild(el('span', null, label));
  return l;
}

function wzStep() {
  if (!wzb || !wzm) return;
  wzb.innerHTML = '';
  var K = STEPS[WZ.i];
  if (wzt) wzt.textContent = tr(WZT[K]);
  if (wzs) wzs.textContent = '';
  wzm.dataset.wzStep = K;
  var cnt = document.getElementById('wzcount');
  if (cnt) cnt.textContent = (WZ.i + 1) + ' / ' + STEPS.length;
  var prog = document.getElementById('wzprogress');
  if (prog) prog.innerHTML = STEPS.map(function (_, n) { return '<span class="' + (n <= WZ.i ? 'active' : '') + '"></span>'; }).join('');
  var prev = document.getElementById('wzp');
  if (prev) prev.hidden = !WZ.i;
  var next = document.getElementById('wzn');
  if (next) next.textContent = tr(WZ.i === WZN ? '开始使用' : '下一步') + (WZ.i === WZN ? '' : ' →');
  var skip = document.getElementById('wzk');
  if (skip) skip.hidden = WZ.i === WZN;

  if (K === 'welcome') {
    var hero = el('div', 'wz-hero');
    var im = el('img');
    im.src = 'icons/icon.svg';
    im.alt = 'Mochi';
    im.width = 96;
    im.height = 96;
    hero.appendChild(im);
    hero.appendChild(el('h2', null, tr('Mochi 时间表')));
    hero.appendChild(el('p', 'wz-sub', tr('简洁好用的个人课表、任务与日程工具，数据默认保存在你的设备上。')));
    wzb.appendChild(hero);
    wzb.appendChild(el('div', 'wz-section-title', tr('选择语言')));
    var lg = el('div', 'chips');
    if (window.mkLangChips) mkLangChips(lg);
    wzb.appendChild(lg);
    wzb.appendChild(el('div', 'wz-note', tr('之后可以随时在菜单或设置里更改。')));
  }

  if (K === 'habit') {
    var ws = el('select', 'sel');
    WSS.forEach(function (p) {
      var o = el('option', null, p[1]);
      o.value = p[0];
      ws.appendChild(o);
    });
    ws.value = WZ.ws;
    ws.onchange = function () { WZ.ws = +ws.value; };
    wzb.appendChild(wzField('一周从哪天开始', ws));

    var hw = el('input');
    hw.type = 'checkbox';
    hw.checked = !!WZ.hw;
    hw.onchange = function () { WZ.hw = hw.checked; };
    wzb.appendChild(wzToggle('隐藏周末', hw));

    var h24 = el('input');
    h24.type = 'checkbox';
    h24.checked = !!WZ.h24;
    h24.onchange = function () { WZ.h24 = h24.checked; };
    wzb.appendChild(wzToggle('24 小时制', h24));

    var cy = el('select', 'sel');
    for (var k = 1; k <= 4; k++) {
      var o = el('option', null, CYC_LABELS[k - 1]);
      o.value = k;
      cy.appendChild(o);
    }
    cy.value = WZ.cyc;
    cy.onchange = function () { WZ.cyc = +cy.value; };
    wzb.appendChild(wzField('课表轮换', cy));
  }

  if (K === 'look') {
    wzb.appendChild(el('div', 'msg', tr('挑个喜欢的主题和强调色，之后随时能在设置里改。')));
    var a = el('div', 'chips'), b = el('div', 'swatches');
    wzb.appendChild(a);
    wzb.appendChild(b);
    if (typeof mkThemeChips === 'function') mkThemeChips(a);
    if (typeof mkAccSw === 'function') mkAccSw(b);
  }
}

function wzSyncControls() {
  var elWs = document.getElementById('wsel'); if (elWs) elWs.value = SET.ws;
  var elHw = document.getElementById('hwk'); if (elHw) elHw.checked = !!SET.hw;
  var elH24 = document.getElementById('h24'); if (elH24) elH24.checked = !!SET.h24;
  var elCyc = document.getElementById('cyc'); if (elCyc) elCyc.value = TT.cyc || 1;
  var thm = document.getElementById('thm'); if (thm && typeof mkThemeChips === 'function') mkThemeChips(thm);
  var acc = document.getElementById('acc'); if (acc && typeof mkAccSw === 'function') mkAccSw(acc);
}

function wzApply() {
  var wsChanged = WZ.ws !== SET.ws;
  if (WZ.cyc !== (TT.cyc || 1)) {
    TT.cyc = WZ.cyc;
    TT.anc = mondayDn(todayDn);
    ttSave();
  }
  if (wsChanged && typeof rebucketAll === 'function') {
    rebucketAll(SET.ws, WZ.ws);
  }
  SET.ws = WZ.ws;
  SET.hw = !!WZ.hw;
  SET.h24 = !!WZ.h24;
  SET.wiz = true;
  saveSet();
  if (typeof applyTheme === 'function') applyTheme();
  if (wsChanged) {
    curW = weekNum(d);
    thisW = curW;
    WK = weeksOf(TT.id);
    data = WK[curW] || [];
    WK[curW] = data;
  }
  wzSyncControls();
}

function wzCloseAndDraw() {
  if (wzm) wzm.classList.remove('show');
  document.body.classList.remove('wz-open');
  if (typeof draw === 'function') draw();
  if (typeof rFx === 'function') rFx();
  if (typeof rPer === 'function') rPer();
  if (typeof rHw === 'function') rHw();
  if (typeof ttSel === 'function') ttSel();
  if (typeof VM !== 'undefined' && VM === 'month' && typeof drawMonth === 'function') drawMonth();
  else if (typeof wkScrollNow === 'function' && ((typeof VM !== 'undefined' && VM === 'week') || (typeof WIDE !== 'undefined' && WIDE.matches))) {
    setTimeout(wkScrollNow, 40);
  }
}

function wzDone() {
  wzApply();
  wzCloseAndDraw();
}

function showWiz() {
  WZ = { i: 0, ws: SET.ws, hw: SET.hw, h24: SET.h24, cyc: TT.cyc || 1 };
  wzStep();
  if (wzm) wzm.classList.add('show');
  document.body.classList.add('wz-open');
}

var wznBtn = document.getElementById('wzn');
if (wznBtn) wznBtn.onclick = function () { if (WZ.i === WZN) { wzDone(); return; } WZ.i++; wzStep(); };
var wzpBtn = document.getElementById('wzp');
if (wzpBtn) wzpBtn.onclick = function () { if (WZ.i > 0) { WZ.i--; wzStep(); } };
var wzkBtn = document.getElementById('wzk');
if (wzkBtn) wzkBtn.onclick = function () { SET.wiz = true; saveSet(); wzCloseAndDraw(); };
var wzrBtn = document.getElementById('wzr');
if (wzrBtn) wzrBtn.onclick = showWiz;

if (typeof FRESH !== 'undefined' && FRESH && !SET.wiz) showWiz();

;
/* === js/holidays.js === */
// 假期：一段日期范围。重复活动可选“假期里不出现”；固定课表可选“假期里隐藏”。
// 数据 HOL（mochi-hol）与 isHol() 在 recur.js；这里只是设置页的界面。
(function(){
  var box=document.getElementById('hol'),n=document.getElementById('holn'),a=document.getElementById('hola'),b=document.getElementById('holb'),fxh=document.getElementById('fxh');
  function render(){
    box.innerHTML='';
    if(!HOL.length)box.appendChild(el('div','msg','还没有假期。加入后，勾了“假期里不出现”的重复活动会自动跳过这些日子。'));
    HOL.slice().sort(function(x,y){return x.a-y.a}).forEach(function(h){
      var r=el('div','tp'),t=el('div','n',h.n||'假期');
      t.appendChild(el('small',null,dfmt(h.a,'YYYY/M/D')+(h.b!==h.a?' – '+dfmt(h.b,'YYYY/M/D'):'')+(h.b<todayDn?'（已过）':'')));
      var x=el('button',null,'×');x.onclick=function(){HOL=HOL.filter(function(z){return z!==h});holSave();render();draw()};
      r.appendChild(t);r.appendChild(x);box.appendChild(r)})}
  document.getElementById('holadd').onclick=function(){
    if(!isoValid(a.value)){showToast('请选开始日期');return}
    var s=dnFromIso(a.value),e=isoValid(b.value)?dnFromIso(b.value):s;
    if(e<s){showToast('结束日期不能早于开始日期');return}
    HOL.push({id:uid(),n:n.value.trim().slice(0,12),a:s,b:e});holSave();n.value=a.value=b.value='';render();draw()};
  fxh.checked=!!SET.fxh;
  fxh.onchange=function(){SET.fxh=fxh.checked;saveSet();draw()};
  render();
})();

;
/* === js/account.js === */
// 设置页：账号与云同步面板
(function(){
  var box=document.getElementById('cloud');
  if(!box)return;
  function inp(type,ph){var i=el('input');i.type=type;i.placeholder=ph;i.autocomplete=type==='password'?'current-password':'email';i.setAttribute('aria-label',ph);return i}
  function render(){
    box.innerHTML='';
    var s=window.cloud?cloud.state():{state:'off',msg:'未启用'},u=window.cloud&&cloud.user();
    if(!window.cloud||!cloud.ready()){box.appendChild(el('div','msg','☁️ '+s.msg+'。不开也能正常使用，数据只存在这台设备里。'));return}
    if(!u){
      var msg=el('div','msg','登录后，课表、作业、学习进度会在你的所有设备间同步。'),form=el('div','acc');
      var native=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());   // 手机 App 的 WebView 不能用 Google 网页登录
      var all=[];
      function busy(v){all.forEach(function(b){b.disabled=v})}
      if(!native&&cloud.signInGoogle){
        var gb=el('button','gbtn');gb.type='button';
        gb.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>使用 Google 继续</span>';
        gb.onclick=function(){
          busy(true);msg.textContent='正在跳转到 Google…';
          cloud.signInGoogle().catch(function(x){
            var m=String((x&&x.message)||x);
            msg.textContent=/provider is not enabled|Unsupported provider/i.test(m)?'Google 登录还没在后台开启（站长要先在 Supabase 里打开 Google 登录）':'失败：'+m.slice(0,100);
            busy(false)})};
        all.push(gb);form.appendChild(gb);form.appendChild(el('div','or','或用邮箱'))}
      var em=inp('email','邮箱'),pw=inp('password','密码（至少 6 位）');
      var bi=el('button','p','登录'),bu=el('button','s','注册'),r2=el('div','abtns');
      bi.type=bu.type='button';all.push(bi,bu);
      function go(fn,okm){
        var e=em.value.trim(),p=pw.value;if(!e||p.length<6){msg.textContent='请填邮箱和至少 6 位的密码';return}
        busy(true);msg.textContent='请稍等…';
        fn(e,p).then(function(d){
          if(okm&&d&&!d.session)msg.textContent='注册成功！请到邮箱点确认链接，然后回来登录。';
          else render()
        }).catch(function(x){msg.textContent='失败：'+String(x.message||x).slice(0,100)}).then(function(){busy(false)})}
      bi.onclick=function(){go(cloud.signIn)};bu.onclick=function(){go(cloud.signUp,true)};
      r2.appendChild(bi);r2.appendChild(bu);form.appendChild(em);form.appendChild(pw);form.appendChild(r2);
      box.appendChild(form);box.appendChild(msg);return}
    var t=el('div','tp'),n=el('div','n','✅ '+u.email);n.appendChild(el('small',null,s.msg||''));t.appendChild(n);box.appendChild(t);
    var r=el('div','row'),b1=el('button',null,'立即同步'),b2=el('button',null,'退出登录');
    b1.onclick=function(){cloud.syncNow()};
    b2.onclick=async function(){
      var clr=await askConfirm('退出登录。\n\n要同时清除这台设备上的数据吗？（数据仍保存在云端，适合公用电脑）',{title:'退出登录',okText:'清除本机',cancelText:'保留本机',danger:true});
      cloud.signOut(clr).then(function(){if(clr)location.reload();else render()})};
    r.appendChild(b1);r.appendChild(b2);box.appendChild(r);
    box.appendChild(el('div','msg','附件文件在登录后会自动上传到云端，换设备也能打开。'));
  }
  if(window.cloud){cloud.on(render)}
  render();
})();

;
/* === js/sched.js === */
// 只读：读取“任意一天”的全部安排（手动活动 + 重复活动 + 固定课程）。
// 给「问问 Mochi」（生成日程快照）和「导入 .ics」（查冲突 / 去重）用。不修改任何数据。
var Sched=(function(){
  function weekOf(dn){return Math.floor((dn+3-SET.ws)/7)}
  function blocks(C,w){return C[w]||(C[w]={fx:fxBlocks(w),rp:rpBlocks(w)})}
  // 某一天的安排，按开始时间排序。k：m=手动（有 ref，可改）r=重复活动 f=固定课程（只读）。C 是缓存对象（同一批查询共用）。
  function dayItems(dn,C){
    C=C||{};var w=weekOf(dn),wd=dnDate(dn).wd,B=blocks(C,w),out=[],arr=(w===curW?data:WK[w])||[];
    arr.forEach(function(x,i){if(x.day===wd)out.push({k:'m',ref:'m'+w+'_'+i,t:x.t,s:x.s,e:x.e,done:!!DN[kk(x,w)]})});
    B.rp.forEach(function(b){if(b.dn===dn)out.push({k:'r',t:b.t,s:b.s,e:b.e})});
    B.fx.forEach(function(b){if(b.dn===dn)out.push({k:'f',t:b.t,s:b.s,e:b.e})});
    spillBlocks(dn).forEach(function(b){out.push({k:'r',t:b.t,s:0,e:b.e})});   // 前一天跨午夜延伸过来的部分：只读占位
    return out.sort(function(a,b){return a.s-b.s||a.e-b.e})}
  // 空闲时段：显示范围（H0–H1）里扣掉所有安排；from 之前的不算（今天已过去的时间）；短于 minLen 分钟的丢掉。
  function freeWindows(items,from,minLen){
    var a=Math.max(H0*60,from||0),b=H1*60,out=[],t=a;minLen=minLen||30;
    items.forEach(function(x){if(x.s>t&&x.s-t>=minLen)out.push([t,Math.min(x.s,b)]);if(x.e>t)t=x.e});
    if(b-t>=minLen)out.push([t,b]);
    return out.filter(function(r){return r[1]>r[0]})}
  function nowMin(){var n=new Date();return n.getHours()*60+n.getMinutes()}
  // 给 AI 的快照：从今天起 n 天（跳过隐藏的周末）+ 未完成作业。刻意做得很小（几 KB）。
  function snapshot(n){
    var C={},days=[],now=nowMin();
    for(var i=0;i<(n||14);i++){
      var dn=todayDn+i,wd=dnDate(dn).wd;if(hiddenDay(wd))continue;
      var it=dayItems(dn,C);
      days.push({date:isoOf(dn),wd:wd,
        items:it.map(function(x){var o={k:x.k,t:x.t,s:x.s,e:x.e};if(x.ref)o.ref=x.ref;if(x.done)o.done=1;return o}),
        free:freeWindows(it,i===0?Math.ceil(now/15)*15:0)})}
    var hw=HW.filter(function(h){return !h.done}).slice(0,40).map(function(h){return {id:h.id,t:h.t,sb:h.sb||'',due:h.due||''}});
    return {today:isoOf(todayDn),wd:todayIdx,now:now,h0:H0,h1:H1,days:days,hw:hw}}
  // ref（'m<周>_<序号>'）→ {w,i,x}；找不到返回 null
  function byRef(ref){
    var m=/^m(-?\d+)_(\d+)$/.exec(String(ref));if(!m)return null;
    var w=+m[1],i=+m[2],arr=(w===curW?data:WK[w])||[],x=arr[i];return x?{w:w,i:i,x:x,arr:arr}:null}
  return {weekOf:weekOf,dayItems:dayItems,freeWindows:freeWindows,snapshot:snapshot,byRef:byRef}
})();

;
/* === js/undo.js === */
// 撤销：在“批量写入”（AI 助手改动、导入日历、AI 添加）之前拍一张快照，之后弹出一条带「撤销」的提示。
// 快照 = 当前课表的 全部周的活动 + 重复 / 作业 / 固定课 / 完成记录 + 假期，原样（字符串）存起来；撤销 = 写回去再刷新页面，最稳妥。
var Undo=(function(){
  function keys(){return [K_RP,K_HW,K_FX,K_DN,'mochi-hol'].concat(weekKeysOf(TT.id))}   // v7：活动按周分键存储
  function snap(){var s={};keys().forEach(function(k){s[k]=localStorage.getItem(k)});return s}
  function restore(s){
    weekKeysOf(TT.id).forEach(function(k){if(!(k in s))localStorage.removeItem(k)});   // 撤销后不该存在的周
    Object.keys(s).forEach(function(k){if(s[k]===null)localStorage.removeItem(k);else localStorage.setItem(k,s[k])})}
  var bar=null,tm=null;
  function hide(){if(bar){bar.remove();bar=null}clearTimeout(tm)}
  function toast(msg,s){
    hide();bar=el('div','undo');bar.setAttribute('role','status');
    bar.appendChild(el('span',null,msg));
    var b=el('button',null,'撤销');b.onclick=function(){restore(s);location.reload()};bar.appendChild(b);
    var x=el('button','x','✕');x.setAttribute('aria-label','关闭');x.onclick=hide;bar.appendChild(x);
    document.body.appendChild(bar);tm=setTimeout(hide,15000)}
  return {snap:snap,toast:toast,restore:restore}
})();

;
/* === js/ocr.js === */
// 本机 OCR（开源：Tesseract.js，Apache-2.0）→ 课表。图片只在这台设备上处理，不上传。
// 结构：
//  1) 纯函数（Node 里可测）：tsvToWords / blocksToWords / parse —— 把 OCR 的“词 + 位置”还原成课程列表（网格课表优先，列表式课表兜底）；
//  2) 浏览器部分 OCR.recognize：按需加载 Tesseract.js（固定版本、第一次使用前先征得同意）→ 预处理图片 → 识别 → parse。
// 任何识别结果都只是“候选”：必须在 AI 助手里逐项核对 / 修改，确认后才写入（见 js/ai.js）。
(function (root) {
  'use strict';
  var VERSION = '6.0.1', SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';      // 固定版本；升级时两处一起改

  // ---------- 小工具 ----------
  function isCJK(ch) { return /[\u3400-\u9fff\uf900-\ufaff]/.test(ch); }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function joinText(parts) {      // 中文字之间不加空格，其余加空格
    var out = ''; parts.forEach(function (p) { if (!p) return; if (out && !(isCJK(out.slice(-1)) && isCJK(p.charAt(0)))) out += ' '; out += p; }); return out;
  }
  function lev(a, b) {
    var m = a.length, n = b.length, d = [], i, j; if (!m) return n; if (!n) return m;
    for (i = 0; i <= m; i++) { d[i] = [i]; } for (j = 1; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    return d[m][n];
  }

  // ---------- 星期名（英 / 中 / 马来文）。0 = 周一 ----------
  var DAYN = [
    ['monday', 'mon', 'isnin', 'isn', '周一', '週一', '星期一', '礼拜一', '禮拜一'],
    ['tuesday', 'tues', 'tue', 'selasa', 'sel', '周二', '週二', '星期二', '礼拜二', '禮拜二'],
    ['wednesday', 'wed', 'rabu', 'rab', '周三', '週三', '星期三', '礼拜三', '禮拜三'],
    ['thursday', 'thurs', 'thur', 'thu', 'khamis', 'kha', '周四', '週四', '星期四', '礼拜四', '禮拜四'],
    ['friday', 'fri', 'jumaat', 'jumat', 'jum', '周五', '週五', '星期五', '礼拜五', '禮拜五'],
    ['saturday', 'sat', 'sabtu', 'sab', '周六', '週六', '星期六', '礼拜六', '禮拜六'],
    ['sunday', 'sun', 'ahad', 'ahd', '周日', '週日', '周天', '星期日', '星期天', '礼拜日', '礼拜天', '禮拜日']];
  function matchDay(text) {
    var s = String(text || '').toLowerCase().replace(/[^a-z\u3400-\u9fff\uf900-\ufaff]/g, '');
    if (!s) return -1;
    for (var d = 0; d < 7; d++) for (var k = 0; k < DAYN[d].length; k++) if (s === DAYN[d][k]) return d;
    if (/^[a-z]{5,}$/.test(s)) for (var d2 = 0; d2 < 7; d2++) for (var k2 = 0; k2 < DAYN[d2].length; k2++) { var w = DAYN[d2][k2]; if (w.length >= 5 && /^[a-z]+$/.test(w) && Math.abs(w.length - s.length) <= 1 && lev(s, w) <= 1) return d2; }
    return -1;
  }

  // ---------- 时间 ----------
  function fixDigits(s) { return String(s).replace(/[Oo]/g, '0').replace(/[lI|]/g, '1').replace(/S/g, '5').replace(/B/g, '8'); }
  var T1 = '(\\d{1,2})\\s*[:.,\\uFF1A]\\s*(\\d{2})\\s*([ap]\\.?m\\.?)?';
  var RANGE = new RegExp(T1 + '\\s*(?:[-\\u2013\\u2014~]|to|hingga|hingga|sehingga|\\u81f3)\\s*' + T1, 'i'), SINGLE = new RegExp(T1, 'i');
  function toMin(h, m, ap) { h = +h; m = +m; if (h > 24 || m > 59) return null; if (ap) { ap = ap.toLowerCase().charAt(0); if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0; } return h * 60 + m; }
  function parseTimes(text) {          // → { s, e|null, ap:boolean } 或 null
    var t = String(text || ''), c = /[:.,\uFF1A]/.test(t) ? t.replace(/[OolI|SB]/g, function (ch) { return fixDigits(ch); }) : t, m;
    if (!/\d/.test(c)) return null;
    if ((m = RANGE.exec(c))) { var a = toMin(m[1], m[2], m[3]), b = toMin(m[4], m[5], m[6]); if (a !== null && b !== null) return { s: a, e: b, ap: !!(m[3] || m[6]) }; }
    if ((m = SINGLE.exec(c))) { var s = toMin(m[1], m[2], m[3]); if (s !== null) return { s: s, e: null, ap: !!m[3] }; }
    return null;
  }

  // ---------- 输入归一：TSV / tesseract.js blocks → words ----------
  function tsvToWords(tsv) {
    var out = [], lines = String(tsv || '').split(/\r?\n/), i;
    for (i = 1; i < lines.length; i++) {
      var f = lines[i].split('\t'); if (f.length < 12 || f[0] !== '5') continue;
      var text = f.slice(11).join('\t').trim(); if (!text) continue;
      var x = +f[6], y = +f[7], w = +f[8], h = +f[9];
      out.push({ t: text, x0: x, y0: y, x1: x + w, y1: y + h, c: +f[10], ln: f[2] + '-' + f[3] + '-' + f[4] });
    }
    return out;
  }
  function blocksToWords(blocks) {
    var out = [], n = 0;
    (blocks || []).forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) { n++; (l.words || []).forEach(function (w) {
      var t = String(w.text || '').trim(); if (!t || !w.bbox) return; out.push({ t: t, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, c: w.confidence, ln: 'L' + n }); }); }); }); });
    return out;
  }

  // ---------- 词 → 记号（同一行里挨得很近的词并成一个）----------
  function tokenize(words, mh) {
    var ws = words.map(function (w) { return { t: w.t, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1, c: w.c, cy: (w.y0 + w.y1) / 2 }; }).sort(function (a, b) { return a.cy - b.cy || a.x0 - b.x0; });
    var rows = []; ws.forEach(function (w) { var r = rows[rows.length - 1]; if (r && Math.abs(w.cy - r.cy) <= mh * 0.5) { r.items.push(w); r.cy = (r.cy * (r.items.length - 1) + w.cy) / r.items.length; } else rows.push({ cy: w.cy, items: [w] }); });
    var toks = [];
    rows.forEach(function (r) {
      r.items.sort(function (a, b) { return a.x0 - b.x0; });
      var cur = null;
      r.items.forEach(function (w) {
        var lastCh = cur ? cur.parts[cur.parts.length - 1].slice(-1) : '', cjkGap = cur && isCJK(w.t.charAt(0)) && isCJK(lastCh) ? mh * 1.0 : mh * 0.9;
        if (cur && w.x0 - cur.x1 <= cjkGap) { cur.parts.push(w.t); cur.x1 = Math.max(cur.x1, w.x1); cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1); cur.cs.push([w.c, w.t.length]); }
        else { if (cur) toks.push(cur); cur = { parts: [w.t], x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, cs: [[w.c, w.t.length]] }; }
      });
      if (cur) toks.push(cur);
    });
    return toks.map(function (k) { var tw = 0, sw = 0; k.cs.forEach(function (p) { tw += p[1]; sw += p[0] * p[1]; }); return { t: joinText(k.parts), x0: k.x0, x1: k.x1, y0: k.y0, y1: k.y1, cx: (k.x0 + k.x1) / 2, cy: (k.y0 + k.y1) / 2, c: tw ? sw / tw : 0 }; });
  }

  var BREAKS = /^(rehat|istirehat|recess|break|lunch|assembly|perhimpunan|solat|sembahyang|休息|午休|午餐|课间|早会|集会)$/i;
  var ROOM = /^(?:(?:bilik|room|rm|kelas|makmal|dewan|lab|教室|室)\s*)?[A-Za-z]{0,3}[\s-]?\d{1,3}[A-Za-z]?$/;
  var TEACHER = /^(?:cikgu|cg|pn|puan|en|encik|mr|ms|mrs|miss|dr|ustaz|ustazah|teacher|tr)\b\.?/i;
  function splitCell(lines) {
    var title = [], room = '', teacher = '';
    lines.forEach(function (l, i) {
      if (i > 0 && !room && ROOM.test(l) && /\d/.test(l)) room = l;
      else if (i > 0 && !teacher && (TEACHER.test(l) || /(老师|老師|教师)$/.test(l))) teacher = l;
      else title.push(l);
    });
    return { t: title.join(' ').replace(/\s+/g, ' ').trim().slice(0, 40), room: room.slice(0, 20), teacher: teacher.slice(0, 30) };
  }

  // ---------- 主入口 ----------
  // words: [{t,x0,y0,x1,y1,c}]；返回 { mode, lessons:[{day,s,e,t,room,teacher,conf,low}], unplaced:[], notes:[], stats:{} }
  function parse(words, opts) {
    opts = opts || {};
    var res = { mode: 'none', lessons: [], unplaced: [], notes: [], stats: { words: 0, avgConf: 0 } };
    words = (words || []).filter(function (w) { return w && String(w.t || '').trim() && w.c >= 0; });
    res.stats.words = words.length;
    if (words.length < 6) { res.notes.push('fewWords'); return res; }
    res.stats.avgConf = Math.round(words.reduce(function (a, w) { return a + w.c; }, 0) / words.length);
    var mh = median(words.map(function (w) { return w.y1 - w.y0; })) || 12;
    var toks = tokenize(words, mh), lowConf = opts.lowConf || 60;

    // ---- 网格：找星期表头 ----
    var heads = []; toks.forEach(function (k) { var d = matchDay(k.t); if (d >= 0) heads.push({ k: k, d: d }); });
    var best = null; heads.forEach(function (h) {
      var grp = heads.filter(function (o) { return Math.abs(o.k.cy - h.k.cy) <= mh * 0.9; }), days = {}; grp.forEach(function (o) { days[o.d] = o; });
      var n = Object.keys(days).length; if (!best || n > best.n) best = { n: n, days: days, y: h.k.cy };
    });
    if (best && best.n >= 3) return gridParse(toks, best, mh, lowConf, res);
    return listParse(toks, mh, lowConf, res);
  }

  function gridParse(toks, hd, mh, lowConf, res) {
    res.mode = 'grid';
    var cols = Object.keys(hd.days).map(function (d) { var o = hd.days[d]; return { d: +d, cx: o.k.cx, x0: o.k.x0 }; }).sort(function (a, b) { return a.cx - b.cx; });
    var gap = median(cols.slice(1).map(function (c, i) { return c.cx - cols[i].cx; })) || 100;
    cols.forEach(function (c, i) { c.l = i === 0 ? c.cx - gap / 2 : (cols[i - 1].cx + c.cx) / 2; c.r = i === cols.length - 1 ? c.cx + gap / 2 : (c.cx + cols[i + 1].cx) / 2; });
    var headBottom = hd.y + mh, left = cols[0].l, used = {};
    // 时间标签：表头下方、第一列左边
    var labs = toks.filter(function (k) { return k.cy > headBottom && k.cx < left + gap * 0.05; });
    // 同一行里的标签记号先拼起来（“07:45”“-”“08:15” 常被拆成三个记号），再整体解析成区间
    var ll = []; labs.slice().sort(function (a, b) { return a.cy - b.cy || a.x0 - b.x0; }).forEach(function (k) { var l = ll[ll.length - 1]; if (l && Math.abs(k.cy - l.cy) <= mh * 0.6) { l.toks.push(k); l.cy = (l.cy + k.cy) / 2; } else ll.push({ cy: k.cy, toks: [k] }); });
    var times = []; ll.forEach(function (l) { l.toks.sort(function (a, b) { return a.x0 - b.x0; }); var text = joinText(l.toks.map(function (k) { return k.t; })), p = parseTimes(text); if (p) times.push({ k: { t: text, cx: (l.toks[0].x0 + l.toks[l.toks.length - 1].x1) / 2, cy: l.cy }, p: p }); });
    times.sort(function (a, b) { return a.k.cy - b.k.cy; });
    // 上下两行叠在一个格子里的“开始 / 结束”：看相邻标签的间距——短、长交替（同一格里的两行近，格与格之间远）就两两配对
    var singles = times.every(function (t) { return t.p.e === null; }), rows = [];
    if (singles && times.length >= 4) {
      var gp = []; for (var gi = 0; gi + 1 < times.length; gi++) gp.push(times[gi + 1].k.cy - times[gi].k.cy);
      var ev = median(gp.filter(function (_, i) { return i % 2 === 0; })), od = median(gp.filter(function (_, i) { return i % 2 === 1; })), startAt = -1;
      if (ev < od * 0.7) startAt = 0; else if (od < ev * 0.7) startAt = 1;
      if (startAt >= 0) {
        for (var ti = 0; ti < times.length; ti++) {
          if (ti >= startAt && (ti - startAt) % 2 === 0 && ti + 1 < times.length) { var A = times[ti], B = times[ti + 1]; rows.push({ p: { s: A.p.s, e: B.p.s, ap: A.p.ap || B.p.ap }, cy: (A.k.cy + B.k.cy) / 2, cx: A.k.cx, pair: true }); ti++; }
          else rows.push({ p: times[ti].p, cy: times[ti].k.cy, cx: times[ti].k.cx });
        }
      }
    }
    if (!rows.length) times.forEach(function (t) { rows.push({ p: t.p, cy: t.k.cy, cx: t.k.cx }); });
    if (rows.length < 2) { res.notes.push('noTimes'); return gridNoTimes(toks, cols, hd, mh, lowConf, res); }
    // 12 小时制：时间应从上到下递增，且在上学时间（5:30–19:00）内。对每一行在“原值 / +12 小时”里选一个，
    // 用动态规划让翻转次数最少、不出现倒退——单个行被 OCR 读错时不会连累后面所有行。有 AM/PM 的行不动。
    (function () {
      var n = rows.length, INF = 1e9, cost = [], from = [], i, k;
      function cand(r) { var a = [{ v: r.p.s, e: r.p.e, f: 0 }]; if (!r.p.ap && r.p.s + 720 < 1440) a.push({ v: r.p.s + 720, e: r.p.e === null ? null : r.p.e + 720, f: 1 }); return a; }
      var C = rows.map(cand);
      for (i = 0; i < n; i++) { cost[i] = []; from[i] = [];
        C[i].forEach(function (c, ci) { var own = c.f + ((c.v < 330 || c.v > 1140) ? 5 : 0), best = i === 0 ? 0 : INF, bf = -1;
          if (i > 0) C[i - 1].forEach(function (pc, pi) { if (pc.v <= c.v && cost[i - 1][pi] < best) { best = cost[i - 1][pi]; bf = pi; } });
          cost[i][ci] = best >= INF ? INF : best + own; from[i][ci] = bf; }); }
      var last = cost[n - 1], bi = last.indexOf(Math.min.apply(null, last));
      if (last[bi] >= INF) { var prev = -1; rows.forEach(function (r) { var s = r.p.s, e = r.p.e; if (!r.p.ap) { while (s < prev && s + 720 <= 1440) { s += 720; if (e !== null) e += 720; } } r.s = s; r.e = e; prev = Math.max(prev, s); }); }
      else for (i = n - 1; i >= 0; i--) { rows[i].s = C[i][bi].v; rows[i].e = C[i][bi].e; bi = from[i][bi]; }
      rows.forEach(function (r) { if (r.e !== null && r.e <= r.s && !r.p.ap) while (r.e <= r.s && r.e + 720 <= 1440) r.e += 720; });
    })();
    var durs = rows.filter(function (r) { return r.e !== null && r.e > r.s; }).map(function (r) { return r.e - r.s; }), defDur = median(durs) || median(rows.slice(1).map(function (r, i) { return r.s - rows[i].s; }).filter(function (x) { return x > 0; })) || 40;
    rows.forEach(function (r, i) { if (r.e === null || r.e <= r.s) r.e = (i + 1 < rows.length && rows[i + 1].s > r.s) ? rows[i + 1].s : r.s + defDur; });
    rows.forEach(function (r, i) { r.top = i === 0 ? headBottom : (rows[i - 1].cy + r.cy) / 2; r.bot = i === rows.length - 1 ? r.cy + (r.cy - (rows[i - 1] ? rows[i - 1].cy : r.cy - 40)) / 2 + mh : (r.cy + rows[i + 1].cy) / 2; });
    // 把记号分配到单元格
    var cells = {}, rest = [];
    toks.forEach(function (k) {
      if (k.cy <= headBottom - mh * 0.2 || labs.indexOf(k) >= 0 || matchDay(k.t) >= 0 && Math.abs(k.cy - hd.y) <= mh) return;
      var col = cols.filter(function (c) { return k.cx >= c.l && k.cx < c.r; })[0], row = rows.filter(function (r) { return k.cy >= r.top && k.cy < r.bot; })[0];
      if (!col || !row) { if (k.cx >= left - gap && k.cy > headBottom) rest.push(k.t); return; }
      var key = col.d + '|' + rows.indexOf(row); (cells[key] = cells[key] || { col: col, row: row, toks: [] }).toks.push(k);
    });
    var out = [];
    Object.keys(cells).forEach(function (key) {
      var c = cells[key]; c.toks.sort(function (a, b) { return a.cy - b.cy || a.x0 - b.x0; });
      var lines = [], cw = 0, cs = 0; c.toks.forEach(function (k) { var l = lines[lines.length - 1]; if (l && Math.abs(k.cy - l.cy) <= mh * 0.6) { l.parts.push(k.t); } else lines.push({ cy: k.cy, parts: [k.t] }); cw += k.t.length; cs += k.c * k.t.length; });
      var texts = lines.map(function (l) { return joinText(l.parts); }), sp = splitCell(texts);
      if (sp.t.replace(/[^A-Za-z0-9\u3400-\u9fff]/g, '').length < 2) { if (texts.join('').trim()) rest.push(texts.join(' ')); return; }
      if (BREAKS.test(sp.t.trim())) return;
      var conf = cw ? Math.round(cs / cw) : 0, ri = rows.indexOf(c.row), s0 = c.row.s, e0 = c.row.e, ri2 = ri;
      // 合并格（连堂）：文字垂直居中在两行的交界处，且相邻那一格是空的 → 这一节跨两行
      var cyAvg = c.toks.reduce(function (a, k) { return a + k.cy; }, 0) / c.toks.length, rh = c.row.bot - c.row.top, off = cyAvg - (c.row.top + c.row.bot) / 2;
      if (Math.abs(off) > rh * 0.3) { var nb = off > 0 ? ri + 1 : ri - 1; if (rows[nb] && !cells[c.col.d + '|' + nb]) { s0 = Math.min(c.row.s, rows[nb].s); e0 = Math.max(c.row.e, rows[nb].e); ri = Math.min(ri, nb); ri2 = Math.max(rows.indexOf(c.row), nb); if (res.notes.indexOf('spanned') < 0) res.notes.push('spanned'); } }
      out.push({ day: c.col.d, s: s0, e: e0, t: sp.t, room: sp.room, teacher: sp.teacher, conf: conf, low: conf < lowConf, _ri: ri, _ri2: ri2 });
    });
    // 同一天、相邻时段、同名 → 合并成一节
    out.sort(function (a, b) { return a.day - b.day || a._ri - b._ri; });
    var merged = []; out.forEach(function (l) {
      var p = merged[merged.length - 1];
      if (p && p.day === l.day && p._ri2 + 1 === l._ri && p.t.toLowerCase() === l.t.toLowerCase()) { p.e = l.e; p._ri2 = l._ri2; p.conf = Math.min(p.conf, l.conf); p.low = p.low || l.low; if (res.notes.indexOf('merged') < 0) res.notes.push('merged'); }
      else merged.push(l);
    });
    merged.forEach(function (l) { delete l._ri; delete l._ri2; });
    res.lessons = merged; res.unplaced = rest.filter(function (x) { return x.length > 1; }).slice(0, 20);
    res.stats.cols = cols.length; res.stats.rows = rows.length; res.rows = rows.map(function (r) { return { s: r.s, e: r.e, y: Math.round(r.cy) }; });
    if (!merged.length) res.notes.push('noLessons');
    return res;
  }

  // 找到了星期表头但没找到时间标签（例如用 1、2、3… 节次）：只给“候选”，时间用默认值，一律不默认勾选
  function gridNoTimes(toks, cols, hd, mh, lowConf, res) {
    var headBottom = hd.y + mh, items = toks.filter(function (k) { return k.cy > headBottom && matchDay(k.t) < 0; });
    var ys = items.map(function (k) { return k.cy; }).sort(function (a, b) { return a - b; }), bands = [];
    ys.forEach(function (y) { var b = bands[bands.length - 1]; if (b && y - b.y1 < mh * 2.2) b.y1 = y; else bands.push({ y0: y, y1: y }); });
    var out = [], rest = [];
    bands.forEach(function (b, bi) {
      cols.forEach(function (c) {
        var cell = items.filter(function (k) { return k.cy >= b.y0 - 1 && k.cy <= b.y1 + 1 && k.cx >= c.l && k.cx < c.r; }).sort(function (a, b2) { return a.cy - b2.cy || a.x0 - b2.x0; });
        if (!cell.length) return;
        var sp = splitCell(cell.map(function (k) { return k.t; })); if (sp.t.length < 2 || BREAKS.test(sp.t)) return;
        var cf = Math.round(cell.reduce(function (a, k) { return a + k.c; }, 0) / cell.length);
        out.push({ day: c.d, s: 8 * 60 + bi * 40, e: 8 * 60 + bi * 40 + 40, t: sp.t, room: sp.room, teacher: sp.teacher, conf: cf, low: true, guessedTime: true });
      });
    });
    res.lessons = out; res.stats.cols = cols.length; res.stats.rows = bands.length; if (!out.length) res.notes.push('noLessons'); return res;
  }

  // ---------- 列表式课表兜底：“Mon 08:00-09:00 Math”/ 一行一节 ----------
  function listParse(toks, mh, lowConf, res) {
    res.mode = 'list';
    var lines = [], sorted = toks.slice().sort(function (a, b) { return a.cy - b.cy || a.x0 - b.x0; });
    sorted.forEach(function (k) { var l = lines[lines.length - 1]; if (l && Math.abs(k.cy - l.cy) <= mh * 0.6) l.toks.push(k); else lines.push({ cy: k.cy, toks: [k] }); });
    var day = -1, out = [], rest = [];
    lines.forEach(function (l) {
      l.toks.sort(function (a, b) { return a.x0 - b.x0; });
      var text = joinText(l.toks.map(function (k) { return k.t; })), cw = 0, cs = 0; l.toks.forEach(function (k) { cw += k.t.length; cs += k.c * k.t.length; });
      var d = -1, rem = text;
      var words = text.split(/\s+/), first = matchDay(words[0].replace(/[:：,]$/, ''));
      if (first >= 0) { d = first; rem = words.slice(1).join(' '); } else if (matchDay(text.replace(/[:：]$/, '')) >= 0) { day = matchDay(text); return; }
      if (d >= 0) day = d;
      var tm = parseTimes(rem); if (!tm) { if (text.trim().length > 2) rest.push(text); return; }
      if (day < 0) { rest.push(text); return; }
      var title = rem.replace(RANGE, ' ').replace(SINGLE, ' ').replace(/^[\s:：\-–—|,]+|[\s:：\-–—|,]+$/g, '').replace(/\s+/g, ' ');
      var e = tm.e !== null && tm.e > tm.s ? tm.e : tm.s + 40;
      if (title.replace(/[^A-Za-z0-9\u3400-\u9fff]/g, '').length < 2 || BREAKS.test(title)) return;
      var sp = splitCell([title]), conf = cw ? Math.round(cs / cw) : 0;
      out.push({ day: day, s: tm.s, e: e, t: sp.t, room: '', teacher: '', conf: conf, low: conf < lowConf });
    });
    res.lessons = out; res.unplaced = rest.slice(0, 20); res.notes.push(out.length ? 'list' : 'noGrid'); return res;
  }

  var api = { parse: parse, tsvToWords: tsvToWords, blocksToWords: blocksToWords, matchDay: matchDay, parseTimes: parseTimes, version: VERSION };
  root.OCR = api;
  if (typeof document === 'undefined') return;

  // ================= 浏览器部分 =================
  var libP = null;
  function loadLib() {
    if (root.Tesseract) return Promise.resolve(root.Tesseract);
    if (libP) return libP;
    libP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = SRC; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () { root.Tesseract ? res(root.Tesseract) : rej(new Error('ocr-lib')); };
      s.onerror = function () { libP = null; rej(new Error('ocr-lib')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  // 擦掉表格线：Tesseract 会把黑色格线当成文字、还会把相邻格子连成一行。只擦“很长的深色横线 / 竖线”（长度 ≥ 画面的 5%，文字笔画远达不到），
  // 字母被线穿过的地方会少一小截，但整体识别要好得多。歪斜的线（斜拍）擦不掉，这是已知限制。
  function removeLines(a, w, h) {
    var DARK = 120, minH = Math.max(50, Math.round(w * 0.05)), minV = Math.max(50, Math.round(h * 0.05)), kill = new Uint8Array(w * h), x, y, run, start, gaps;
    for (y = 0; y < h; y++) { run = 0; start = 0; gaps = 0;
      for (x = 0; x <= w; x++) { var dark = x < w && a[(y * w + x) * 4] < DARK;
        if (dark) { if (!run) start = x; run = x - start + 1; gaps = 0; }
        else if (run && x < w && ++gaps <= 2) { run++; }
        else { if (run >= minH) for (var k = start; k < start + run && k < w; k++) kill[y * w + k] = 1; run = 0; gaps = 0; } } }
    for (x = 0; x < w; x++) { run = 0; start = 0; gaps = 0;
      for (y = 0; y <= h; y++) { var dk = y < h && a[(y * w + x) * 4] < DARK;
        if (dk) { if (!run) start = y; run = y - start + 1; gaps = 0; }
        else if (run && y < h && ++gaps <= 2) { run++; }
        else { if (run >= minV) for (var q = start; q < start + run && q < h; q++) kill[q * w + x] = 1; run = 0; gaps = 0; } } }
    var i, n = w * h;      // 线的边缘（抗锯齿的灰边）也一起擦：只扩 1 像素，且只擦偏深的像素
    for (i = 0; i < n; i++) if (kill[i]) { a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { i = y * w + x; if (!kill[i] && a[i * 4] < 200 && (kill[i - 1] || kill[i + 1] || kill[i - w] || kill[i + w])) { var nb = (kill[i - 1] ? 1 : 0) + (kill[i + 1] ? 1 : 0) + (kill[i - w] ? 1 : 0) + (kill[i + w] ? 1 : 0); if (nb >= 1 && a[i * 4] > 60) a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = 255; } }
  }
  // 预处理：最长边压到 2200px，转灰度并拉伸对比度（彩色格子、手机拍摄偏灰都会好一些）
  function prep(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 2200 / Math.max(im.width, im.height)), c = document.createElement('canvas'), w = Math.round(im.width * k), h = Math.round(im.height * k);
        c.width = w; c.height = h; var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u);
        try {
          var d = g.getImageData(0, 0, w, h), a = d.data, hist = new Uint32Array(256), i, n = w * h;
          for (i = 0; i < a.length; i += 4) { var y = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) | 0; a[i] = a[i + 1] = a[i + 2] = y; hist[y]++; }
          var lo = 0, hi = 255, acc = 0; while (lo < 255 && (acc += hist[lo]) < n * 0.01) lo++; acc = 0; while (hi > 0 && (acc += hist[hi]) < n * 0.01) hi--;
          if (hi - lo > 40) for (i = 0; i < a.length; i += 4) { var v = Math.max(0, Math.min(255, ((a[i] - lo) * 255) / (hi - lo))); a[i] = a[i + 1] = a[i + 2] = v; }
          removeLines(a, w, h);
          g.putImageData(d, 0, 0);
        } catch (e) {}
        c.toBlob(function (b) { b ? res({ blob: b, w: w, h: h }) : rej(new Error('img')); }, 'image/png');
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('img')); }; im.src = u;
    });
  }
  // lang: 'latin'（英文 / 马来文）或 'zh'（中文 + 英文）。onProgress(stage, pct)；stage = lib | data | run
  async function recognize(file, o) {
    o = o || {}; var T = await loadLib(), langs = o.lang === 'zh' ? ['chi_sim', 'eng'] : ['eng'], on = o.onProgress || function () {};
    on('lib', 0);
    var worker = await T.createWorker(langs, 1, { logger: function (m) { if (!m) return; if (/loading (tesseract core|language)/i.test(m.status || '')) on('data', Math.round((m.progress || 0) * 100)); else if (/recognizing/i.test(m.status || '')) on('run', Math.round((m.progress || 0) * 100)); } });
    try {
      await worker.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' });      // 11 = 稀疏文字：对表格比默认的自动分块更稳
      var p = await prep(file); on('run', 0);
      var r = await worker.recognize(p.blob, {}, { tsv: true, blocks: true }), d = r && r.data || {};
      var words = d.tsv ? tsvToWords(d.tsv) : blocksToWords(d.blocks);
      var out = parse(words, {}); out.size = { w: p.w, h: p.h }; return out;
    } finally { try { await worker.terminate(); } catch (e) {} }
  }
  api.recognize = recognize; api.src = SRC; api.prep = prep;
})(typeof window !== 'undefined' ? window : globalThis);

;
/* === js/ai.js === */
// ✨ AI 助手（一个入口、三个标签）：
//   一句话 / 语音 → 活动、作业；拍课表照片 → 固定课程；整周重排（把特别安排放进去，冲突的旧安排自动挪开）。
// AI 只“解析”，先在这里预览、勾选，确认后才写入数据（整周重排例外：它本来就是改整周，改完会在 说明 里告诉你）。后端：api/ai.js、api/plan.js
(function(){
  var m=document.getElementById('mask6'),q=document.getElementById('aiq'),pq=document.getElementById('aipl'),msg=document.getElementById('aimsg'),
      list=document.getElementById('ail'),go=document.getElementById('aigo'),ok=document.getElementById('aiok'),
      mic=document.getElementById('aimic'),img=document.getElementById('aiimg'),rw=document.getElementById('airw'),rep=document.getElementById('airep'),
      tabs=document.getElementById('aitabs');
  var S={tab:'quick',kind:'',items:[],busy:false};
  function say(t){msg.textContent=t||''}

  function setTab(t){
    leaveReview();S.tab=t;S.items=[];S.kind='';list.innerHTML='';say('');ok.hidden=true;rw.hidden=true;stopMic();
    [].forEach.call(tabs.children,function(b){b.classList.toggle('on',b.getAttribute('data-t')===t)});
    [].forEach.call(m.querySelectorAll('.aip'),function(p){p.hidden=p.getAttribute('data-p')!==t});
    go.hidden=t==='photo';go.textContent=t==='plan'?'重排整周':'解析';if(t==='photo'&&typeof paintEng==='function')paintEng()}
  [].forEach.call(tabs.children,function(b){b.onclick=function(){setTab(b.getAttribute('data-t'))}});

  function openAI(tab){
    if(tab===true)tab='photo';else if(!tab)tab='quick';
    q.value='';pq.value='';setTab(tab);
    m.classList.add('show');
    if(tab==='photo')setTimeout(function(){img.click()},50);else setTimeout(function(){(tab==='plan'?pq:q).focus()},50)}
  var dlgEl=m.querySelector('.dlg');
  function leaveReview(){dlgEl.classList.remove('rv')}
  function close(){m.classList.remove('show');stopMic();leaveReview();if(thumbUrl){URL.revokeObjectURL(thumbUrl);thumbUrl=null}}
  m.onclick=close;document.getElementById('aix').onclick=close;
  document.getElementById('fxph').onclick=function(){openAI('photo')};

  async function post(body){
    try{return await apiPost('/api/ai',body,45000)}
    catch(e){e.message=apiErr(e);throw e}}
  function busy(b,t){S.busy=b;go.disabled=b;mic.disabled=b;say(b?t:'')}
  function fail(e){busy(false);say('出错了：'+apiErr(e)+'（手动添加照常可用）'+(S.tab==='photo'&&window.OCR&&S.engine==='cloud'?' 拍照可以改用上面的「本机 OCR」（免费，图片不上传）。':''))}

  // ---- 一句话 / 整周重排 ----
  go.onclick=async function(){
    if(S.busy)return;
    if(S.tab==='plan'){
      var lines=pq.value.split(/\n+/).map(function(x){return x.trim()}).filter(Boolean);if(!lines.length){pq.focus();return}
      list.innerHTML='';busy(true,'正在重排…');
      function ps(t){var r=el('div','msg pl',t);list.appendChild(r);while(list.children.length>10)list.removeChild(list.firstChild);list.scrollTop=list.scrollHeight}
      await replan(lines.join('，'),ps,function(){busy(false);say('排完了，去课表看看吧 🐱')});
      return}
    var t=q.value.trim();if(!t){q.focus();return}
    stopMic();busy(true,'正在理解你的话…');
    try{var j=await post({mode:'quick',text:t,today:isoOf(todayDn),wd:todayIdx});
      busy(false);S.kind='quick';S.items=(j.items||[]).map(normItem);renderQuick(j.notes||[])}
    catch(e){fail(e)}};
  function normItem(it){if(it&&it.type==='event'&&it.s==null&&it.h!=null){it.s=it.h*60;it.e=it.s+(it.len||1)*60}return it}

  function conflict(it){            // 只检查已经存在的手动安排（同一周、同一天、时间重叠）
    var dn=dnFromIso(it.date);if(dn===null)return false;
    var w=Math.floor((dn+3-SET.ws)/7),wd=dnDate(dn).wd;
    return (WK[w]||[]).some(function(x){return x.day===wd&&ovl(x,it)})}
  function row(txt,warn,checked){
    var r=el('label','tp ai-it'),cb=el('input');cb.type='checkbox';cb.checked=checked!==false;
    var n=el('div','n');n.appendChild(document.createTextNode(txt));
    if(warn)n.appendChild(el('small','w',warn));
    r.appendChild(cb);r.appendChild(n);list.appendChild(r);return cb}
  function renderQuick(notes){
    list.innerHTML='';rw.hidden=true;
    if(!S.items.length){say(notes.join(' ')||'没听懂要加什么，换个说法试试～');ok.hidden=true;return}
    S.items.forEach(function(it){
      if(it.type==='homework'){it.cb=row('📝 作业：'+it.t+(it.sb?'（'+it.sb+'）':'')+(it.due?' · 截止 '+it.due:' · 没有截止日期'))}
      else{
        var dn=dnFromIso(it.date),wdx=dn===null?'?':DAYS[dnDate(dn).wd],bad=dn===null||!(it.s>=0)||!(it.e>it.s)||it.e>1440;
        it.cb=row('📅 '+it.date+' 周'+wdx+' '+(bad?'?':tmin(it.s)+'–'+tmin(it.e))+' · '+it.t+(it.every?' · 每'+(it.every>1?it.every+' ':'')+'周重复':''),
          bad?'日期或时间不对':conflict(it)?'⚠️ 和已有安排时间重叠':'',!bad);
        if(bad)it.cb.disabled=true}});
    say(notes.join(' ')||'勾选要加入的，再点「加入」。');ok.hidden=false}

  // ---- 拍照识别的两种方式：云端 AI（默认）/ 本机 OCR（开源 Tesseract.js，图片不上传；结果只是候选，必须逐项核对）----
  var eng=document.getElementById('aieng'),ocrl=document.getElementById('aiocrl'),engnote=document.getElementById('aiengnote'),thumbUrl=null;
  function lsget(k,d){try{return localStorage.getItem(k)||d}catch(e){return d}}
  function lsset(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  S.engine=lsget('ai-photo-engine','cloud');S.ocrLang=lsget('ai-ocr-lang',window.LANG==='zh'?'zh':'latin');
  function paintEng(){
    [].forEach.call(eng.children,function(b){var on=b.getAttribute('data-e')===S.engine;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
    [].forEach.call(ocrl.querySelectorAll('[data-l]'),function(b){var on=b.getAttribute('data-l')===S.ocrLang;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
    ocrl.hidden=S.engine!=='ocr';
    engnote.textContent=S.engine==='ocr'?'本机 OCR 免费，图片只在这台设备上处理，不会上传；第一次要下载识别引擎。对“星期在上、时间在左”的网格课表最有效。识别难免出错，所以每一项都要你核对，也可以直接修改。':''}
  [].forEach.call(eng.children,function(b){b.onclick=function(){S.engine=b.getAttribute('data-e');lsset('ai-photo-engine',S.engine);paintEng()}});
  [].forEach.call(ocrl.querySelectorAll('[data-l]'),function(b){b.onclick=function(){S.ocrLang=b.getAttribute('data-l');lsset('ai-ocr-lang',S.ocrLang);paintEng()}});
  if(!window.OCR){eng.hidden=true;S.engine='cloud'}
  async function ocrConsent(){
    var k='ocr-ok-'+S.ocrLang;if(lsget(k,'')==='1')return true;
    if(!(await askConfirm('本机 OCR 第一次使用要下载识别引擎和语言包（约 10–15 MB，只下载一次，之后可离线用）。图片始终只在这台设备上处理，不会上传。现在开始吗？',{title:'下载本机 OCR',okText:'开始下载'})))return false;
    lsset(k,'1');return true}
  async function runOcr(f){
    if(S.busy)return;if(!(await ocrConsent())){say('已取消。');return}
    busy(true,'正在准备本机 OCR…');
    try{
      var res=await OCR.recognize(f,{lang:S.ocrLang,onProgress:function(st,p){say(st==='lib'?'正在加载识别引擎…':st==='data'?'正在下载识别数据 '+p+'%（只下载一次）…':'正在识别 '+p+'%…')}});
      busy(false);S.kind='photo';S.ocr=res;
      S.items=res.lessons.map(function(l){return {day:l.day,s:l.s,e:l.e,t:l.t,room:l.room||'',teacher:l.teacher||'',low:!!l.low,guess:!!l.guessedTime,conf:l.conf}});
      if(thumbUrl)URL.revokeObjectURL(thumbUrl);thumbUrl=URL.createObjectURL(f);renderOcr(res)}
    catch(e){busy(false);say(String(e&&e.message)==='ocr-lib'?'识别引擎没能加载（第一次需要联网下载）。请检查网络，或改用云端 AI。':'本机 OCR 出错了：'+String((e&&e.message)||e).slice(0,80)+'。可以改用云端 AI，或手动添加。')}}
  function toHM(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
  function fromHM(v){var m=/^(\d{1,2}):(\d{2})$/.exec(v||'');return m?+m[1]*60+(+m[2]):null}
  function ocrNote(res){
    var n=[];
    if(res.notes.indexOf('noTimes')>=0)n.push('没找到时间栏，时间是我猜的，请务必改成正确的。');
    if(res.notes.indexOf('list')>=0)n.push('这张图按“一行一节”来识别。');
    if(res.notes.indexOf('merged')>=0||res.notes.indexOf('spanned')>=0)n.push('相邻同名或跨行的课已合并成一节。');
    if(res.notes.indexOf('fewWords')>=0)n.push('图里认出的文字太少。');
    return n.join(' ')+(n.length?' ':'')}
  function ocrRow(it){
    var r=el('div','tp ai-it ocr-it'+(it.low||it.guess?' low':'')),lab=el('label','ocr-ck'),cb=el('input');cb.type='checkbox';cb.checked=!(it.low||it.guess);lab.setAttribute('aria-label','加入这一节');lab.appendChild(cb);it.cb=cb;
    var f=el('div','n ocr-f'),r1=el('div','ocr-r1'),r2=el('div','ocr-r2');
    var ds=el('select');ds.setAttribute('aria-label','星期');DAYS.forEach(function(d,i){var o=el('option',null,'周'+d);o.value=i;if(i===it.day)o.selected=true;ds.appendChild(o)});ds.onchange=function(){it.day=+ds.value};
    var ti=el('input');ti.type='time';ti.step=300;ti.value=toHM(it.s);ti.setAttribute('aria-label','开始时间');ti.onchange=function(){var v=fromHM(ti.value);if(v!==null)it.s=v};
    var te=el('input');te.type='time';te.step=300;te.value=toHM(it.e);te.setAttribute('aria-label','结束时间');te.onchange=function(){var v=fromHM(te.value);if(v!==null)it.e=v};
    var tt=el('input');tt.type='text';tt.maxLength=40;tt.value=it.t;tt.setAttribute('aria-label','课程名称');tt.oninput=function(){it.t=tt.value.trim()};
    var tr=el('input');tr.type='text';tr.maxLength=20;tr.value=it.room;tr.placeholder='教室';tr.setAttribute('aria-label','教室');tr.oninput=function(){it.room=tr.value.trim()};
    r1.appendChild(ds);r1.appendChild(ti);r1.appendChild(el('span',null,'–'));r1.appendChild(te);r2.appendChild(tt);r2.appendChild(tr);f.appendChild(r1);f.appendChild(r2);
    if(it.guess)f.appendChild(el('small','w','时间是猜的，请改成正确的'));else if(it.low)f.appendChild(el('small','w','识别把握较低（'+it.conf+'%），请核对'));
    r.appendChild(lab);r.appendChild(f);return r}
  function renderOcr(res){
    list.innerHTML='';
    var im=el('img','ocr-thumb');im.src=thumbUrl;im.alt='你选的课表图片';im.onclick=function(){im.classList.toggle('big')};list.appendChild(im);
    if(!S.items.length){say(ocrNote(res)+'没识别到课程。拍得再正、再清楚一点，或改用云端 AI。');ok.hidden=true;rw.hidden=true;return}
    S.items.sort(function(a,b){return a.day-b.day||a.s-b.s});
    dlgEl.classList.add('rv');      // 核对模式：收起页签和说明，让列表占满、按钮始终可见
    var back=el('button','chip as','← 重新选择图片');back.type='button';back.onclick=function(){leaveReview();list.innerHTML='';S.items=[];ok.hidden=true;rw.hidden=true;say('')};list.insertBefore(back,list.firstChild);
    S.items.forEach(function(it){list.appendChild(ocrRow(it))});
    if(res.unplaced&&res.unplaced.length){var d=el('details','ocr-un');d.appendChild(el('summary',null,'没有放进课表的文字（'+res.unplaced.length+'）'));d.appendChild(el('div','msg',res.unplaced.join(' · ')));list.appendChild(d)}
    rep.checked=false;rw.hidden=!FX.length;
    say('识别到 '+S.items.length+' 节课（平均把握 '+res.stats.avgConf+'%）。'+ocrNote(res)+'请对照上面的图片逐项核对，可以直接修改；把握较低的已经取消勾选。');ok.hidden=false}

  // ---- 拍照 ----
  img.onchange=async function(){
    var f=img.files&&img.files[0];img.value='';if(!f||S.busy)return;
    if(S.engine==='ocr'&&window.OCR){runOcr(f);return}
    busy(true,'正在压缩图片…');
    try{
      var b64=await shrink(f);busy(true,'正在识别课表（可能要 10–20 秒）…');
      var j=await post({mode:'photo',image:b64,mime:'image/jpeg'});
      busy(false);S.kind='photo';S.items=j.lessons||[];renderPhoto(j.notes||[])}
    catch(e){fail(e)}};
  function shrink(f){             // 最长边压到 1600px、JPEG，保证在 Vercel 请求体限制内
    return new Promise(function(res,rej){
      var u=URL.createObjectURL(f),im=new Image();
      im.onload=function(){
        var k=Math.min(1,1600/Math.max(im.width,im.height)),c=document.createElement('canvas');
        c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
        c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
        var d=c.toDataURL('image/jpeg',.82);res(d.slice(d.indexOf(',')+1))};
      im.addEventListener('error',function(){URL.revokeObjectURL(u);rej(new Error('这张图片打不开'))});im.src=u})}
  function renderPhoto(notes){
    list.innerHTML='';
    if(!S.items.length){say(notes.join(' ')||'没识别到课程，换一张更清晰的试试～');ok.hidden=true;rw.hidden=true;return}
    S.items.sort(function(a,b){return a.day-b.day||a.s-b.s});
    S.items.forEach(function(it){
      it.cb=row('周'+DAYS[it.day]+' '+tmin(it.s)+'–'+tmin(it.e)+' · '+it.t+(it.room?' · '+it.room:'')+(it.teacher?' · '+it.teacher:''))});
    rep.checked=false;rw.hidden=!FX.length;
    say('识别到 '+S.items.length+' 节课。'+(notes.join(' ')||'请核对后再加入～'));ok.hidden=false}

  // ---- 写入 ----
  ok.onclick=async function(){
    var pick=S.items.filter(function(it){return it.cb&&it.cb.checked&&!it.cb.disabled});
    if(!pick.length){say('还没有勾选任何一项');return}
    if(S.kind==='photo'){
      var bad=pick.filter(function(it){return !it.t||!(it.e>it.s)||it.s<0||it.e>1440});      // 核对时可能改坏：名称不能空，结束要晚于开始
      [].forEach.call(list.querySelectorAll('.ai-it.bad'),function(n){n.classList.remove('bad')});
      if(bad.length){bad.forEach(function(it){var n=it.cb&&it.cb.closest&&it.cb.closest('.ai-it');if(n)n.classList.add('bad')});say(bad.length+' 节课的名称或时间不对（结束要晚于开始）。请先改好，或取消勾选。');return}
      if(rep.checked&&FX.length&&!(await askConfirm('会先清空现有的 '+FX.length+' 节固定课程，确定？',{okText:'清空并替换',danger:true})))return;
      var psnap=Undo.snap();
      if(rep.checked)FX=[];
      pick.forEach(function(it){FX.push({id:uid(),day:it.day,s:it.s,e:it.e,t:it.t,room:it.room,teacher:it.teacher,type:'课',wk:null,c:subjCol(it.t)})});
      fxSave();rFx();draw();Undo.toast('已加入 '+pick.length+' 节课',psnap)}
    else{
      var snap=Undo.snap(),touched={};
      pick.forEach(function(it){
        if(it.type==='homework'){HW.push({id:uid(),done:0,ts:Date.now(),t:it.t,sb:it.sb,due:it.due,note:'',link:''});return}
        var dn=dnFromIso(it.date),wd=dnDate(dn).wd,w=Math.floor((dn+3-SET.ws)/7);
        if(it.every>0)RP.push({id:uid(),day:wd,s:it.s,e:it.e,t:it.t,c:it.c,a0:dn,ev:it.every,un:it.until?dnFromIso(it.until):null,sk:[],xh:true});
        else{(WK[w]=WK[w]||[]).push({day:wd,s:it.s,e:it.e,t:it.t,c:it.c});touched[w]=1}});
      Object.keys(touched).forEach(function(w){saveWeek(+w)});
      rpSave();save();hwSave();if(typeof rHw==='function')rHw();draw();if(typeof bnr==='function')bnr();Undo.toast('已加入 '+pick.length+' 项',snap)}
    close()};

  // ---- 语音：手机 App 用开源插件 @capacitor-community/speech-recognition（弹出系统语音识别窗口）；
  //      网页用浏览器自带 Web Speech API；两个都没有就隐藏按钮 ----
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition,rec=null,SRL=['zh-CN','en-US','ms-MY'];
  // 语音识别语言可以和界面语言不同：界面用英文、嘴上说中文的人很多。点 🎤 旁边的小按钮切换，记在这台设备上
  function srLang(){var v='';try{v=localStorage.getItem('ai-sr-lang')||''}catch(e){}return SRL.indexOf(v)>=0?v:({en:'en-US',ms:'ms-MY',zh:'zh-CN'}[window.LANG]||'en-US')}
  function nativeSR(){var C=window.Capacitor;if(!(C&&C.isNativePlatform&&C.isNativePlatform()))return null;
    return (C.Plugins&&C.Plugins.SpeechRecognition)||(C.registerPlugin?C.registerPlugin('SpeechRecognition'):null)}
  var NSR=nativeSR(),nbusy=false;
  if(!SR&&!NSR)mic.hidden=true;
  function stopMic(){if(nbusy&&NSR){try{NSR.stop()}catch(e){}}if(rec){try{rec.stop()}catch(e){}}}
  async function nativeListen(){
    if(nbusy){stopMic();return}
    try{
      var av=await NSR.available();if(av&&av.available===false){say('这台手机没有可用的语音识别（需要 Google 语音服务）');return}
      var p=await NSR.checkPermissions();if(!p||p.speechRecognition!=='granted')p=await NSR.requestPermissions();
      if(!p||p.speechRecognition!=='granted'){say('没有麦克风权限，请在手机设置里允许');return}
      nbusy=true;mic.textContent='⏹ 停止';mic.classList.add('rec');say('在听…');
      var base=q.value?q.value.replace(/\s*$/,'')+' ':'';
      var r=await NSR.start({language:srLang(),maxResults:1,partialResults:false,popup:true}),t=r&&r.matches&&r.matches[0]||'';
      if(t)q.value=(base+t).slice(0,300);
    }catch(e){say('语音识别失败：'+(e&&e.message||e))}
    nbusy=false;mic.textContent='🎤 语音';mic.classList.remove('rec');
    if(q.value.trim()&&!S.busy)say('说完了？点「解析」。')}
  mic.onclick=function(){
    if(NSR){nativeListen();return}
    if(rec){stopMic();return}
    rec=new SR();rec.lang=srLang();rec.interimResults=true;rec.continuous=false;
    var base=q.value?q.value.replace(/\s*$/,'')+' ':'';
    rec.onresult=function(e){var t='';for(var i=0;i<e.results.length;i++)t+=e.results[i][0].transcript;q.value=(base+t).slice(0,300)};
    rec.onend=function(){rec=null;mic.textContent='🎤 语音';mic.classList.remove('rec');if(q.value.trim()&&!S.busy)say('说完了？点「解析」。')};
    rec.addEventListener('error',function(e){say(e.error==='not-allowed'?'没有麦克风权限，请在浏览器里允许':'语音识别失败：'+e.error)});
    try{rec.start();mic.textContent='⏹ 停止';mic.classList.add('rec');say('在听…')}catch(e){rec=null}};
  window.openAI=openAI;
})();

// 🎤 语言小按钮：中文 → English → Melayu 循环
(function(){
  var b=document.getElementById('aimlang');if(!b)return;
  var N={'zh-CN':'🎤 中文','en-US':'🎤 English','ms-MY':'🎤 Melayu'},L=['zh-CN','en-US','ms-MY'];
  function cur(){var v='';try{v=localStorage.getItem('ai-sr-lang')||''}catch(e){}return L.indexOf(v)>=0?v:({en:'en-US',ms:'ms-MY',zh:'zh-CN'}[window.LANG]||'en-US')}
  function paint(){b.textContent=N[cur()];b.setAttribute('aria-label','Speech language')}
  b.onclick=function(){var n=L[(L.indexOf(cur())+1)%3];try{localStorage.setItem('ai-sr-lang',n)}catch(e){}paint()};
  paint()})();

;
/* === js/icsimport.js === */
// 导入 .ics 日历文件（学校日历、Google / Apple 日历导出）。
// 解析：开源库 ical.js（Mozilla，MPL-2.0），能处理时区、复杂重复规则、例外日；没加载到时用下面内置的简易解析（只懂每天 / 每周重复）。
// 流程：选文件 → 展开未来 N 周的事件 → 预览（重复 / 冲突提示）→ 勾选 → 写入（可撤销）。
// 定时事件 → 普通活动（按分钟导入，超出显示范围的会被截到范围内）；全天事件 → 默认不勾，勾上就当作“假期”。
(function(){
  var $=function(i){return document.getElementById(i)},m=$('mask10'),list=$('icl'),msg=$('icm'),rng=$('icr'),ok=$('icok'),file=$('icfile');
  var RAW=null,CAND=[],MAXROWS=150;

  // ---------- 解析：ical.js ----------
  function convLib(t){
    if(t.isDate)return {dn:Math.floor(Date.UTC(t.year,t.month-1,t.day)/MS),min:0,allDay:true};
    var j=t.toJSDate();return {dn:dayNum(j),min:j.getHours()*60+j.getMinutes()}}
  function parseLib(text){
    var comp=new ICAL.Component(ICAL.parse(text));
    comp.getAllSubcomponents('vtimezone').forEach(function(z){try{ICAL.TimezoneService.register(z)}catch(e){}});
    var all=comp.getAllSubcomponents('vevent').map(function(v){return new ICAL.Event(v)}),by={};
    all.forEach(function(e){if(!e.isRecurrenceException())by[e.uid]=e});
    all.forEach(function(e){if(e.isRecurrenceException()&&by[e.uid]){try{by[e.uid].relateException(e)}catch(x){}}});
    return Object.keys(by).map(function(k){return by[k]})}
  function expandLib(ev,from,to,out){
    function add(item,s,e){
      var a=convLib(s);if(a.dn<from||a.dn>to)return;
      var b=e?convLib(e):a,o={dn:a.dn,t:item.summary||ev.summary||'',loc:item.location||''};
      if(a.allDay){o.allDay=true;o.dnEnd=Math.max(a.dn,b.dn-1)}
      else{o.s=a.min;o.e=b.dn>a.dn?1440:Math.max(a.min+30,b.min)}
      out.push(o)}
    if(ev.isRecurring()){
      var ex={};                                   // 排除日：再手动过滤一遍，不只依赖库的内部处理
      try{ev.component.getAllProperties('exdate').forEach(function(p){p.getValues().forEach(function(t){ex[convLib(t).dn]=1})})}catch(e){}
      var it=ev.iterator(),n=0,nx;
      while((nx=it.next())&&n++<4000){
        var d=ev.getOccurrenceDetails(nx),dn=convLib(d.startDate).dn;
        if(dn>to)break;
        if(!ex[dn])add(d.item||ev,d.startDate,d.endDate)}}
    else add(ev,ev.startDate,ev.endDate)}

  // ---------- 解析：内置简易版（没有 ical.js 时）----------
  var BD={MO:0,TU:1,WE:2,TH:3,FR:4,SA:5,SU:6};
  function pt(val,params){
    var x=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(val).trim());if(!x)return null;
    if(!x[4]||/VALUE=DATE(?!-)/i.test(params||''))return {dn:Math.floor(Date.UTC(+x[1],+x[2]-1,+x[3])/MS),min:0,allDay:true};
    var dt=x[7]?new Date(Date.UTC(+x[1],+x[2]-1,+x[3],+x[4],+x[5],+(x[6]||0))):new Date(+x[1],+x[2]-1,+x[3],+x[4],+x[5],+(x[6]||0));
    return {dn:dayNum(dt),min:dt.getHours()*60+dt.getMinutes()}}
  function unesc(s){return String(s||'').replace(/\\[nN]/g,' ').replace(/\\([,;\\])/g,'$1').trim()}
  function parseSimple(text){
    var lines=text.replace(/\r\n|\r/g,'\n').replace(/\n[ \t]/g,'').split('\n'),evs=[],cur=null,skipped=0;
    lines.forEach(function(l){
      if(l==='BEGIN:VEVENT'){cur={ex:[]};return}
      if(l==='END:VEVENT'){if(cur){if(cur.rid)skipped++;else if(cur.s)evs.push(cur)}cur=null;return}
      if(!cur)return;var i=l.indexOf(':');if(i<0)return;
      var head=l.slice(0,i),v=l.slice(i+1),n=head.split(';')[0].toUpperCase(),pr=head.slice(n.length);
      if(n==='SUMMARY')cur.t=unesc(v);else if(n==='LOCATION')cur.loc=unesc(v);
      else if(n==='DTSTART')cur.s=pt(v,pr);else if(n==='DTEND')cur.e=pt(v,pr);
      else if(n==='RECURRENCE-ID')cur.rid=1;
      else if(n==='RRULE'){cur.rr={};v.split(';').forEach(function(p){var k=p.split('=');cur.rr[k[0].toUpperCase()]=k[1]})}
      else if(n==='EXDATE')v.split(',').forEach(function(x){var q=pt(x,pr);if(q)cur.ex.push(q.dn)})});
    evs.skipped=skipped;return evs}
  function expandSimple(ev,from,to,out,st){
    var s=ev.s,e=ev.e||s,span=Math.max(1,e.dn-s.dn),dur=s.allDay?0:Math.max(30,(e.dn-s.dn)*1440+e.min-s.min);
    function add(dn){
      if(dn<from||dn>to||ev.ex.indexOf(dn)>=0)return;
      var o={dn:dn,t:ev.t||'',loc:ev.loc||''};
      if(s.allDay){o.allDay=true;o.dnEnd=dn+span-1}else{o.s=s.min;o.e=Math.min(1440,s.min+dur)}
      out.push(o)}
    var rr=ev.rr;if(!rr){add(s.dn);return}
    var f=rr.FREQ,iv=+rr.INTERVAL||1,cnt=+rr.COUNT||0,until=rr.UNTIL?(pt(rr.UNTIL)||{dn:Infinity}).dn:Infinity;
    if(f!=='DAILY'&&f!=='WEEKLY'){st.unsupported++;add(s.dn);return}
    var by=String(rr.BYDAY||'').split(',').map(function(c){return BD[c.slice(-2)]}).filter(function(x){return x!==undefined});
    if(f==='WEEKLY'&&!by.length)by=[dnDate(s.dn).wd];
    var n=0,guard=0;
    for(var dn=s.dn;dn<=to&&dn<=until&&guard++<6000;dn++){
      var hit=f==='DAILY'?((dn-s.dn)%iv===0):(by.indexOf(dnDate(dn).wd)>=0&&Math.floor((mondayDn(dn)-mondayDn(s.dn))/7)%iv===0);
      if(!hit)continue;n++;if(cnt&&n>cnt)break;add(dn)}}

  // ---------- 候选 → 预览 ----------
  function clean(t){return String(t||'').replace(/\s+/g,' ').trim().slice(0,20)||'（无标题）'}
  function build(){
    var weeks=+rng.value||8,from=todayDn,to=todayDn+weeks*7-1,occ=[],st={unsupported:0};
    try{
      if(RAW.lib)RAW.evs.forEach(function(ev){try{expandLib(ev,from,to,occ)}catch(e){}});
      else RAW.evs.forEach(function(ev){expandSimple(ev,from,to,occ,st)})}
    catch(e){msg.textContent='这个文件读不了：'+String(e&&e.message||e).slice(0,80);list.innerHTML='';ok.hidden=true;return}
    var C={},seen={},out=[],skipOut=0,skipHid=0;
    occ.sort(function(a,b){return a.dn-b.dn||(a.s||0)-(b.s||0)});
    occ.forEach(function(o){
      var key=o.dn+'|'+(o.s||'d')+'|'+o.t;if(seen[key])return;seen[key]=1;       // 同一个事件在文件里出现两次
      var t=clean(o.t);
      if(o.allDay){
        var dup=HOL.some(function(h){return h.a===o.dn&&h.b===o.dnEnd});
        out.push({hol:true,dn:o.dn,dnEnd:o.dnEnd,t:t,dup:dup});return}
      var wd=dnDate(o.dn).wd,w=Sched.weekOf(o.dn);
      if(hiddenDay(wd)){skipHid++;return}
      var st=Math.max(o.s,D0*60),en=Math.min(o.e,D1*60);
      if(en<=st){skipOut++;return}
      var arr=(w===curW?data:WK[w])||[],dup=arr.some(function(x){return x.day===wd&&x.s===st&&x.t===t});
      var clash=Sched.dayItems(o.dn,C).filter(function(x){return st<x.e&&x.s<en})[0];
      out.push({dn:o.dn,wd:wd,w:w,s:st,e:en,t:t,dup:dup,clash:clash?clash.t:'',cut:st!==o.s||en!==o.e,os:o.s,oe:o.e})});
    var total=out.length;CAND=out.slice(0,MAXROWS);
    render(total,skipOut,skipHid,st.unsupported)}
  function row(txt,warn,on,dis){
    var r=el('label','tp ai-it'),cb=el('input');cb.type='checkbox';cb.checked=!!on;cb.disabled=!!dis;
    var n=el('div','n');n.appendChild(document.createTextNode(txt));if(warn)n.appendChild(el('small','w',warn));
    r.appendChild(cb);r.appendChild(n);list.appendChild(r);return cb}
  function dstr(dn){return isoOf(dn)+' 周'+DAYS[dnDate(dn).wd]}
  function render(total,skipOut,skipHid,unsup){
    list.innerHTML='';
    CAND.forEach(function(c){
      if(c.hol)c.cb=row('🎌 '+dstr(c.dn)+(c.dnEnd>c.dn?' – '+isoOf(c.dnEnd):'')+' · '+c.t,c.dup?'已经有同样的假期':'全天事项：勾选 = 加为假期',false,c.dup);
      else c.cb=row('📅 '+dstr(c.dn)+' '+tmin(c.s)+'–'+tmin(c.e)+' · '+c.t,
        c.dup?'已经有同样的安排，跳过':c.clash?'⚠️ 和「'+c.clash+'」时间重叠':c.cut?'原时间 '+tmin(c.os)+'–'+tmin(c.oe)+'，超出显示范围，已截短':'',!c.dup,c.dup)});
    var notes=[];
    if(total>CAND.length)notes.push('只显示前 '+MAXROWS+' 项，其余 '+(total-CAND.length)+' 项没列出（把范围改小可以看到）');
    if(skipOut)notes.push(skipOut+' 个事件的时间无效，已跳过');
    if(skipHid)notes.push(skipHid+' 个落在隐藏的周末，已跳过');
    if(unsup)notes.push(unsup+' 个事件用了内置解析不支持的重复规则，只导入了第一次');
    if(RAW.skipped)notes.push(RAW.skipped+' 个单次修改的重复事件没导入');
    msg.textContent=(CAND.length?'读到 '+RAW.evs.length+' 个事件，未来 '+(+rng.value)+' 周内展开成下面 '+CAND.length+' 项。勾选要导入的，再点「导入」。':'未来 '+(+rng.value)+' 周内没有可导入的事件。')+(notes.length?'\n'+notes.join('；')+'。':'')+(RAW.lib?'':'\n（没加载到 ical.js，用的是内置简易解析：只懂每天 / 每周重复，时区按本机处理。）');
ok.hidden=!CAND.length}

  // ---------- 写入 ----------
  ok.onclick=function(){
    var pick=CAND.filter(function(c){return c.cb&&c.cb.checked&&!c.cb.disabled});
    if(!pick.length){msg.textContent='还没有勾选任何一项';return}
    var snap=Undo.snap(),n=0,hn=0;
    pick.forEach(function(c){
      if(c.hol){HOL.push({id:uid(),n:c.t.slice(0,12),a:c.dn,b:c.dnEnd});hn++;return}
      (WK[c.w]=WK[c.w]||[]).push({day:c.wd,s:c.s,e:c.e,t:c.t,c:subjCol(c.t)});n++});
    WK[curW]=data;Object.keys(WK).forEach(function(w){saveWeek(+w)});if(hn){holSave();if(window.holRender)holRender()}draw();
    m.classList.remove('show');
    Undo.toast('已导入 '+(n?n+' 项活动':'')+(n&&hn?'、':'')+(hn?hn+' 个假期':''),snap)};

  // ---------- 选文件 ----------
  function open(){file.click()}
  file.onchange=function(){
    var f=file.files&&file.files[0];file.value='';if(!f)return;
    if(f.size>3e6){showToast('文件超过 3MB，太大了');return}
    var rd=new FileReader();
    rd.onload=function(){
      var text=String(rd.result||'');
      if(text.indexOf('BEGIN:VCALENDAR')<0){showToast('这不是 .ics 日历文件');return}
      try{
        if(window.ICAL)RAW={lib:true,evs:parseLib(text)};
        else{var e=parseSimple(text);RAW={lib:false,evs:e,skipped:e.skipped}}}
      catch(err){showToast('这个文件读不了：'+String(err&&err.message||err).slice(0,80));return}
      if(!RAW.evs.length){showToast('文件里没有事件');return}
      m.classList.add('show');build()};
    rd.onerror=function(){showToast('读取文件失败')};rd.readAsText(f)};
  rng.onchange=function(){if(RAW)build()};
  m.onclick=function(){m.classList.remove('show')};$('icx').onclick=function(){m.classList.remove('show')};
  $('icbtn').onclick=open;window.openIcs=open;
})();

;
/* === js/share.js === */
// 分享与导出：① 导出 .ics（Google / Apple 日历可导入）② 分享课表（lz-string 压成链接 + qrcode-generator 二维码）③ 打开分享链接时导入
(function(){
  var DOW=['MO','TU','WE','TH','FR','SA','SU'],shmsg=document.getElementById('shmsg'),qr=document.getElementById('shqr');

  // ---------- .ics ----------
  function esc(s){return String(s==null?'':s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n')}
  function fold(l){var o=[];while(l.length>72){o.push(l.slice(0,72));l=' '+l.slice(72)}o.push(l);return o.join('\r\n')}
  function dts(dn,min){if(min>1440){dn+=1;min-=1440}var x=dnDate(dn);return x.y+pad2(x.m)+pad2(x.d)+'T'+pad2(Math.floor(min/60))+pad2(min%60)+'00'}
  function ev(o){        // o: {id,dn,s,e,t,loc,desc,rr,ex[]}
    var L=['BEGIN:VEVENT','UID:'+o.id+'@mochi','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d+/g,''),
      'DTSTART:'+dts(o.dn,o.s),'DTEND:'+dts(o.dn,o.e),'SUMMARY:'+esc(o.t)];
    if(o.loc)L.push('LOCATION:'+esc(o.loc));if(o.desc)L.push('DESCRIPTION:'+esc(o.desc));
    if(o.rr)L.push('RRULE:'+o.rr);(o.ex||[]).forEach(function(dn){L.push('EXDATE:'+dts(dn,o.s))});
    L.push('END:VEVENT');return L.map(fold).join('\r\n')}
  // 假期里的出现日期（EXDATE）：把假期区间逐天过一遍，凡是落在“规则会出现的日子”上的就排除
  function holDays(match){
    var out=[];if(typeof HOL==='undefined')return out;
    HOL.forEach(function(h){var hi=Math.min(h.b,h.a+800);for(var dn=h.a;dn<=hi;dn++)if(match(dn))out.push(dn)});
    return out}
  function buildIcs(){
    var out=[],n=0,cyc=TT.cyc||1,anc=TT.anc!=null?TT.anc:mondayDn(todayDn);
    FX.forEach(function(l){                       // 固定课程：每周 / 每 N 周重复；尊重学期起止日期和假期
      var ks=(cyc>1&&l.wk&&l.wk.length)?l.wk:[0],step=(cyc>1&&l.wk&&l.wk.length)?cyc:1;
      ks.forEach(function(k){
        var first=anc+(k?(k-1)*7:0)+l.day;
        if(l.d0!=null&&first<l.d0)first+=Math.ceil((l.d0-first)/(7*step))*7*step;
        var rr='FREQ=WEEKLY;INTERVAL='+step+(l.d1!=null?';UNTIL='+dts(l.d1,23*60+59):'');
        if(l.d1!=null&&first>l.d1)return;
        var ex=SET.fxh?holDays(function(dn){return dn>=first&&(dn-first)%(7*step)===0&&(l.d1==null||dn<=l.d1)}):[];
        out.push(ev({id:l.id+'-'+k,dn:first,s:l.s,e:l.e,t:l.t,loc:[(l.bld||'')+(l.room||'')].filter(Boolean).join(''),
          desc:[l.teacher,l.type!=='课'?l.type:''].filter(Boolean).join(' · '),rr:rr,ex:ex}));n++})});
    RP.forEach(function(r){                       // 重复活动
      var rr=r.mo?'FREQ=MONTHLY;BYDAY='+(r.mo===-1?'-1':r.mo)+DOW[r.day]:'FREQ=WEEKLY;INTERVAL='+(r.ev||1);
      if(r.un!=null)rr+=';UNTIL='+dts(r.un,23*60+59);
      var ex=(r.sk||[]).slice();
      if(r.xh)holDays(function(dn){
        if(dn<r.a0||(r.un!=null&&dn>r.un)||dnDate(dn).wd!==r.day)return false;
        if(r.mo)return r.mo===-1?dnDate(dn+7).m!==dnDate(dn).m:nthOf(dn)===r.mo;
        return (dn-r.a0)%(7*(r.ev||1))===0}).forEach(function(dn){ex.push(dn)});
      out.push(ev({id:r.id,dn:r.a0,s:r.s,e:r.e,t:r.t,rr:rr,ex:ex}));n++});
    WK[curW]=data;
    Object.keys(WK).forEach(function(w){          // 手动安排（每一周）
      (WK[w]||[]).forEach(function(x,i){out.push(ev({id:'m'+w+'-'+i+'-'+x.day+'-'+x.s,dn:dnOf(+w,x.day),s:x.s,e:x.e,t:x.t}));n++})});
    return {n:n,text:['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mochi//Timetable//ZH','CALSCALE:GREGORIAN','X-WR-CALNAME:'+esc(TT.name)].concat(out).concat(['END:VCALENDAR']).join('\r\n')+'\r\n'}}
  document.getElementById('ics').onclick=function(){
    var r=buildIcs();if(!r.n){shmsg.textContent='还没有可导出的内容～';return}
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.text],{type:'text/calendar;charset=utf-8'}));
    a.download='mochi-'+TT.name+'.ics';document.body.appendChild(a);a.click();a.remove();
    shmsg.textContent='已导出 '+r.n+' 项（重复课程写成了重复规则；已按学期起止日期截断，设置了“假期里不出现”的课程 / 活动已把假期日期排除）。'};

  // ---------- 分享 ----------
  function baseUrl(){var b=(window.MOCHI_CFG&&MOCHI_CFG.apiBase)||'';return (b||(location.origin+location.pathname)).split('#')[0]}
  document.getElementById('shl').onclick=function(){
    qr.innerHTML='';
    if(!window.LZString){shmsg.textContent='lz-string 没加载到，暂时不能生成分享链接。';return}
    if(!FX.length){shmsg.textContent='这个课表还没有固定课程可分享～（先到「固定课表」里加课）';return}
    var p={v:1,n:TT.name,cyc:TT.cyc||1,per:TT.per.map(function(x){return [x.s,x.e]}),
      fx:FX.map(function(x){return [x.day,x.s,x.e,x.t,x.room,x.teacher,x.type,x.wk||0,x.c]})};
    var url=baseUrl()+'#share='+LZString.compressToEncodedURIComponent(JSON.stringify(p));
    var inp=el('input');inp.readOnly=true;inp.value=url;inp.onfocus=function(){inp.select()};
    var row=el('div','row'),cp=el('button',null,'复制链接');
    cp.onclick=function(){(navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(function(){shmsg.textContent='已复制 ✓'},function(){inp.select();shmsg.textContent='请长按链接框手动复制'})};
    row.appendChild(cp);
    if(navigator.share){var sb=el('button',null,'系统分享');sb.onclick=function(){navigator.share({title:'Mochi 课表：'+TT.name,url:url}).catch(function(){})};row.appendChild(sb)}
    qr.appendChild(inp);qr.appendChild(row);
    if(typeof qrcode==='function'){
      try{var q=qrcode(0,'L');q.addData(url);q.make();var box=el('div');box.innerHTML=q.createSvgTag({cellSize:4,margin:0,scalable:true});qr.appendChild(box)}
      catch(e){shmsg.textContent='课表比较大，二维码装不下，请用链接分享。'}}
    if(!/二维码装不下/.test(shmsg.textContent))shmsg.textContent='朋友打开链接 / 扫码就能把「'+TT.name+'」导入成新课表（'+FX.length+' 节课）。'+(url.length>1800?' 链接较长，建议用「系统分享」。':'')};

  // ---------- 打开分享链接 → 导入 ----------
  function ii(v,lo,hi){v=Math.round(+v);return isFinite(v)&&v>=lo&&v<=hi?v:null}
  function tryImport(){
    var h=location.hash;if(h.indexOf('#share=')!==0)return;
    var clear=function(){history.replaceState(null,'',location.pathname+location.search)};
    try{
      if(!window.LZString)throw new Error('lz-string 没加载到');
      var p=JSON.parse(LZString.decompressFromEncodedURIComponent(h.slice(7))||'null');
      if(!p||p.v!==1||!Array.isArray(p.fx))throw new Error('链接内容不对');
      var cyc=ii(p.cyc,1,4)||1,types=[].map.call(document.getElementById('lsty').options,function(o){return o.value}),
          per=(Array.isArray(p.per)?p.per:[]).slice(0,16).map(function(x){var s=ii(x&&x[0],0,1439),e=ii(x&&x[1],1,1440);return s!==null&&e>s?{s:s,e:e}:null}).filter(Boolean);
      var fx=p.fx.slice(0,120).map(function(x){
        if(!Array.isArray(x))return null;var day=ii(x[0],0,6),s=ii(x[1],0,1439),e=ii(x[2],1,1440),t=String(x[3]||'').slice(0,20);
        if(day===null||s===null||e===null||e<=s||!t)return null;
        var wk=Array.isArray(x[7])?x[7].map(function(k){return ii(k,1,cyc)}).filter(Boolean):null;
        return {id:uid(),day:day,s:s,e:e,t:t,room:String(x[4]||'').slice(0,20),teacher:String(x[5]||'').slice(0,20),
          type:types.indexOf(x[6])>=0?x[6]:'课',wk:wk&&wk.length?wk:null,c:COLS.indexOf(x[8])>=0?x[8]:subjCol(t)}}).filter(Boolean);
      if(!fx.length)throw new Error('里面没有课程');
      var name=String(p.n||'分享的课表').slice(0,12);
      askConfirm('收到分享的课表「'+name+'」（'+fx.length+' 节课）。\n导入为一个新课表？（不会改动你现有的课表）',{title:'导入分享课表',okText:'导入'}).then(function(ok){
        if(!ok){clear();return}
        var t={id:'t'+uid(),name:name,arch:false,cyc:cyc,anc:mondayDn(todayDn),per:per.length?per:TT.per.map(function(x){return {s:x.s,e:x.e}})};
        TTS.list.push(t);TTS.active=t.id;ttSave();put2(tkOf('mochi-fx',t.id),fx);clear();location.reload()});
    }catch(e){clear();if(typeof showToast==='function')showToast('这个分享链接打不开：'+(e&&e.message||e))}}
  // ---------- 导出本周课表为高清 PNG ----------
  function roundRect(ctx,x,y,w,h,r){
    r=Math.min(r,w/2,h/2);
    ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
  function clipText(ctx,text,maxW){
    if(ctx.measureText(text).width<=maxW)return text;
    var s=text;while(s.length>1&&ctx.measureText(s+'…').width>maxW)s=s.slice(0,-1);
    return s+'…'}
  function exportWeekPng(){
    try{
      refreshBlocks();
      var cs=getComputedStyle(document.documentElement);
      var bg=cs.getPropertyValue('--card').trim()||'#ffffff';
      var ink=cs.getPropertyValue('--ink').trim()||'#4a3a35';
      var soft=cs.getPropertyValue('--soft').trim()||'#756058';
      var line=cs.getPropertyValue('--line').trim()||'#ffe0cf';
      var pri=cs.getPropertyValue('--pri').trim()||'#ff8f4d';
      var colMap={
        pink:cs.getPropertyValue('--pink').trim()||'#ffd6e0',
        mint:cs.getPropertyValue('--mint').trim()||'#d4f3e4',
        sky:cs.getPropertyValue('--sky').trim()||'#d6e8ff',
        lemon:cs.getPropertyValue('--lemon').trim()||'#fff2b8',
        peach:cs.getPropertyValue('--peach').trim()||'#ffd2b3'};
      var vd=visDays(),nCols=vd.length;
      var items=weekItems();
      var adItems=(typeof weekAllDay==='function')?weekAllDay():[];
      var h0=SET.h0!=null?SET.h0:8,h1=SET.h1!=null?SET.h1:22;
      items.forEach(function(o){
        if(o.s<h0*60)h0=Math.max(0,Math.floor(o.s/60));
        if(Math.min(o.e,1440)>h1*60)h1=Math.min(24,Math.ceil(Math.min(o.e,1440)/60))});
      if(h1<=h0)h1=Math.min(24,h0+1);

      var W=1200,PAD=28,HDR_H=78,DAY_H=52,GUT_W=68,HR_PX=64,AD_H=adItems.length?46:0;
      var gridW=W-PAD*2-GUT_W,colW=gridW/nCols,gridH=(h1-h0)*HR_PX;
      var H=PAD+HDR_H+DAY_H+AD_H+gridH+PAD+16;
      var dpr=2,cv=document.createElement('canvas');
      cv.width=W*dpr;cv.height=H*dpr;
      var ctx=cv.getContext('2d');ctx.scale(dpr,dpr);

      // 背景
      ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
      // 标题
      var a=dnDate(wsDn(curW)),b=dnDate(wsDn(curW)+6);
      var rangeTxt=a.y+'/'+a.m+'/'+a.d+' – '+b.m+'/'+b.d;
      ctx.fillStyle=ink;ctx.font='700 28px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textBaseline='top';
      ctx.fillText(TT.name||'Mochi 时间表',PAD,PAD);
      ctx.fillStyle=soft;ctx.font='600 16px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(rangeTxt,PAD,PAD+38);
      // 强调线
      ctx.fillStyle=pri;ctx.fillRect(PAD,PAD+HDR_H-14,W-PAD*2,3);

      var topY=PAD+HDR_H;
      // 星期列头
      ctx.textAlign='center';ctx.textBaseline='middle';
      vd.forEach(function(wd,ci){
        var cx=PAD+GUT_W+ci*colW,wdt=wkDay(curW,wd),isT=curW===thisW&&wd===todayIdx;
        if(isT){ctx.fillStyle=pri;roundRect(ctx,cx+4,topY+4,colW-8,DAY_H-8,12);ctx.fill();ctx.fillStyle='#ffffff'}
        else ctx.fillStyle=ink;
        ctx.font='700 16px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('周'+DAYS[wd],cx+colW/2,topY+18);
        ctx.font='600 13px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
        if(!isT)ctx.fillStyle=soft;
        ctx.fillText(wdt.m+'/'+wdt.d,cx+colW/2,topY+36)});
      topY+=DAY_H;

      // 全天事件条
      if(adItems.length){
        ctx.strokeStyle=line;ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(PAD,topY);ctx.lineTo(W-PAD,topY);ctx.stroke();
        ctx.fillStyle=soft;ctx.textAlign='right';ctx.textBaseline='middle';
        ctx.font='600 13px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('全天',PAD+GUT_W-10,topY+AD_H/2);
        ctx.textAlign='left';
        vd.forEach(function(wd,ci){
          var cx=PAD+GUT_W+ci*colW;
          var list=adItems.filter(function(o){return o.day===wd});
          if(!list.length)return;
          var pW=(colW-10)/list.length;
          list.forEach(function(o,pi){
            var px=cx+5+pi*pW;
            ctx.fillStyle=colMap[o.c]||colMap.pink;
            roundRect(ctx,px,topY+8,Math.max(12,pW-4),AD_H-16,8);ctx.fill();
            ctx.fillStyle=ink;ctx.font='700 12px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(clipText(ctx,o.t,pW-14),px+6,topY+AD_H/2)})});
        topY+=AD_H}

      // 网格线与时间刻度
      ctx.strokeStyle=line;ctx.lineWidth=1;
      for(var h=h0;h<=h1;h++){
        var gy=topY+(h-h0)*HR_PX;
        ctx.beginPath();ctx.moveTo(PAD+GUT_W,gy);ctx.lineTo(W-PAD,gy);ctx.stroke();
        ctx.fillStyle=soft;ctx.textAlign='right';ctx.textBaseline='middle';
        ctx.font='600 12px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(hm(h),PAD+GUT_W-10,gy)}
      for(var ci2=0;ci2<=nCols;ci2++){
        var gx=PAD+GUT_W+ci2*colW;
        ctx.beginPath();ctx.moveTo(gx,topY);ctx.lineTo(gx,topY+gridH);ctx.stroke()}

      // 定时事件块（支持并排显示）
      ctx.textAlign='left';ctx.textBaseline='top';
      vd.forEach(function(wd,ci){
        var cx=PAD+GUT_W+ci*colW;
        var L=items.filter(function(o){return o.day===wd&&Math.min(o.e,1440)>h0*60&&o.s<h1*60});
        L.forEach(function(o){o.s0=Math.max(o.s,h0*60);o.e0=Math.min(o.e,h1*60)});
        layLanes(L);
        L.forEach(function(o){
          var bw=(colW-8)/o.nl,bx=cx+4+o.ln*bw,by=topY+(o.s0-h0*60)/60*HR_PX+1,bh=Math.max(20,(o.e0-o.s0)/60*HR_PX-3);
          ctx.fillStyle=colMap[o.c]||colMap.sky;
          roundRect(ctx,bx,by,Math.max(12,bw-2),bh,10);ctx.fill();
          if(o.k==='f'){ctx.fillStyle=pri;roundRect(ctx,bx,by,4,bh,2);ctx.fill()}
          ctx.save();
          if(o.dn)ctx.globalAlpha=0.5;
          ctx.fillStyle=ink;
          var tx=bx+(o.k==='f'?10:8),maxW=Math.max(10,bw-16);
          ctx.font='700 13px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
          ctx.fillText(clipText(ctx,o.t,maxW),tx,by+5);
          if(bh>=38){
            ctx.font='500 11px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(clipText(ctx,tmin(o.s)+'–'+tmin(o.e),maxW),tx,by+22)}
          if(bh>=54&&o.sub){
            ctx.font='500 11px "Nunito","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(clipText(ctx,o.sub,maxW),tx,by+37)}
          ctx.restore()})});

      var fn='mochi-timetable-'+isoOf(wsDn(curW))+'.png';
      var url=cv.toDataURL('image/png');
      var link=document.createElement('a');link.href=url;link.download=fn;
      document.body.appendChild(link);link.click();link.remove();
      if(typeof showToast==='function')showToast('已导出图片：'+fn)
    }catch(e){
      if(typeof showToast==='function')showToast('导出图片失败：'+(e&&e.message||e))}
  }
  window.exportWeekPng=exportWeekPng;
  var _wpng=document.getElementById('wpng');
  if(_wpng)_wpng.onclick=function(){
    var wp=document.getElementById('wpop');if(wp)wp.hidden=true;
    var wm=document.getElementById('wmore');if(wm)wm.setAttribute('aria-expanded','false');
    exportWeekPng()};

  setTimeout(tryImport,400);window.addEventListener('hashchange',tryImport);
})();

;
/* === js/stats.js === */
// 统计：任务完成情况 + 可切换周的每天安排时长（Chart.js）
var CHS = {}, statW = thisW;

function statWeekLabel(w) {
  if (w === thisW) return tr('本周');
  if (w === thisW - 1) return tr('上周');
  if (w === thisW + 1) return tr('下周');
  var a = dnDate(wsDn(w)), b = dnDate(wsDn(w) + 6);
  return a.m + '/' + a.d + '–' + b.m + '/' + b.d;
}

function statHoursOf(w, wd) {
  var min = 0;
  var add = function (x) {
    if (!x || x.allDay || x.sp || x.day !== wd) return;
    var dur = (x.e - x.s);
    if (dur > 0) min += dur;
  };
  ((w === curW ? data : WK[w]) || []).forEach(add);
  (typeof rpBlocks === 'function' ? rpBlocks(w) : []).forEach(add);
  (typeof fxBlocks === 'function' ? fxBlocks(w) : []).forEach(add);
  return Math.round((min / 60) * 10) / 10;
}

function drawStats() {
  var sum = document.getElementById('stsum'),
      msg = document.getElementById('stmsg'),
      stwt = document.getElementById('stwt'),
      hwbox = document.getElementById('sthwbox'),
      t = isoOf(todayDn),
      done = 0, over = 0, todo = 0;

  if (stwt) stwt.textContent = statWeekLabel(statW);
  (typeof HW !== 'undefined' ? HW : []).forEach(function (h) {
    if (h.done) done++;
    else if (h.due && h.due < t) over++;
    else todo++;
  });

  var vd = visDays(),
      hrs = vd.map(function (wd) { return statHoursOf(statW, wd); }),
      tot = Math.round(hrs.reduce(function (a, b) { return a + b; }, 0) * 10) / 10,
      all = done + over + todo;

  if (hwbox) hwbox.hidden = !all;

  if (sum) {
    sum.textContent = all
      ? '任务共 ' + all + ' 项：完成 ' + done + '（' + Math.round(done / all * 100) + '%）' + (over ? '，逾期 ' + over : '') + '。' + statWeekLabel(statW) + '共安排 ' + tot + ' 小时。'
      : '还没有任务记录。' + statWeekLabel(statW) + '共安排 ' + tot + ' 小时。';
  }

  if (typeof Chart !== 'function') {
    if (msg) msg.textContent = 'Chart.js 没加载到，图表暂时显示不了。';
    return;
  }
  if (msg) msg.textContent = '统计范围为' + statWeekLabel(statW) + '（含固定课程和重复活动，不含全天事件）。';

  try { Chart.defaults.font.family = getComputedStyle(document.body).fontFamily; } catch (e) {}
  function cv(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  var ink = cv('--ink'), line = cv('--line');

  ['ch1', 'ch2'].forEach(function (k) {
    if (CHS[k]) { CHS[k].destroy(); CHS[k] = null; }
  });

  if (all > 0) {
    var c1 = document.getElementById('ch1');
    if (c1) {
      CHS.ch1 = new Chart(c1, {
        type: 'doughnut',
        data: {
          labels: ['已完成', '待办', '已逾期'].map(tr),
          datasets: [{ data: [done, todo, over], backgroundColor: [cv('--mint'), cv('--sky'), cv('--pri3')], borderWidth: 0 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { color: ink } } }
        }
      });
    }
  }

  var maxHr = hrs.length ? Math.max.apply(null, hrs) : 0;
  var c2 = document.getElementById('ch2');
  if (c2) {
    CHS.ch2 = new Chart(c2, {
      type: 'bar',
      data: {
        labels: vd.map(function (wd) { return tr('周' + DAYS[wd]); }),
        datasets: [{ data: hrs, backgroundColor: cv('--pri2'), borderRadius: 8 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) { return ctx.parsed.y + ' ' + tr('小时'); }
            }
          }
        },
        scales: {
          x: { ticks: { color: ink }, grid: { display: false } },
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(2, Math.ceil(maxHr)),
            ticks: { color: ink },
            grid: { color: line }
          }
        }
      }
    });
  }
}

(function () {
  var p = document.getElementById('stwp'), n = document.getElementById('stwn');
  if (p) p.onclick = function () { statW--; drawStats(); };
  if (n) n.onclick = function () { statW++; drawStats(); };
})();

;
/* === js/notifyset.js === */
// 通知：① 统一生成“提醒清单”（网页版 tick 和手机 App 的系统通知共用）② 设置页「通知与提醒」的界面。
var LEADS=[[0,'不提醒'],[5,'5 分钟前'],[10,'10 分钟前'],[15,'15 分钟前'],[30,'30 分钟前'],[60,'1 小时前']];
function leadMin(){return typeof SET==='undefined'||SET.lead==null?10:+SET.lead}
function alarmAt(dn,min){var x=dnDate(dn);return new Date(x.y,x.m-1,x.d,Math.floor(min/60),min%60).getTime()}
function _itemLoc(x){
  if(!x)return '';
  if(x.loc)return String(x.loc).trim();
  if(x.rp&&x.rp.loc)return String(x.rp.loc).trim();
  if(x.les){
    var l=x.les;
    return [(l.bld||'')+(l.room||''),l.teacher||''].filter(Boolean).join(' · ');
  }
  return '';
}
// 从今天起往后 days 天的全部提醒：[{ts,kind,title,body}]（只含当前课表；已完成的活动 / 作业及全天事件不提醒）
function buildAlarms(days){
  var L=[],seen={},lead=leadMin(),hwt=t2min((typeof SET!=='undefined'&&SET.hwt)||'08:00');
  var swOn=typeof SET==='undefined'||SET.swNotif!==false;
  if(isNaN(hwt))hwt=8*60;
  function push(ts,kind,title,body){
    if(!isFinite(ts))return;
    var k=ts+'\n'+title+'\n'+body;
    if(seen[k])return;
    seen[k]=1;
    L.push({ts:ts,kind:kind,title:title,body:body});
  }
  var nDays=Math.max(0,+days||0);
  for(var off=0;off<nDays;off++){
    var dn=todayDn+off,wd=dnDate(dn).wd,w=Math.floor((dn+3-SET.ws)/7);
    if(typeof RM!=='undefined'&&Array.isArray(RM)){
      RM.forEach(function(m){
        if(!m||m.d||!m.t||!m.tm)return;
        var match=m.date?dnFromIso(m.date)===dn:(+m.day===wd||+m.day===-1);
        if(!match)return;
        var t=t2min(m.tm);
        if(!isNaN(t))push(alarmAt(dn,t),'remind','⏰ 提醒',m.t);
      });
    }
    // 收集当天所有非全天、未完成的安排（手动 / 重复 / 固定课）
    var dayEvs=[];
    var manual=((typeof curW!=='undefined'&&w===curW?(typeof data!=='undefined'?data:[]):(typeof WK!=='undefined'?WK[w]:[]))||[]);
    manual.forEach(function(x){
      if(!x||x.allDay||x.day!==wd)return;
      if(x.dn!=null&&x.dn!==dn)return;
      if(typeof DN!=='undefined'&&DN&&typeof kk==='function'&&DN[kk(x,w)])return;
      dayEvs.push({s:+x.s,e:+x.e,t:String(x.t||''),loc:_itemLoc(x),isLesson:false});
    });
    if(typeof rpBlocks==='function'){
      rpBlocks(w).forEach(function(b){
        if(!b||b.dn!==dn||b.allDay||(b.rp&&b.rp.allDay))return;
        if(typeof DN!=='undefined'&&DN&&typeof kk==='function'&&DN[kk(b,w)])return;
        dayEvs.push({s:+b.s,e:+b.e,t:String(b.t||''),loc:_itemLoc(b),isLesson:false});
      });
    }
    if(typeof fxBlocks==='function'){
      fxBlocks(w).forEach(function(b){
        if(!b||b.dn!==dn||b.allDay||(b.les&&b.les.allDay))return;
        if(typeof DN!=='undefined'&&DN&&typeof kk==='function'&&DN[kk(b,w)])return;
        dayEvs.push({s:+b.s,e:+b.e,t:String(b.t||''),loc:_itemLoc(b),isLesson:true});
      });
    }
    dayEvs=dayEvs.filter(function(it){
      return it.t&&isFinite(it.s)&&isFinite(it.e)&&it.e>it.s;
    }).sort(function(a,b){
      return a.s-b.s||a.e-b.e;
    });
    // 课前 / 活动前提醒
    if(lead>0){
      dayEvs.forEach(function(it){
        var title=(it.isLesson?'🏫 马上上课：':'马上开始：')+it.t;
        var body=tmin(it.s)+' 开始（约 '+lead+' 分钟后）'+(it.loc?' · '+it.loc:'');
        push(alarmAt(dn,it.s-lead),'lead',title,body);
      });
    }
    // 活动开始 / 结束 / 切换提醒
    if(swOn&&dayEvs.length){
      var mergedStarts=new Set();
      for(var i=0;i<dayEvs.length;i++){
        var it=dayEvs[i],nextIdx=-1;
        for(var j=i+1;j<dayEvs.length;j++){
          if(dayEvs[j].s>=it.e){nextIdx=j;break}
        }
        var next=nextIdx>=0?dayEvs[nextIdx]:null;
        var gap=next?next.s-it.e:Infinity;
        if(next&&gap<=5){
          push(
            alarmAt(dn,it.e),
            'switch',
            '🔔 时间到了！切换下一个活动',
            '「'+it.t+'」已结束 → 现在开始「'+next.t+'」（'+tmin(next.s)+'–'+tmin(next.e)+(next.loc?' · '+next.loc:'')+'）'
          );
          mergedStarts.add(nextIdx);
        }else if(next&&gap<=20){
          push(
            alarmAt(dn,it.e),
            'end',
            '⏰ 时间到了：「'+it.t+'」已结束',
            '休息 '+gap+' 分钟，下一个是「'+next.t+'」（'+tmin(next.s)+'）'
          );
        }else{
          push(
            alarmAt(dn,it.e),
            'end',
            '⏰ 时间到了：「'+it.t+'」已结束',
            tmin(it.s)+'–'+tmin(it.e)+' 已到点'
          );
        }
        if(!mergedStarts.has(i)){
          push(
            alarmAt(dn,it.s),
            'start',
            '▶️ 活动开始：'+it.t,
            tmin(it.s)+'–'+tmin(it.e)+(it.loc?' · '+it.loc:'')
          );
        }
      }
    }
  }
  if(typeof SET!=='undefined'&&SET.hwn&&typeof HW!=='undefined'&&Array.isArray(HW)){     // 任务 / 作业截止
    HW.forEach(function(h){
      if(!h||h.done||!h.due)return;
      var dd=dnFromIso(h.due);if(dd===null)return;
      var name=(h.sb?h.sb+' · ':'')+h.t;
      if(dd>=todayDn&&dd<todayDn+nDays)push(alarmAt(dd,hwt),'hw','📝 任务今天截止',name);
      if(SET.hwe&&dd-1>=todayDn&&dd-1<todayDn+nDays)push(alarmAt(dd-1,20*60),'hw','📝 任务明天截止',name);
    });
  }
  return L.sort(function(a,b){return a.ts-b.ts});
}

// ---- 设置页界面 ----
(function(){
  var lead=document.getElementById('nlead'),
      nswn=document.getElementById('nswn'),
      nswt=document.getElementById('nswt'),
      hwn=document.getElementById('nhw'),
      hwt=document.getElementById('nhwt'),
      hwe=document.getElementById('nhwe'),
      snd=document.getElementById('nsnd');
  if(typeof SET==='undefined')return;
  if(lead){
    LEADS.forEach(function(p){var o=el('option',null,p[1]);o.value=p[0];lead.appendChild(o)});
    lead.value=leadMin();
  }
  if(nswn)nswn.checked=SET.swNotif!==false;
  if(nswt)nswt.value=SET.swTone||'chime';
  if(hwn)hwn.checked=!!SET.hwn;
  if(hwt)hwt.value=SET.hwt||'08:00';
  if(hwe)hwe.checked=!!SET.hwe;
  if(snd)snd.value=SET.snd||'sound';
  function sync(){
    if(hwn){if(hwt)hwt.disabled=!hwn.checked;if(hwe)hwe.disabled=!hwn.checked}
    if(nswn&&nswt)nswt.disabled=!nswn.checked;
  }
  function changed(){
    if(typeof saveSet==='function')saveSet();
    if(window.NATIVE_NOTIF&&typeof NATIVE_NOTIF.later==='function')NATIVE_NOTIF.later();
  }
  if(lead)lead.onchange=function(){SET.lead=+lead.value;changed()};
  if(nswn)nswn.onchange=function(){SET.swNotif=nswn.checked;sync();changed()};
  if(nswt)nswt.onchange=function(){SET.swTone=nswt.value||'chime';changed()};
  if(hwn)hwn.onchange=function(){SET.hwn=hwn.checked;sync();changed()};
  if(hwt)hwt.onchange=function(){if(hwt.value){SET.hwt=hwt.value;changed()}};
  if(hwe)hwe.onchange=function(){SET.hwe=hwe.checked;changed()};
  if(snd)snd.onchange=function(){SET.snd=snd.value;changed()};
  sync();
})();

;
/* === js/notify.js === */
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
  tEl.textContent=title||'';
  content.appendChild(tEl);
  if(body){
    var bEl=document.createElement('div');
    bEl.className='sw-banner-b';
    bEl.textContent=body;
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
  var sndMode=(typeof SET!=='undefined'&&SET.snd)||'sound';
  var o={body:b,tag:t+b,icon:'icons/icon-192.png',badge:'icons/icon-192.png'};
  if(sndMode==='quiet')o.silent=true;else o.vibrate=sndMode==='vib'?[250,120,250]:[120,60,120];
  if(swReg&&swReg.showNotification)swReg.showNotification(t,o);
  else{try{new Notification(t,o)}catch(e){}}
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

;
/* === js/native.js === */
// 手机 App（Capacitor）：用系统本地通知（App 关掉、锁屏也会准时提醒）+ 把今天的课表推给 Android 桌面小组件。
// 做法：每次数据变化 / 回到前台，就把“未来几天”的提醒重新排进系统通知队列。不需要自己的推送服务器。
// 网页版不受影响（这个文件在网页里什么都不做）。
(function(){
  var C=window.Capacitor;
  if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  window.IS_NATIVE=true;
  var LN=C.Plugins&&C.Plugins.LocalNotifications,PLAT=C.getPlatform?C.getPlatform():'android';
  var WG=(C.Plugins&&C.Plugins.MochiWidget)||(C.registerPlugin&&PLAT==='android'?C.registerPlugin('MochiWidget'):null);
  var CH={sound:'mochi-sound',vib:'mochi-vib',quiet:'mochi-quiet'},LIMIT=60;   // iOS 最多排 64 条，统一取最近 60 条
  var ntm=document.getElementById('ntmsg'),ntb=document.getElementById('ntf'),exr=document.getElementById('ntexr'),exb=document.getElementById('ntex');

  async function ensure(){if(!LN)return false;var p=await LN.checkPermissions();if(p.display!=='granted')p=await LN.requestPermissions();return p.display==='granted'}
  // Android 的提示方式是“通知渠道”决定的，渠道建好后不能改，所以每种方式一个渠道
  async function channels(){
    if(PLAT!=='android'||!LN||!LN.createChannel)return;
    try{
      await LN.createChannel({id:CH.sound,name:'提醒（声音 + 振动）',description:'上课、活动、切换与任务提醒',importance:4,visibility:1,vibration:true});
      await LN.createChannel({id:CH.vib,name:'提醒（仅振动）',description:'只振动，不响铃',importance:2,visibility:1,vibration:true,sound:''});
      await LN.createChannel({id:CH.quiet,name:'提醒（静音）',description:'只在通知栏显示',importance:2,visibility:1,vibration:false,sound:''});
    }catch(e){console.warn('建通知渠道失败',e)}}
  function sndMode(){return (typeof SET!=='undefined'&&SET.snd)||'sound'}
  function chId(){return CH[sndMode()]||CH.sound}

  // ---- 桌面小组件：把今天 / 明天的项目写给原生端（见 android-widget/）----
  function dayItems(dn){
    if(typeof dnDate!=='function'||typeof SET==='undefined')return [];
    var wd=dnDate(dn).wd,w=Math.floor((dn+3-SET.ws)/7),out=[];
    var list=(typeof curW!=='undefined'&&w===curW?(typeof data!=='undefined'?data:[]):(typeof WK!=='undefined'?WK[w]:[]))||[];
    list.forEach(function(x){
      if(!x||x.allDay||x.day!==wd)return;
      if(typeof DN!=='undefined'&&typeof kk==='function'&&DN[kk(x,w)])return;
      out.push({s:x.s,e:x.e,t:x.t,l:x.loc||''});
    });
    if(typeof rpBlocks==='function'){
      rpBlocks(w).forEach(function(b){
        if(!b||b.dn!==dn||b.allDay||(b.rp&&b.rp.allDay))return;
        if(typeof DN!=='undefined'&&typeof kk==='function'&&DN[kk(b,w)])return;
        out.push({s:b.s,e:b.e,t:b.t,l:b.loc||(b.rp&&b.rp.loc)||''});
      });
    }
    if(typeof fxBlocks==='function'){
      fxBlocks(w).forEach(function(b){
        if(!b||b.dn!==dn||b.allDay||(b.les&&b.les.allDay))return;
        var l=b.les||{};
        out.push({s:b.s,e:b.e,t:b.t,l:[(l.bld||'')+(l.room||''),l.teacher].filter(Boolean).join(' · ')});
      });
    }
    return out.sort(function(a,b){return a.s-b.s})}
  window.NATIVE_DAYITEMS=dayItems;   // 手机日历同步（syscal.js）也用它
  function pushWidget(){
    if(!WG||typeof isoOf!=='function'||typeof todayDn==='undefined')return;
    try{WG.update({json:JSON.stringify({v:1,gen:Date.now(),h24:!!(typeof SET!=='undefined'&&SET.h24),
      days:[{date:isoOf(todayDn),items:dayItems(todayDn)},{date:isoOf(todayDn+1),items:dayItems(todayDn+1)}]})})}catch(e){}}

  async function schedule(){
    pushWidget();
    try{
      if(!LN||typeof buildAlarms!=='function')return;
      if(!await ensure())return;
      await channels();
      var pend=await LN.getPending();
      if(pend&&pend.notifications&&pend.notifications.length){
        await LN.cancel({notifications:pend.notifications.map(function(n){return {id:n.id}})});
      }
      var now=Date.now();
      var L=buildAlarms(7).filter(function(x){return x&&isFinite(x.ts)&&x.ts>now}).slice(0,LIMIT);
      if(!L.length)return;
      var mode=sndMode();
      await LN.schedule({notifications:L.map(function(x,i){
        var n={id:i+1,title:String(x.title||''),body:String(x.body||''),schedule:{at:new Date(x.ts),allowWhileIdle:true}};
        if(PLAT==='android')n.channelId=chId();
        else if(mode==='quiet')n.silent=true;
        return n;
      })});
    }catch(e){console.warn('排通知失败',e)}}
  var tm=null;function later(){clearTimeout(tm);tm=setTimeout(schedule,2000)}
  if(window.MOCHI_HOOK)MOCHI_HOOK.on(later);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)later()});

  // ---- 设置页里的按钮 ----
  async function exactState(){
    if(PLAT!=='android'||!LN||!LN.checkExactNotificationSetting)return null;
    try{var r=await LN.checkExactNotificationSetting();return r.exact_alarm}catch(e){return null}}
  window.NATIVE_NOTIF={later:later,
    test:async function(){
      if(!await ensure()){if(ntm)ntm.textContent='没有通知权限，请到手机系统设置里打开';return}
      await channels();
      var n={id:9999,title:'Mochi 🐱',body:'这是一条测试通知（约 3 秒后）',schedule:{at:new Date(Date.now()+3000),allowWhileIdle:true}};
      if(PLAT==='android')n.channelId=chId();
      else if(sndMode()==='quiet')n.silent=true;
      await LN.schedule({notifications:[n]});
      if(ntm)ntm.textContent='已发出，3 秒后看通知栏。没响的话看下面的“收不到准时提醒”。'}};
  if(ntb){ntb.textContent='🔔 开启系统通知';
    ntb.onclick=async function(){
      var ok=await ensure();
      if(ntm)ntm.textContent=ok?'已开启：会提前排好未来 7 天的提醒，App 关掉也会响 🐱':'没有通知权限，请到手机系统设置里打开';
      if(ok)schedule()}}
  if(exr&&exb&&PLAT==='android'){exr.hidden=false;
    exb.onclick=async function(){
      var s=await exactState();
      if(s==='granted'){if(ntm)ntm.textContent='精确闹钟权限已开启 ✓';return}
      if(s===null){if(ntm)ntm.textContent='这台设备不需要单独设置（或系统版本较旧）。';return}
      if(ntm)ntm.textContent='精确闹钟没开：马上打开系统设置页，请把 Mochi 的“闹钟和提醒”打开。';
      try{await LN.changeExactNotificationSetting()}catch(e){}}}
  later();
})();

;
/* === js/syscal.js === */
// 手机系统日历读写（只有手机 App；网页版里这一块一直是隐藏的）。
// 用开源插件 @ebarooni/capacitor-calendar（MIT）：写入 = 把未来 4 周的课程 / 活动放进系统日历；导入 = 把系统日历的事件加成 Mochi 活动。
// 写入过的事件 id 只存在本机（键名不以 mochi- 开头，所以不会被云同步），下次写入前先删掉，避免重复。
(function(){
  var C=window.Capacitor,box=document.getElementById('scbox');
  if(!box||!C||!C.isNativePlatform||!C.isNativePlatform())return;
  var CAL=(C.Plugins&&(C.Plugins.CapacitorCalendar||C.Plugins.EBarooniCapacitorCalendar))||(C.registerPlugin?C.registerPlugin('CapacitorCalendar'):null);
  if(!CAL)return;
  box.hidden=false;
  var wr=document.getElementById('scw'),rd=document.getElementById('scr'),un=document.getElementById('scu'),msg=document.getElementById('scmsg');
  var KEY='syscal-ids',WEEKS=4,TAG='[Mochi]';
  function say(t){msg.textContent=t}
  function ids(){try{return JSON.parse(localStorage.getItem(KEY)||'{}').ids||[]}catch(e){return[]}}
  function put(a){try{localStorage.setItem(KEY,JSON.stringify({ids:a,at:Date.now()}))}catch(e){}}
  async function access(){var r=await CAL.requestFullCalendarAccess();return !!r&&r.result==='granted'}
  function ms(dn,m){var x=dnDate(dn);return new Date(x.y,x.m-1,x.d,Math.floor(m/60),m%60).getTime()}
  async function clearOld(){
    var old=ids();if(!old.length)return -1;var n=0;
    try{var r=await CAL.deleteEventsById({ids:old});n=((r&&r.result&&r.result.deleted)||[]).length}catch(e){}
    put([]);return n}
  var NOPERM='没有日历权限：请在手机设置 → 应用 → Mochi → 权限 里允许“日历”';

  wr.onclick=async function(){
    wr.disabled=true;
    try{
      if(!await access()){say(NOPERM);return}
      var def=null;try{var d=await CAL.getDefaultCalendar({useFallbackCalendar:true});def=d&&d.result}catch(e){}
      if(!def||!def.id){say('找不到手机上的日历。请先在系统日历 App 里登录一个账号（例如 Google）。');return}
      await clearOld();
      var made=[],bad=0,items=window.NATIVE_DAYITEMS;
      for(var k=0;k<WEEKS*7;k++){
        var dn=todayDn+k,its=items?items(dn):[];
        for(var j=0;j<its.length;j++){
          var it=its[j];
          try{var r=await CAL.createEvent({title:it.t||'（无标题）',location:it.l||undefined,description:TAG+' Mochi',
              startDate:ms(dn,it.s),endDate:ms(dn,it.e),calendarId:String(def.id)});
            if(r&&r.id)made.push(String(r.id))}catch(e){bad++}}
        if(k%4===0)say('正在写入… '+made.length)}
      put(made);
      say('已写入 '+made.length+' 项到「'+(def.title||'默认日历')+'」（未来 4 周）'+(bad?'，失败 '+bad:'')+'。再点一次会先删掉上次写入的，不会重复。');
    }catch(e){say('写入失败：'+(e&&e.message||e))}
    finally{wr.disabled=false}};

  un.onclick=async function(){
    un.disabled=true;
    try{if(!await access()){say(NOPERM);return}
      var n=await clearOld();say(n<0?'没有写入过的事件':'已删掉上次写入的 '+n)}
    catch(e){say('写入失败：'+(e&&e.message||e))}
    finally{un.disabled=false}};

  rd.onclick=async function(){
    rd.disabled=true;
    try{
      if(!await access()){say(NOPERM);return}
      var r=await CAL.listEventsInRange({from:ms(todayDn,0),to:ms(todayDn+WEEKS*7,0)}),mine={};
      ids().forEach(function(i){mine[i]=1});
      var evs=((r&&r.result)||[]).filter(function(e){return !e.isAllDay&&!mine[String(e.id)]&&String(e.description||'').indexOf(TAG)<0});
      var add=[],skip=0;
      evs.forEach(function(e){
        var a=new Date(e.startDate),b=new Date(e.endDate),dn=dayNum(a),endDn=dayNum(b);
        var s=a.getHours()*60+a.getMinutes(),en=endDn===dn?b.getHours()*60+b.getMinutes():(endDn===dn+1&&b.getHours()===0&&b.getMinutes()===0?1440:-1);
        if(en<=s||s<D0*60||en>D1*60){skip++;return}
        var t=String(e.title||'').replace(/\s+/g,' ').trim().slice(0,20)||'（无标题）',wd=dnDate(dn).wd,w=Math.floor((dn+3-SET.ws)/7);
        var list=(w===curW?data:WK[w])||[];
        if(list.some(function(x){return x.day===wd&&x.s===s&&x.e===en&&x.t===t})){skip++;return}
        add.push({w:w,wd:wd,s:s,e:en,t:t})});
      if(!add.length){say('系统日历里未来 4 周没有可导入的事件（全天事件、跨天事件会跳过）');return}
      if(!(await askConfirm('从手机日历导入 '+add.length+' 项活动？'+(skip?'（另有 '+skip+' 项因跨天 / 超出课表时间范围 / 已存在而跳过）':''),{title:'导入手机日历',okText:'导入'})))return;
      var snap=Undo.snap(),touched={};
      add.forEach(function(it){(it.w===curW?data:(WK[it.w]=WK[it.w]||[])).push({day:it.wd,s:it.s,e:it.e,t:it.t,c:subjCol(it.t)});touched[it.w]=1});
      Object.keys(touched).forEach(function(w){saveWeek(+w)});
      draw();if(typeof bnr==='function')bnr();
      Undo.toast('已加入 '+add.length+' 项',snap);say('已加入 '+add.length+' 项');
    }catch(e){say('导入失败：'+(e&&e.message||e))}
    finally{rd.disabled=false}};
})();

;
/* === js/search.js === */
// 🔍 全局搜索：课程、活动（所有周）、重复活动、任务与作业、提醒。精确包含优先，再用 Fuse.js 做模糊匹配。点一条直接跳过去。
(function(){
  var m=document.getElementById('mask7'),q=document.getElementById('sq'),box=document.getElementById('srl');
  function open(){q.value='';run();m.classList.add('show');setTimeout(function(){q.focus()},50)}
  function close(){m.classList.remove('show')}
  m.onclick=close;document.getElementById('sx').onclick=close;
  document.getElementById('srchb').onclick=open;
  window.openSearch=open;
  function jump(w,wd,fn){close();showView('tt');if(w!==curW){pendSel=wd;go2(w)}else{selWd=wd;drawDay()}if(fn)fn()}
  // 在 curW 前后 52 周内找该重复活动最近出现的一次
  function findRpBlock(r){
    var offsets=[0];
    for(var i=1;i<=52;i++){offsets.push(i);offsets.push(-i)}
    for(var j=0;j<offsets.length;j++){
      var w=curW+offsets[j];
      var blks=(w===curW?RPW:rpBlocks(w));
      for(var k=0;k<blks.length;k++){if(blks[k].rp===r)return {w:w,b:blks[k]}}
    }
    return null}
  // 先收集所有可搜的条目（k = 用来匹配的文字），再做“精确包含”+“模糊匹配（Fuse.js，容错错别字 / 少打字）”
  function collect(){
    var A=[];function add(k,it){it.k=k.filter(Boolean).join(' ').toLowerCase();A.push(it)}
    FX.forEach(function(x){add([x.t,x.room,x.bld,x.teacher,x.type],{i:'🏫',t:x.t,s:'周'+DAYS[x.day]+' '+tmin(x.s)+'–'+tmin(x.e)+' · '+[(x.bld||'')+(x.room||''),x.teacher].filter(Boolean).join(' · '),f:function(){close();openLesson(x)}})});
    Object.keys(WK).map(Number).sort(function(a,b){return a-b}).forEach(function(w){(WK[w]||[]).forEach(function(x){
      var dt=wkDay(w,x.day),tm=x.allDay?'全天':tmin(x.s)+'–'+tmin(x.e);
      var sub=[dt.m+'/'+dt.d+' 周'+DAYS[x.day]+' '+tm,x.loc].filter(Boolean).join(' · ');
      add([x.t,x.loc,x.note],{i:x.allDay?'🗓️':'📌',t:x.t,s:sub,f:function(){jump(w,x.day,function(){openDlg(x,false)})}})})});
    RP.forEach(function(r){
      var tm=r.allDay?'全天':tmin(r.s)+'–'+tmin(r.e);
      var sub=['周'+DAYS[r.day]+' '+tm+' · 每'+(r.mo?'月':(r.ev>1?r.ev+' ':'')+'周')+'重复',r.loc].filter(Boolean).join(' · ');
      add([r.t,r.loc,r.note],{i:'🔁',t:r.t,s:sub,
      f:function(){
        var found=findRpBlock(r);
        if(!found){close();if(typeof showToast==='function')showToast('前后 52 周内未找到该重复活动（可能已结束或被跳过）');return}
        jump(found.w,found.b.day,function(){openDlg(found.b,false)})}})});
    if(typeof HW!=='undefined')HW.forEach(function(h){add([h.t,h.sb,h.note],{i:h.done?'✅':'📝',t:h.t,s:(h.sb?h.sb+' · ':'')+(h.due?'截止 '+h.due:'无截止日期'),f:function(){close();showView('hw');openHw(h)}})});
    if(typeof RM!=='undefined')RM.forEach(function(r){
      var dstr=r.date?r.date:(+r.day>=0?'周'+DAYS[r.day]:'不限日');
      add([r.t],{i:'🔔',t:r.t,s:'提醒 '+dstr+' '+(r.tm||''),f:function(){close();showView('tt')}})});
    return A}
  function run(){
    box.innerHTML='';var qq=q.value.trim().toLowerCase();
    if(!qq){box.appendChild(el('div','msg','输入关键字，例如：数学 / 地点 / 老师 / 备注 / 任务名'));return}
    var A=collect(),ks=qq.split(/\s+/).filter(Boolean);
    var R=A.filter(function(a){return ks.every(function(k){return a.k.indexOf(k)>=0})});
    if(window.Fuse&&qq.length>=2){
      var seen=new Set(R);
      R=R.concat(new Fuse(A,{keys:['k'],threshold:0.4,ignoreLocation:true,minMatchCharLength:2}).search(qq,{limit:30}).map(function(r){return r.item}).filter(function(a){return !seen.has(a)}))}
    if(!R.length){box.appendChild(el('div','msg','没找到“'+q.value.trim()+'”'));return}
    R.slice(0,40).forEach(function(r){
      var b=el('button','mrow sm'),d=el('div');d.appendChild(el('b',null,r.t));d.appendChild(el('small',null,r.s));
      b.appendChild(el('span',null,r.i));b.appendChild(d);b.appendChild(el('i',null,'›'));b.onclick=r.f;box.appendChild(b)});
    if(R.length>40)box.appendChild(el('div','msg','只显示前 40 条，请缩小关键字'))}
  q.oninput=run;
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
})();

;
/* === js/sortable.js === */
// ↕ 拖拽排序（SortableJS，MIT）：mkSort(容器, {item:'.选择器', handle:'.把手', get:()=>数组, done:(数组,from,to)=>{保存并重画}})
// 手机上要“按住约 0.2 秒再拖”，这样上下滑动页面不会被误当成拖动。没加载到库时什么都不做。
window.mkSort=function(box,o){
  if(!window.Sortable||!box)return;
  if(box._sort){try{box._sort.destroy()}catch(e){}}
  box._sort=Sortable.create(box,{animation:150,draggable:o.item,handle:o.handle||null,delay:200,delayOnTouchOnly:true,touchStartThreshold:6,ghostClass:'sort-ghost',
    onEnd:function(ev){
      var f=ev.oldDraggableIndex,t=ev.newDraggableIndex;if(f==null||t==null||f===t)return;
      var a=o.get();a.splice(t,0,a.splice(f,1)[0]);o.done(a,f,t)}})};

;
/* === js/app.js === */
// 启动：渲染各页面 + 底部 4 项精简标签栏（课表 / 任务 / 统计 / 设置）
if (typeof window.showToast !== 'function') {
  var _toastTm = null;
  window.showToast = function (msg, ms) {
    var t = document.getElementById('app-toast');
    if (!t) return;
    t.textContent = String(msg == null ? '' : msg);
    t.hidden = false;
    clearTimeout(_toastTm);
    _toastTm = setTimeout(function () { t.hidden = true; }, ms || 2800);
  };
}

draw();
if (typeof ttSel === 'function') ttSel();
if (typeof rRm === 'function') rRm();
if (typeof rFx === 'function') rFx();
if (typeof rPer === 'function') rPer();
if (typeof rTT === 'function') rTT();
if (typeof rHw === 'function') rHw();
if (typeof rf === 'function') rf();

var V = ['tt', 'hw', 'sta', 'se'];
function showView(v) {
  if (V.indexOf(v) < 0) v = 'tt';
  V.forEach(function (k) {
    var n = document.getElementById('v-' + k);
    if (n) n.style.display = k === v ? (k === 'tt' ? '' : 'flex') : 'none';
  });
  document.querySelectorAll('.tabbar button').forEach(function (b) {
    b.classList.toggle('on', b.getAttribute('data-v') === v);
  });
  if (v === 'sta' && typeof drawStats === 'function') drawStats();
  if (v === 'tt') {
    if (typeof VM !== 'undefined' && VM === 'month' && typeof drawMonth === 'function') drawMonth();
    else if (typeof wkScrollNow === 'function' && ((typeof VM !== 'undefined' && VM === 'week') || (typeof WIDE !== 'undefined' && WIDE.matches))) {
      setTimeout(wkScrollNow, 40);
    }
  }
  document.body.setAttribute('data-view', v);
  if (window.fabClose) fabClose();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.tabbar button').forEach(function (b) {
  b.onclick = function () { showView(b.getAttribute('data-v')); };
});
document.querySelectorAll('[data-go]').forEach(function (b) {
  b.onclick = function () { showView(b.getAttribute('data-go')); };
});

// 仅在用户显式选择了后续动作时打开（不再强制弹出拍照导入）
(function () {
  var a = null;
  try { a = localStorage.getItem('mochi-sync-after'); localStorage.removeItem('mochi-sync-after'); } catch (e) {}
  if (a === 'photo') setTimeout(function () { if (window.openAI) openAI('photo'); }, 300);
  else if (a === 'lesson') setTimeout(function () { if (typeof openLesson === 'function') openLesson(null); }, 300);
  else if (!a && ((typeof VM !== 'undefined' && VM === 'week') || (typeof WIDE !== 'undefined' && WIDE.matches))) {
    setTimeout(function () { if (typeof wkScrollNow === 'function') wkScrollNow(); }, 80);
  }
})();

;
/* === js/about.js === */
// ≡ 菜单 →「关于 Mochi」：简洁的版本、隐私与开源说明弹窗
(function () {
  var L = window.LANG || 'zh', I = L === 'zh' ? 0 : L === 'ms' ? 2 : 1;
  function t(a) { return a[I]; }
  var T = {
    menu: ['关于 Mochi', 'About Mochi', 'Tentang Mochi'],
    menuSub: ['版本信息与隐私说明', 'Version & privacy info', 'Info versi & privasi'],
    h: ['Mochi 时间表', 'Mochi Timetable', 'Jadual Mochi'],
    ver: ['版本', 'Version', 'Versi'],
    intro: [
      '简洁高效的个人课表、任务与日程工具。支持日 / 周 / 月视图、固定课表、重复活动、AI 辅助排程与图片导出。',
      'A clean timetable, task and schedule app with day / week / month views, recurring events, AI assistance and PNG export.',
      'Aplikasi jadual, tugasan dan perancangan masa yang ringkas dengan paparan hari / minggu / bulan, acara berulang, bantuan AI dan eksport PNG.'
    ],
    privTitle: ['隐私与离线', 'Privacy & offline', 'Privasi & luar talian'],
    priv: [
      '所有课表与任务默认只保存在你的设备上，无需登录即可离线使用。仅在你主动开启账号与同步或使用云端 AI 时，相关数据才会发送到云端。',
      'Your schedule and tasks stay on your device by default and work offline without an account. Data is only sent online when you sign in to sync or use cloud AI.',
      'Jadual dan tugasan disimpan pada peranti secara lalai dan berfungsi luar talian tanpa akaun. Data hanya dihantar apabila anda log masuk untuk segerak atau guna AI awan.'
    ],
    src: ['GitHub 源码', 'Source on GitHub', 'Kod sumber di GitHub'],
    close: ['关闭', 'Close', 'Tutup']
  };
  var m = null;
  function build() {
    m = el('div', 'mask');
    m.id = 'mask11';
    m.onclick = function () { m.classList.remove('show'); };
    var d = el('div', 'dlg ab');
    d.onclick = function (e) { e.stopPropagation(); };

    var top = el('div', 'lgp-top');
    var h2 = el('h2', null, t(T.h));
    var bx = el('button', 'ed-x');
    bx.type = 'button';
    bx.setAttribute('aria-label', t(T.close));
    bx.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
    bx.onclick = function () { m.classList.remove('show'); };
    top.appendChild(h2);
    top.appendChild(bx);
    d.appendChild(top);

    d.appendChild(el('div', 'msg', t(T.ver) + '：v' + (window.MOCHI_VERSION || '?')));
    d.appendChild(el('div', 'msg ink', t(T.intro)));
    d.appendChild(el('h3', 'hs', t(T.privTitle)));
    d.appendChild(el('div', 'msg', t(T.priv)));

    var row = el('div', 'row wrap');
    var gh = el('a', 'chip', t(T.src));
    gh.href = 'https://github.com/OsscarSon/smart-timetable';
    gh.target = '_blank';
    gh.rel = 'noopener noreferrer';
    row.appendChild(gh);
    if (window.mochiCreatorLink) row.appendChild(window.mochiCreatorLink());
    d.appendChild(row);

    var ac = el('div', 'acts'), x = el('button', null, t(T.close));
    x.type = 'button';
    x.setAttribute('aria-label', t(T.close));
    x.onclick = function () { m.classList.remove('show'); };
    ac.appendChild(x);
    d.appendChild(ac);
    m.appendChild(d);
    document.body.appendChild(m);
  }
  window.openAbout = function () {
    if (!m) build();
    m.classList.add('show');
  };
  window.ABOUT_MENU = [t(T.menu), t(T.menuSub)];
})();

;
/* === js/menu.js === */
// ≡ 左侧精简抽屉菜单 + 设置页二级导航（index → 二级页）
(function () {
  var dw = document.getElementById('dwr'),
      mk = document.getElementById('dwm'),
      se = document.getElementById('v-se'),
      idx = document.getElementById('seidx'),
      seh = document.getElementById('seh'),
      bk = document.getElementById('sebk'),
      curSec = '';
  var X = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';

  var SECS = [
    ['look', '🎨', '外观与显示', '主题色、深色、日历、视图密度'],
    ['tt', '🏫', '课表与课程', '多个课表、节次、课程、拍照导入'],
    ['hol', '🎌', '假期', '放假期间自动跳过安排'],
    ['notify', '🔔', '通知与提醒', '课前 / 任务提醒、提示方式、手机权限'],
    ['cloud', '☁️', '账号与同步', '多设备同步、附件'],
    ['data', '💾', '数据：分享与备份', '链接 / .ics 分享、导出 / 导入备份']
  ];

  function loc(zh, en, ms) {
    return ({ zh: zh, en: en, ms: ms })[window.LANG || 'zh'] || zh;
  }

  // ---- 设置：分类列表 → 二级页 ----
  function buildIdx() {
    if (!idx) return;
    idx.innerHTML = '';
    SECS.forEach(function (s) {
      var b = el('button', 'mrow'), d = el('div');
      b.type = 'button';
      b.setAttribute('aria-label', s[2]);
      d.appendChild(el('b', null, s[2]));
      d.appendChild(el('small', null, s[3]));
      b.appendChild(el('span', null, s[1]));
      b.appendChild(d);
      b.appendChild(el('i', null, '›'));
      b.onclick = function () { setSec(s[0]); window.scrollTo(0, 0); };
      idx.appendChild(b);
    });
  }

  function setSec(sec) {
    if (!se) return;
    curSec = sec || '';
    var title = '⚙️ 设置';
    se.classList.toggle('one', !!curSec);
    if (idx) idx.hidden = !!curSec;
    [].forEach.call(se.querySelectorAll('.sec'), function (d) {
      var on = d.getAttribute('data-sec') === curSec;
      d.classList.toggle('cur', on);
      if (on) title = d.getAttribute('data-t') || title;
    });
    if (seh) seh.textContent = title;
    if (bk) {
      bk.hidden = !curSec;
      bk.textContent = '‹ 返回设置';
    }
  }

  buildIdx();
  setSec('');

  var via = false;
  var _sv = showView;
  showView = function (v) {
    _sv(v);
    if (v === 'se' && !via) setSec('');
  };

  function openSet(sec) {
    closeMenu();
    via = true;
    showView('se');
    via = false;
    setSec(sec);
  }

  if (bk) {
    bk.onclick = function () {
      setSec('');
      window.scrollTo(0, 0);
    };
  }

  // ---- 左侧抽屉菜单 ----
  function addGroup(box, title, items) {
    if (!items.length) return;
    box.appendChild(el('div', 'grp-t', title));
    var gb = el('div', 'dw-g');
    items.forEach(function (it) {
      var b = el('button', 'dw-r'), i = el('i', null, it[0]), d = el('div');
      b.type = 'button';
      d.appendChild(el('b', null, it[1]));
      if (it[2]) d.appendChild(el('small', null, it[2]));
      b.appendChild(i);
      b.appendChild(d);
      b.appendChild(el('em', 'dw-ch', '›'));
      b.onclick = it[3];
      gb.appendChild(b);
    });
    box.appendChild(gb);
  }

  function build() {
    if (!dw) return;
    dw.innerHTML = '';

    var top = el('div', 'dw-top');
    var h = el('h2', null, loc('Mochi 时间表', 'Mochi Timetable', 'Jadual Mochi') + ' v' + (window.MOCHI_VERSION || '?'));
    var x = el('button', 'ed-x');
    x.type = 'button';
    x.innerHTML = X;
    x.setAttribute('aria-label', loc('关闭菜单', 'Close menu', 'Tutup menu'));
    x.onclick = closeMenu;
    top.appendChild(h);
    top.appendChild(x);
    dw.appendChild(top);

    addGroup(dw, loc('快捷工具', 'Quick tools', 'Alat pantas'), [
      ['✨', loc('AI 助手', 'AI assistant', 'Pembantu AI'), loc('一句话添加 · 拍照导入 · 整周重排', 'Quick add · Photo import · Weekly plan', 'Tambah pantas · Import foto · Susun minggu'), function () { closeMenu(); if (window.openAI) openAI('quick'); }],
      ['🔍', loc('搜索', 'Search', 'Carian'), loc('课程、活动、任务、提醒', 'Classes, events, tasks, reminders', 'Kelas, acara, tugasan, peringatan'), function () { closeMenu(); if (typeof openSearch === 'function') openSearch(); }],
      ['🏫', loc('管理固定课表', 'Manage fixed timetable', 'Urus jadual tetap'), loc('节次、课程、多个课表', 'Periods, courses, timetables', 'Waktu, kelas, jadual'), function () { openSet('tt'); }],
      ['🖼️', loc('导出本周课表图片', 'Export week as image', 'Eksport imej minggu'), loc('生成 PNG 图片保存或分享', 'Save or share a PNG image', 'Simpan atau kongsi imej PNG'), function () { closeMenu(); if (window.exportWeekPng) exportWeekPng(); }]
    ]);

    var dataItems = [
      ['📤', loc('分享与备份', 'Share & backup', 'Kongsi & sandaran'), loc('链接、二维码、.ics、备份', 'Link, QR, .ics, JSON backup', 'Pautan, QR, .ics, sandaran JSON'), function () { openSet('data'); }],
      ['ℹ️', loc('关于 Mochi', 'About Mochi', 'Tentang Mochi'), loc('版本信息与隐私说明', 'Version & privacy info', 'Info versi & privasi'), function () { closeMenu(); if (window.openAbout) openAbout(); }]
    ];
    if (window.INSTALL_MENU && typeof window.openInstall === 'function') {
      dataItems.push([
        '⬇️',
        loc('安装成 App', 'Install as an app', 'Pasang sebagai app'),
        loc('添加到主屏幕，离线也能打开', 'Add to home screen, works offline', 'Tambah ke skrin utama, guna luar talian'),
        function () { closeMenu(); window.openInstall(); }
      ]);
    }
    addGroup(dw, loc('数据与关于', 'Data & about', 'Data & tentang'), dataItems);

    // 底部紧凑栏：语言 + 深色/浅色切换
    var bot = el('div', 'dw-g dw-bot');
    var langNames = window.LANG_NAMES || { zh: '中文', en: 'English', ms: 'Bahasa Melayu' };
    var lb = el('button', 'dw-r');
    lb.type = 'button';
    var ld = el('div');
    ld.appendChild(el('b', null, loc('语言', 'Language', 'Bahasa')));
    ld.appendChild(el('small', null, langNames[window.LANG || 'en'] || ''));
    lb.appendChild(el('i', null, '🌐'));
    lb.appendChild(ld);
    lb.appendChild(el('em', 'dw-ch', '›'));
    lb.onclick = function () { if (window.openLangPicker) openLangPicker(); };
    bot.appendChild(lb);

    var dark = typeof isDark === 'function' ? isDark() : false;
    var tb = el('button', 'dw-r');
    tb.type = 'button';
    var td = el('div');
    td.appendChild(el('b', null, dark ? loc('切换到亮色模式', 'Switch to light mode', 'Tukar ke mod cerah') : loc('切换到暗色模式', 'Switch to dark mode', 'Tukar ke mod gelap')));
    td.appendChild(el('small', null, dark ? loc('当前：暗色', 'Current: Dark', 'Semasa: Gelap') : loc('当前：亮色', 'Current: Light', 'Semasa: Cerah')));
    tb.appendChild(el('i', null, dark ? '☀️' : '🌙'));
    tb.appendChild(td);
    tb.appendChild(el('em', 'dw-ch', '›'));
    tb.onclick = function () {
      if (typeof SET !== 'undefined') {
        SET.theme = dark ? 'light' : 'dark';
        if (typeof saveSet === 'function') saveSet();
        if (typeof applyTheme === 'function') applyTheme();
      }
      build();
      if (window.applyIcons) applyIcons(dw);
    };
    bot.appendChild(tb);
    dw.appendChild(bot);

    var ft = el('div', 'dw-ft', 'Mochi Timetable · v' + (window.MOCHI_VERSION || '?'));
    if (window.mochiCreatorLink) {
      var by = el('div', 'dw-by');
      by.appendChild(window.mochiCreatorLink());
      ft.appendChild(by);
    }
    dw.appendChild(ft);
  }

  function openMenu() {
    if (!dw || !mk) return;
    build();
    if (window.applyIcons) applyIcons(dw);
    dw.classList.add('show');
    mk.classList.add('show');
    dw.setAttribute('aria-hidden', 'false');
  }
  function closeMenu() {
    if (!dw || !mk) return;
    dw.classList.remove('show');
    mk.classList.remove('show');
    dw.setAttribute('aria-hidden', 'true');
  }

  window.openMenu = openMenu;
  window.closeMenu = closeMenu;
  if (mk) mk.onclick = closeMenu;
  var burger = document.getElementById('burger');
  if (burger) burger.onclick = openMenu;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  var sx = null, sy = 0;
  document.addEventListener('touchstart', function (e) {
    var t = e.touches[0];
    sx = t.clientX;
    sy = t.clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (sx == null || !dw) return;
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
    if (dy < 40) {
      if (dx > 70 && sx < 24 && !dw.classList.contains('show')) openMenu();
      else if (dx < -70 && dw.classList.contains('show')) closeMenu();
    }
    sx = null;
  }, { passive: true });
})();

;
/* === js/icons.js === */
// 图标引擎：开源库 Lucide（ISC）。整个界面里的 emoji 统一换成同一套线条图标。
// 做法：不改任何文字内容（翻译词典是按“带 emoji 的整句”匹配的），而是在文字显示出来、翻译完成之后，
//       再把页面上的 emoji 换成 <svg>。以后新出现的内容（重新绘制的列表、弹窗……）由 MutationObserver 自动处理。
// 安全网：库没加载到（离线、CDN 被拦）、或库里没有某个图标时，保留原来的 emoji，不影响使用。
// 不会动：输入框 / 下拉选项 / 文本框里的字（放不了图标，这些地方只去掉 emoji）、未翻译完的中文句子（等翻译好再换）。
(function(){
  // emoji → Lucide 图标名（按顺序找第一个这个版本里存在的，所以换库版本也不怕改名）
  var C=[
    ['📅',['calendar-days']],['🗓',['calendar']],['📝',['clipboard-list','notebook-pen']],['⏰',['alarm-clock']],['⏱',['timer']],
    ['✨',['sparkles']],['🪄',['wand-sparkles','wand-2','wand']],['📚',['library','book-open']],['📖',['book-open']],
    ['🏃',['footprints','person-standing']],['💪',['dumbbell','biceps-flexed']],['📊',['chart-column','bar-chart-3','chart-no-axes-column']],
    ['🔍',['search']],['🔔',['bell']],['🔕',['bell-off']],['🏫',['school']],['📷',['camera']],['🗂',['folders']],['🔗',['link']],
    ['🎨',['palette']],['🎌',['flag']],['☁',['cloud']],['💾',['save','floppy-disk']],['💌',['send']],['⚙',['settings']],
    ['✅',['circle-check','check-circle-2','check-circle']],['✓',['check']],['✗',['x']],['✕',['x']],['❌',['x']],
    ['⚠',['triangle-alert','alert-triangle']],['📌',['pin']],['📎',['paperclip']],['📲',['smartphone']],['📤',['upload']],['📥',['download']],
    ['🗑',['trash-2']],['🎤',['mic']],['📦',['package']],['🌐',['globe']],['🔁',['repeat']],['🔀',['shuffle']],['🔌',['plug']],
    ['✏',['pencil']],['✍',['pen-line']],['👀',['eye']],['🧠',['brain']],['🤖',['bot']],['🎉',['party-popper']],['🏅',['medal']],
    ['☀',['sun']],['🌙',['moon']],['🌗',['sun-moon','contrast']],['🌤',['cloud-sun']],['☕',['coffee']],['🍱',['utensils']],['🍽',['utensils']],
    ['📭',['inbox']],['📄',['file-text']],['🖼',['image']],['💡',['lightbulb']],['♻',['recycle']],['ℹ',['info']],
    ['🔊',['volume-2']],['💬',['message-circle']],['👆',['pointer','mouse-pointer-click']],['👋',['hand','smile']],
    ['🐱',['cat']],['😺',['cat']],['😎',['smile']],['🤔',['circle-help','help-circle']],['😵',['frown','annoyed']],
    ['🌿',['heart-pulse','leaf']],['🌱',['sprout','leaf']],['💧',['droplet']],['🥗',['salad','apple']],['💄',['sparkle','sparkles']],
    ['🧭',['compass']],['⭐',['star']],['❓',['circle-help','help-circle']],['⚡',['zap']],['🎧',['headphones']],['🕒',['clock']],['🎯',['target']],['💼',['briefcase']],
    ['⬇',['download']],['▶',['play']],['⏹',['square']],['⬜',['square']],['↩',['undo-2','undo']],['✎',['pencil']],
    ['＋',['plus']],['⋯',['ellipsis']],['›',['chevron-right']],['‹',['chevron-left']]
  ];
  var MAP=Object.create(null),keys=[];
  C.forEach(function(r){MAP[r[0]]=r[1];keys.push(r[0])});
  var RE=new RegExp('(?:'+keys.join('|')+')\\uFE0F?','g');
  var CJK=/[\u4e00-\u9fff]/,NOCJK=(window.LANG||'zh')!=='zh';          // en / ms：还带中文的句子是“没翻译完”或用户自己写的，不动
  var SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,INPUT:1,SELECT:1,OPTION:1,CANVAS:1,NOSCRIPT:1,TITLE:1,SVG:1,svg:1};
  var ATTR=['placeholder','title','aria-label','alt'];
  var cache=Object.create(null);

  function pascal(n){return n.replace(/(^|-)([a-z0-9])/g,function(m,a,b){return b.toUpperCase()})}
  function ready(){return !!(window.lucide&&lucide.icons&&lucide.createIcons)}
  function pick(ch){
    var b=ch.replace(/\uFE0F/g,'');
    if(b in cache)return cache[b];
    var r=null,c=MAP[b]||[];
    for(var i=0;i<c.length;i++)if(lucide.icons[pascal(c[i])]){r=c[i];break}
    return cache[b]=r}
  function skipEl(e){
    for(;e&&e.nodeType===1;e=e.parentNode){
      if(SKIP[e.nodeName]||e.isContentEditable||(e.hasAttribute&&e.hasAttribute('data-noic')))return true}
    return false}

  // 文字节点：emoji → <i data-lucide>（稍后统一变成 svg）
  function conv(tn){
    var v=tn.nodeValue;if(!v)return false;
    RE.lastIndex=0;if(!RE.test(v))return false;
    if(NOCJK&&CJK.test(v))return false;
    if(skipEl(tn.parentNode))return false;
    var f=document.createDocumentFragment(),last=0,m,hit=false;RE.lastIndex=0;
    while((m=RE.exec(v))){
      var n=pick(m[0]);if(!n)continue;
      if(m.index>last)f.appendChild(document.createTextNode(v.slice(last,m.index)));
      var i=document.createElement('i');i.setAttribute('data-lucide',n);i.setAttribute('aria-hidden','true');f.appendChild(i);
      last=m.index+m[0].length;hit=true}
    if(!hit)return false;
    if(last<v.length)f.appendChild(document.createTextNode(v.slice(last)));
    tn.parentNode.replaceChild(f,tn);return true}

  // 放不了图标的地方（placeholder / title / aria-label / 下拉选项）：只去掉 emoji
  function strip(s){return s.replace(RE,function(x){return pick(x)?'':x}).replace(/^\s+/,'')}
  function stripAttrs(e){
    ATTR.forEach(function(a){var v=e.getAttribute&&e.getAttribute(a);
      if(v&&(!NOCJK||!CJK.test(v))){RE.lastIndex=0;if(RE.test(v)){var s=strip(v);if(s!==v)e.setAttribute(a,s)}}});
    if(e.nodeName==='OPTION'){var t=e.textContent;if(t&&(!NOCJK||!CJK.test(t))){RE.lastIndex=0;if(RE.test(t)){var s2=strip(t);if(s2!==t)e.textContent=s2}}}}

  function scan(n){
    if(!n||!n.isConnected)return;
    if(n.nodeType===3){conv(n);return}
    if(n.nodeType!==1||skipEl(n)&&n.nodeName!=='OPTION'&&n.nodeName!=='SELECT'&&n.nodeName!=='INPUT'&&n.nodeName!=='TEXTAREA')return;
    stripAttrs(n);
    var tw=document.createTreeWalker(n,5),x,list=[];
    while((x=tw.nextNode()))list.push(x);
    list.forEach(function(x){if(x.nodeType===3)conv(x);else if(x.nodeType===1)stripAttrs(x)})}

  var mo=null;
  function observe(){if(mo)mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR})}
  function run(nodes){
    if(!ready()||!document.body)return;
    if(mo)mo.disconnect();
    try{
      nodes.forEach(scan);
      lucide.createIcons({attrs:{'stroke-width':2}});     // 大小 / 颜色由 CSS 控制（svg.lucide）
    }catch(e){}
    observe()}

  window.applyIcons=function(root){if(root||document.body)run([root||document.body])};   // 其它脚本想立刻刷新时可以调用
  if(!ready()||!document.body)return;
  mo=new MutationObserver(function(ml){
    var s=[],seen=new Set();
    ml.forEach(function(m){
      if(m.type==='childList')m.addedNodes.forEach(function(n){if(!seen.has(n)){seen.add(n);s.push(n)}});
      else if(!seen.has(m.target)){seen.add(m.target);s.push(m.target)}});
    if(s.length)run(s)});
  run([document.body]);
})();

