// ≡ 菜单 →「关于 Mochi」：简洁的版本、隐私与开源说明弹窗
(function () {
  var L = window.LANG || 'zh', I = L === 'zh' ? 0 : L === 'ms' ? 2 : 1;
  function t(a) { return a[I]; }
  var T = {
    menu: ['关于 Mochi', 'About Mochi', 'Tentang Mochi'],
    menuSub: ['版本信息与隐私说明', 'Version & privacy info', 'Info versi & privasi'],
    h: ['Mochi 时间表', 'Mochi Timetable', 'Jadual Mochi'],
    ver: ['版本', 'Version', 'Versi'],
    intro: [
      '简洁高效的个人课表、任务与日程工具。支持日 / 周 / 月视图、固定课表、重复活动、AI 辅助排程与图片导出。',
      'A clean timetable, task and schedule app with day / week / month views, recurring events, AI assistance and PNG export.',
      'Aplikasi jadual, tugasan dan perancangan masa yang ringkas dengan paparan hari / minggu / bulan, acara berulang, bantuan AI dan eksport PNG.'
    ],
    privTitle: ['隐私与离线', 'Privacy & offline', 'Privasi & luar talian'],
    priv: [
      '所有课表与任务默认只保存在你的设备上，无需登录即可离线使用。仅在你主动开启账号与同步或使用云端 AI 时，相关数据才会发送到云端。',
      'Your schedule and tasks stay on your device by default and work offline without an account. Data is only sent online when you sign in to sync or use cloud AI.',
      'Jadual dan tugasan disimpan pada peranti secara lalai dan berfungsi luar talian tanpa akaun. Data hanya dihantar apabila anda log masuk untuk segerak atau guna AI awan.'
    ],
    src: ['GitHub 源码', 'Source on GitHub', 'Kod sumber di GitHub'],
    close: ['关闭', 'Close', 'Tutup']
  };
  var m = null;
  function build() {
    m = el('div', 'mask');
    m.id = 'mask11';
    m.onclick = function () { m.classList.remove('show'); };
    var d = el('div', 'dlg ab');
    d.onclick = function (e) { e.stopPropagation(); };

    var top = el('div', 'lgp-top');
    var h2 = el('h2', null, t(T.h));
    var bx = el('button', 'ed-x');
    bx.type = 'button';
    bx.setAttribute('aria-label', t(T.close));
    bx.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
    bx.onclick = function () { m.classList.remove('show'); };
    top.appendChild(h2);
    top.appendChild(bx);
    d.appendChild(top);

    d.appendChild(el('div', 'msg', t(T.ver) + '：v' + (window.MOCHI_VERSION || '?')));
    d.appendChild(el('div', 'msg ink', t(T.intro)));
    d.appendChild(el('h3', 'hs', t(T.privTitle)));
    d.appendChild(el('div', 'msg', t(T.priv)));

    var row = el('div', 'row wrap');
    var gh = el('a', 'chip', t(T.src));
    gh.href = 'https://github.com/OsscarSon/smart-timetable';
    gh.target = '_blank';
    gh.rel = 'noopener noreferrer';
    row.appendChild(gh);
    if (window.mochiCreatorLink) row.appendChild(window.mochiCreatorLink());
    d.appendChild(row);

    var ac = el('div', 'acts'), x = el('button', null, t(T.close));
    x.type = 'button';
    x.setAttribute('aria-label', t(T.close));
    x.onclick = function () { m.classList.remove('show'); };
    ac.appendChild(x);
    d.appendChild(ac);
    m.appendChild(d);
    document.body.appendChild(m);
  }
  window.openAbout = function () {
    if (!m) build();
    m.classList.add('show');
  };
  window.ABOUT_MENU = [t(T.menu), t(T.menuSub)];
})();
