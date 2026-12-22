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
