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
