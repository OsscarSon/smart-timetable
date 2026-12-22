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
