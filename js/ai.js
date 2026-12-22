// 📷 拍照导入课表（纯本机离线 OCR：Tesseract.js，图片仅在当前设备处理、绝不上传）。
// 识别结果仅作为候选，逐项核对 / 修改后点「加入」才会写入固定课表，并接入撤销。
(function(){
  var m=document.getElementById('mask6');
  if(!m)return;
  var msg=document.getElementById('aimsg'),list=document.getElementById('ail'),
      ok=document.getElementById('aiok'),img=document.getElementById('aiimg'),
      rw=document.getElementById('airw'),rep=document.getElementById('airep'),
      ocrl=document.getElementById('aiocrl'),engnote=document.getElementById('aiengnote'),
      dlgEl=m.querySelector('.dlg'),aix=document.getElementById('aix'),fxph=document.getElementById('fxph');
  var S={items:[],busy:false,ocr:null,ocrLang:'latin'},thumbUrl=null;

  function lsget(k,d){try{return localStorage.getItem(k)||d}catch(e){return d}}
  function lsset(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  S.ocrLang=lsget('ai-ocr-lang',window.LANG==='zh'?'zh':'latin');

  function say(t){if(msg)msg.textContent=t||''}
  function busy(b,t){S.busy=b;if(img)img.disabled=b;say(b?t:'')}
  function leaveReview(){if(dlgEl)dlgEl.classList.remove('rv')}
  function paintLang(){
    if(ocrl){
      [].forEach.call(ocrl.querySelectorAll('[data-l]'),function(b){
        var on=b.getAttribute('data-l')===S.ocrLang;
        b.classList.toggle('on',on);
        b.setAttribute('aria-pressed',on?'true':'false')})}
    if(engnote){
      engnote.textContent=window.OCR
        ?'对“星期在上、时间在左”的网格课表效果最好；首次使用需联网下载一次识别引擎（约 10–15 MB），之后可离线使用。'
        :'本机 OCR 模块未加载，请刷新页面或手动添加课程。'}}

  function openPhotoImport(){
    leaveReview();
    S.items=[];S.ocr=null;
    if(list)list.innerHTML='';
    if(ok)ok.hidden=true;
    if(rw)rw.hidden=true;
    if(rep)rep.checked=false;
    say('');
    paintLang();
    m.classList.add('show')}
  function close(){
    m.classList.remove('show');
    leaveReview();
    if(thumbUrl){URL.revokeObjectURL(thumbUrl);thumbUrl=null}}

  m.onclick=close;
  if(aix)aix.onclick=close;
  if(fxph)fxph.onclick=openPhotoImport;
  if(ocrl){
    [].forEach.call(ocrl.querySelectorAll('[data-l]'),function(b){
      b.onclick=function(){
        S.ocrLang=b.getAttribute('data-l');
        lsset('ai-ocr-lang',S.ocrLang);
        paintLang()}})}

  async function ocrConsent(){
    var k='ocr-ok-'+S.ocrLang;
    if(lsget(k,'')==='1')return true;
    if(typeof askConfirm==='function'){
      var yes=await askConfirm('本机 OCR 第一次使用要下载识别引擎和语言包（约 10–15 MB，只下载一次，之后可离线用）。图片始终只在这台设备上处理，不会上传。现在开始吗？',{title:'下载本机 OCR',okText:'开始下载'});
      if(!yes)return false}
    lsset(k,'1');return true}

  function toHM(mn){return String(Math.floor(mn/60)).padStart(2,'0')+':'+String(mn%60).padStart(2,'0')}
  function fromHM(v){var x=/^(\d{1,2}):(\d{2})$/.exec(v||'');return x?+x[1]*60+(+x[2]):null}
  function ocrNote(res){
    var n=[];
    if(res.notes.indexOf('noTimes')>=0)n.push('没找到时间栏，时间是我猜的，请务必改成正确的。');
    if(res.notes.indexOf('list')>=0)n.push('这张图按“一行一节”来识别。');
    if(res.notes.indexOf('merged')>=0||res.notes.indexOf('spanned')>=0)n.push('相邻同名或跨行的课已合并成一节。');
    if(res.notes.indexOf('fewWords')>=0)n.push('图里认出的文字太少。');
    return n.join(' ')+(n.length?' ':'')}

  function ocrRow(it){
    var r=el('div','tp ai-it ocr-it'+(it.low||it.guess?' low':''));
    var lab=el('label','ocr-ck'),cb=el('input');
    cb.type='checkbox';cb.checked=!(it.low||it.guess);
    lab.setAttribute('aria-label','加入这一节');
    lab.appendChild(cb);it.cb=cb;
    var f=el('div','n ocr-f'),r1=el('div','ocr-r1'),r2=el('div','ocr-r2');
    var ds=el('select');ds.setAttribute('aria-label','星期');
    DAYS.forEach(function(d,i){var o=el('option',null,'周'+d);o.value=i;if(i===it.day)o.selected=true;ds.appendChild(o)});
    ds.onchange=function(){it.day=+ds.value};
    var ti=el('input');ti.type='time';ti.step=300;ti.value=toHM(it.s);ti.setAttribute('aria-label','开始时间');
    ti.onchange=function(){var v=fromHM(ti.value);if(v!==null)it.s=v};
    var te=el('input');te.type='time';te.step=300;te.value=toHM(it.e);te.setAttribute('aria-label','结束时间');
    te.onchange=function(){var v=fromHM(te.value);if(v!==null)it.e=v};
    var tt=el('input');tt.type='text';tt.maxLength=60;tt.value=it.t;tt.setAttribute('aria-label','课程名称');
    tt.oninput=function(){it.t=tt.value.trim()};
    var tr=el('input');tr.type='text';tr.maxLength=20;tr.value=it.room;tr.placeholder='教室';tr.setAttribute('aria-label','教室');
    tr.oninput=function(){it.room=tr.value.trim()};
    r1.appendChild(ds);r1.appendChild(ti);r1.appendChild(el('span',null,'–'));r1.appendChild(te);
    r2.appendChild(tt);r2.appendChild(tr);
    f.appendChild(r1);f.appendChild(r2);
    if(it.guess)f.appendChild(el('small','w','时间是猜的，请改成正确的'));
    else if(it.low)f.appendChild(el('small','w','识别把握较低（'+it.conf+'%），请核对'));
    r.appendChild(lab);r.appendChild(f);
    return r}

  function renderOcr(res){
    if(!list)return;
    list.innerHTML='';
    var im=el('img','ocr-thumb');im.src=thumbUrl;im.alt='你选的课表图片';
    im.onclick=function(){im.classList.toggle('big')};
    list.appendChild(im);
    if(!S.items.length){
      say(ocrNote(res)+'没识别到课程。拍得更正、更清晰些，或手动添加。');
      if(ok)ok.hidden=true;if(rw)rw.hidden=true;return}
    S.items.sort(function(a,b){return a.day-b.day||a.s-b.s});
    if(dlgEl)dlgEl.classList.add('rv');
    var back=el('button','chip as','← 重新选择图片');back.type='button';
    back.onclick=function(){
      leaveReview();list.innerHTML='';S.items=[];
      if(ok)ok.hidden=true;if(rw)rw.hidden=true;say('')};
    list.insertBefore(back,list.firstChild);
    S.items.forEach(function(it){list.appendChild(ocrRow(it))});
    if(res.unplaced&&res.unplaced.length){
      var d=el('details','ocr-un');
      d.appendChild(el('summary',null,'没有放进课表的文字（'+res.unplaced.length+'）'));
      d.appendChild(el('div','msg',res.unplaced.join(' · ')));
      list.appendChild(d)}
    if(rep)rep.checked=false;
    if(rw)rw.hidden=!FX.length;
    say('识别到 '+S.items.length+' 节课（平均把握 '+res.stats.avgConf+'%）。'+ocrNote(res)+'请对照上面的图片逐项核对，可以直接修改；把握较低的已自动取消勾选。');
    if(ok)ok.hidden=false}

  async function runOcr(f){
    if(S.busy)return;
    if(!window.OCR){say('本机 OCR 模块未加载，请刷新页面或手动添加。');return}
    if(!(await ocrConsent())){say('已取消。');return}
    busy(true,'正在准备本机 OCR…');
    try{
      var res=await OCR.recognize(f,{
        lang:S.ocrLang,
        onProgress:function(st,p){
          say(st==='lib'?'正在加载识别引擎…':st==='data'?'正在下载识别数据 '+p+'%（只下载一次）…':'正在识别 '+p+'%…')}});
      busy(false);S.ocr=res;
      S.items=res.lessons.map(function(l){
        return {day:l.day,s:l.s,e:l.e,t:l.t,room:l.room||'',teacher:l.teacher||'',low:!!l.low,guess:!!l.guessedTime,conf:l.conf}});
      if(thumbUrl)URL.revokeObjectURL(thumbUrl);
      thumbUrl=URL.createObjectURL(f);
      renderOcr(res)}
    catch(e){
      busy(false);
      say(String(e&&e.message)==='ocr-lib'
        ?'识别引擎没能加载（首次使用需要联网下载）。请检查网络，或手动添加。'
        :'本机 OCR 出错了：'+String((e&&e.message)||e).slice(0,80)+'。拍得更正、更清晰些，或手动添加。')}}

  if(img){
    img.onchange=function(){
      var f=img.files&&img.files[0];img.value='';
      if(!f||S.busy)return;
      runOcr(f)}}

  if(ok){
    ok.onclick=async function(){
      var pick=S.items.filter(function(it){return it.cb&&it.cb.checked&&!it.cb.disabled});
      if(!pick.length){say('还没有勾选任何一项');return}
      var bad=pick.filter(function(it){return !it.t||!(it.e>it.s)||it.s<0||it.e>1440});
      if(list)[].forEach.call(list.querySelectorAll('.ai-it.bad'),function(n){n.classList.remove('bad')});
      if(bad.length){
        bad.forEach(function(it){var n=it.cb&&it.cb.closest&&it.cb.closest('.ai-it');if(n)n.classList.add('bad')});
        say(bad.length+' 节课的名称或时间不对（结束要晚于开始）。请先改好，或取消勾选。');return}
      if(rep&&rep.checked&&FX.length&&!(await askConfirm('会先清空现有的 '+FX.length+' 节固定课程，确定？',{okText:'清空并替换',danger:true})))return;
      var psnap=window.Undo?Undo.snap():null;
      if(rep&&rep.checked)FX=[];
      pick.forEach(function(it){FX.push({id:uid(),day:it.day,s:it.s,e:it.e,t:it.t,room:it.room,teacher:it.teacher,type:'课',wk:null,c:subjCol(it.t)})});
      fxSave();rFx();draw();
      if(window.Undo)Undo.toast('已加入 '+pick.length+' 节课',psnap);
      else if(window.showToast)showToast('已加入 '+pick.length+' 节课');
      close()}}

  paintLang();
  window.openPhotoImport=openPhotoImport;
  window.openAI=openPhotoImport;
})();
