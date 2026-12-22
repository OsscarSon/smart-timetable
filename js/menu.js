// ≡ 左侧精简抽屉菜单 + 设置页二级导航（index → 二级页）
(function () {
  var dw = document.getElementById('dwr'),
      mk = document.getElementById('dwm'),
      se = document.getElementById('v-se'),
      idx = document.getElementById('seidx'),
      seh = document.getElementById('seh'),
      bk = document.getElementById('sebk'),
      curSec = '';
  var X = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';

  var SECS = [
    ['look', '🎨', '外观与显示', '主题色、深色、日历、视图密度'],
    ['tt', '🏫', '课表与课程', '多个课表、节次、课程、拍照导入'],
    ['hol', '🎌', '假期', '放假期间自动跳过安排'],
    ['notify', '🔔', '通知与提醒', '课前 / 任务提醒、提示方式、手机权限'],
    ['cloud', '☁️', '账号与同步', '多设备同步、附件'],
    ['data', '💾', '数据：分享与备份', '链接 / .ics 分享、导出 / 导入备份']
  ];

  function loc(zh, en, ms) {
    return ({ zh: zh, en: en, ms: ms })[window.LANG || 'zh'] || zh;
  }

  // ---- 设置：分类列表 → 二级页 ----
  function buildIdx() {
    if (!idx) return;
    idx.innerHTML = '';
    SECS.forEach(function (s) {
      var b = el('button', 'mrow'), d = el('div');
      b.type = 'button';
      b.setAttribute('aria-label', s[2]);
      d.appendChild(el('b', null, s[2]));
      d.appendChild(el('small', null, s[3]));
      b.appendChild(el('span', null, s[1]));
      b.appendChild(d);
      b.appendChild(el('i', null, '›'));
      b.onclick = function () { setSec(s[0]); window.scrollTo(0, 0); };
      idx.appendChild(b);
    });
  }

  function setSec(sec) {
    if (!se) return;
    curSec = sec || '';
    var title = '⚙️ 设置';
    se.classList.toggle('one', !!curSec);
    if (idx) idx.hidden = !!curSec;
    [].forEach.call(se.querySelectorAll('.sec'), function (d) {
      var on = d.getAttribute('data-sec') === curSec;
      d.classList.toggle('cur', on);
      if (on) title = d.getAttribute('data-t') || title;
    });
    if (seh) seh.textContent = title;
    if (bk) {
      bk.hidden = !curSec;
      bk.textContent = '‹ 返回设置';
    }
  }

  buildIdx();
  setSec('');

  var via = false;
  var _sv = showView;
  showView = function (v) {
    _sv(v);
    if (v === 'se' && !via) setSec('');
  };

  function openSet(sec) {
    closeMenu();
    via = true;
    showView('se');
    via = false;
    setSec(sec);
  }

  if (bk) {
    bk.onclick = function () {
      setSec('');
      window.scrollTo(0, 0);
    };
  }

  // ---- 左侧抽屉菜单 ----
  function addGroup(box, title, items) {
    if (!items.length) return;
    box.appendChild(el('div', 'grp-t', title));
    var gb = el('div', 'dw-g');
    items.forEach(function (it) {
      var b = el('button', 'dw-r'), i = el('i', null, it[0]), d = el('div');
      b.type = 'button';
      d.appendChild(el('b', null, it[1]));
      if (it[2]) d.appendChild(el('small', null, it[2]));
      b.appendChild(i);
      b.appendChild(d);
      b.appendChild(el('em', 'dw-ch', '›'));
      b.onclick = it[3];
      gb.appendChild(b);
    });
    box.appendChild(gb);
  }

  function build() {
    if (!dw) return;
    dw.innerHTML = '';

    var top = el('div', 'dw-top');
    var h = el('h2', null, loc('Mochi 时间表', 'Mochi Timetable', 'Jadual Mochi') + ' v' + (window.MOCHI_VERSION || '?'));
    var x = el('button', 'ed-x');
    x.type = 'button';
    x.innerHTML = X;
    x.setAttribute('aria-label', loc('关闭菜单', 'Close menu', 'Tutup menu'));
    x.onclick = closeMenu;
    top.appendChild(h);
    top.appendChild(x);
    dw.appendChild(top);

    addGroup(dw, loc('快捷工具', 'Quick tools', 'Alat pantas'), [
      ['✨', loc('AI 助手', 'AI assistant', 'Pembantu AI'), loc('一句话添加 · 拍照导入 · 整周重排', 'Quick add · Photo import · Weekly plan', 'Tambah pantas · Import foto · Susun minggu'), function () { closeMenu(); if (window.openAI) openAI('quick'); }],
      ['🔍', loc('搜索', 'Search', 'Carian'), loc('课程、活动、任务、提醒', 'Classes, events, tasks, reminders', 'Kelas, acara, tugasan, peringatan'), function () { closeMenu(); if (typeof openSearch === 'function') openSearch(); }],
      ['🏫', loc('管理固定课表', 'Manage fixed timetable', 'Urus jadual tetap'), loc('节次、课程、多个课表', 'Periods, courses, timetables', 'Waktu, kelas, jadual'), function () { openSet('tt'); }],
      ['🖼️', loc('导出本周课表图片', 'Export week as image', 'Eksport imej minggu'), loc('生成 PNG 图片保存或分享', 'Save or share a PNG image', 'Simpan atau kongsi imej PNG'), function () { closeMenu(); if (window.exportWeekPng) exportWeekPng(); }]
    ]);

    var dataItems = [
      ['📤', loc('分享与备份', 'Share & backup', 'Kongsi & sandaran'), loc('链接、二维码、.ics、备份', 'Link, QR, .ics, JSON backup', 'Pautan, QR, .ics, sandaran JSON'), function () { openSet('data'); }],
      ['ℹ️', loc('关于 Mochi', 'About Mochi', 'Tentang Mochi'), loc('版本信息与隐私说明', 'Version & privacy info', 'Info versi & privasi'), function () { closeMenu(); if (window.openAbout) openAbout(); }]
    ];
    if (window.INSTALL_MENU && typeof window.openInstall === 'function') {
      dataItems.push([
        '⬇️',
        loc('安装成 App', 'Install as an app', 'Pasang sebagai app'),
        loc('添加到主屏幕，离线也能打开', 'Add to home screen, works offline', 'Tambah ke skrin utama, guna luar talian'),
        function () { closeMenu(); window.openInstall(); }
      ]);
    }
    addGroup(dw, loc('数据与关于', 'Data & about', 'Data & tentang'), dataItems);

    // 底部紧凑栏：语言 + 深色/浅色切换
    var bot = el('div', 'dw-g dw-bot');
    var langNames = window.LANG_NAMES || { zh: '中文', en: 'English', ms: 'Bahasa Melayu' };
    var lb = el('button', 'dw-r');
    lb.type = 'button';
    var ld = el('div');
    ld.appendChild(el('b', null, loc('语言', 'Language', 'Bahasa')));
    ld.appendChild(el('small', null, langNames[window.LANG || 'en'] || ''));
    lb.appendChild(el('i', null, '🌐'));
    lb.appendChild(ld);
    lb.appendChild(el('em', 'dw-ch', '›'));
    lb.onclick = function () { if (window.openLangPicker) openLangPicker(); };
    bot.appendChild(lb);

    var dark = typeof isDark === 'function' ? isDark() : false;
    var tb = el('button', 'dw-r');
    tb.type = 'button';
    var td = el('div');
    td.appendChild(el('b', null, dark ? loc('切换到亮色模式', 'Switch to light mode', 'Tukar ke mod cerah') : loc('切换到暗色模式', 'Switch to dark mode', 'Tukar ke mod gelap')));
    td.appendChild(el('small', null, dark ? loc('当前：暗色', 'Current: Dark', 'Semasa: Gelap') : loc('当前：亮色', 'Current: Light', 'Semasa: Cerah')));
    tb.appendChild(el('i', null, dark ? '☀️' : '🌙'));
    tb.appendChild(td);
    tb.appendChild(el('em', 'dw-ch', '›'));
    tb.onclick = function () {
      if (typeof SET !== 'undefined') {
        SET.theme = dark ? 'light' : 'dark';
        if (typeof saveSet === 'function') saveSet();
        if (typeof applyTheme === 'function') applyTheme();
      }
      build();
      if (window.applyIcons) applyIcons(dw);
    };
    bot.appendChild(tb);
    dw.appendChild(bot);

    var ft = el('div', 'dw-ft', 'Mochi Timetable · v' + (window.MOCHI_VERSION || '?'));
    if (window.mochiCreatorLink) {
      var by = el('div', 'dw-by');
      by.appendChild(window.mochiCreatorLink());
      ft.appendChild(by);
    }
    dw.appendChild(ft);
  }

  function openMenu() {
    if (!dw || !mk) return;
    build();
    if (window.applyIcons) applyIcons(dw);
    dw.classList.add('show');
    mk.classList.add('show');
    dw.setAttribute('aria-hidden', 'false');
  }
  function closeMenu() {
    if (!dw || !mk) return;
    dw.classList.remove('show');
    mk.classList.remove('show');
    dw.setAttribute('aria-hidden', 'true');
  }

  window.openMenu = openMenu;
  window.closeMenu = closeMenu;
  if (mk) mk.onclick = closeMenu;
  var burger = document.getElementById('burger');
  if (burger) burger.onclick = openMenu;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  var sx = null, sy = 0;
  document.addEventListener('touchstart', function (e) {
    var t = e.touches[0];
    sx = t.clientX;
    sy = t.clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (sx == null || !dw) return;
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
    if (dy < 40) {
      if (dx > 70 && sx < 24 && !dw.classList.contains('show')) openMenu();
      else if (dx < -70 && dw.classList.contains('show')) closeMenu();
    }
    sx = null;
  }, { passive: true });
})();
