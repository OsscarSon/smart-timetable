// 统计：任务完成情况 + 可切换周的每天安排时长（Chart.js）
var CHS = {}, statW = thisW;

function statWeekLabel(w) {
  if (w === thisW) return tr('本周');
  if (w === thisW - 1) return tr('上周');
  if (w === thisW + 1) return tr('下周');
  var a = dnDate(wsDn(w)), b = dnDate(wsDn(w) + 6);
  return a.m + '/' + a.d + '–' + b.m + '/' + b.d;
}

function statHoursOf(w, wd) {
  var min = 0;
  var add = function (x) {
    if (!x || x.allDay || x.sp || x.day !== wd) return;
    var dur = (x.e - x.s);
    if (dur > 0) min += dur;
  };
  ((w === curW ? data : WK[w]) || []).forEach(add);
  (typeof rpBlocks === 'function' ? rpBlocks(w) : []).forEach(add);
  (typeof fxBlocks === 'function' ? fxBlocks(w) : []).forEach(add);
  return Math.round((min / 60) * 10) / 10;
}

function drawStats() {
  var sum = document.getElementById('stsum'),
      msg = document.getElementById('stmsg'),
      stwt = document.getElementById('stwt'),
      hwbox = document.getElementById('sthwbox'),
      t = isoOf(todayDn),
      done = 0, over = 0, todo = 0;

  if (stwt) stwt.textContent = statWeekLabel(statW);
  (typeof HW !== 'undefined' ? HW : []).forEach(function (h) {
    if (h.done) done++;
    else if (h.due && h.due < t) over++;
    else todo++;
  });

  var vd = visDays(),
      hrs = vd.map(function (wd) { return statHoursOf(statW, wd); }),
      tot = Math.round(hrs.reduce(function (a, b) { return a + b; }, 0) * 10) / 10,
      all = done + over + todo;

  if (hwbox) hwbox.hidden = !all;

  if (sum) {
    sum.textContent = all
      ? '任务共 ' + all + ' 项：完成 ' + done + '（' + Math.round(done / all * 100) + '%）' + (over ? '，逾期 ' + over : '') + '。' + statWeekLabel(statW) + '共安排 ' + tot + ' 小时。'
      : '还没有任务记录。' + statWeekLabel(statW) + '共安排 ' + tot + ' 小时。';
  }

  if (typeof Chart !== 'function') {
    if (msg) msg.textContent = 'Chart.js 没加载到，图表暂时显示不了。';
    return;
  }
  if (msg) msg.textContent = '统计范围为' + statWeekLabel(statW) + '（含固定课程和重复活动，不含全天事件）。';

  try { Chart.defaults.font.family = getComputedStyle(document.body).fontFamily; } catch (e) {}
  function cv(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  var ink = cv('--ink'), line = cv('--line');

  ['ch1', 'ch2'].forEach(function (k) {
    if (CHS[k]) { CHS[k].destroy(); CHS[k] = null; }
  });

  if (all > 0) {
    var c1 = document.getElementById('ch1');
    if (c1) {
      CHS.ch1 = new Chart(c1, {
        type: 'doughnut',
        data: {
          labels: ['已完成', '待办', '已逾期'].map(tr),
          datasets: [{ data: [done, todo, over], backgroundColor: [cv('--mint'), cv('--sky'), cv('--pri3')], borderWidth: 0 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { color: ink } } }
        }
      });
    }
  }

  var maxHr = hrs.length ? Math.max.apply(null, hrs) : 0;
  var c2 = document.getElementById('ch2');
  if (c2) {
    CHS.ch2 = new Chart(c2, {
      type: 'bar',
      data: {
        labels: vd.map(function (wd) { return tr('周' + DAYS[wd]); }),
        datasets: [{ data: hrs, backgroundColor: cv('--pri2'), borderRadius: 8 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) { return ctx.parsed.y + ' ' + tr('小时'); }
            }
          }
        },
        scales: {
          x: { ticks: { color: ink }, grid: { display: false } },
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(2, Math.ceil(maxHr)),
            ticks: { color: ink },
            grid: { color: line }
          }
        }
      }
    });
  }
}

(function () {
  var p = document.getElementById('stwp'), n = document.getElementById('stwn');
  if (p) p.onclick = function () { statW--; drawStats(); };
  if (n) n.onclick = function () { statW++; drawStats(); };
})();
