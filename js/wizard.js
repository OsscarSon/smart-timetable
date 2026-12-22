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
