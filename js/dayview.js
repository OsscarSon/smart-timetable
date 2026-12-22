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
