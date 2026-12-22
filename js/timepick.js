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
