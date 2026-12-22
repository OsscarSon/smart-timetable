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
