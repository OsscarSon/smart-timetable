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
