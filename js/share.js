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
