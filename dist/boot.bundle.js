/* === js/hook.js === */
// 必须最先加载：监听 localStorage 里 mochi-* 的写入。云同步、手机通知都靠它，其他文件不用改。
(function () {
  var ls = [], _s = Storage.prototype.setItem, _r = Storage.prototype.removeItem;
  function fire(k, del) {
    k = String(k);
    if (k.indexOf('mochi-') !== 0) return;
    ls.forEach(function (f) { try { f(k, del); } catch (e) {} });
  }
  Storage.prototype.setItem = function (k, v) {
    _s.call(this, k, v);
    if (this === window.localStorage) fire(k, false);
  };
  Storage.prototype.removeItem = function (k) {
    _r.call(this, k);
    if (this === window.localStorage) fire(k, true);
  };
  // raw：绕过监听直接读写（云端数据写回本机时用，避免又被当成“本机修改”）
  window.MOCHI_HOOK = {
    on: function (f) { ls.push(f); },
    raw: {
      set: function (k, v) { _s.call(localStorage, k, v); },
      del: function (k) { _r.call(localStorage, k); }
    }
  };
})();

;
/* === js/version.js === */
// 版本号的唯一来源。菜单底部、常见问题、评分统计都读 window.MOCHI_VERSION，不要在别处再写死版本号。
// 发新版时要同步三处：这里、package.json 的 version、sw.js 的 VER（mochi-v9-0-0）；`npm run check` 会检查它们是否一致。
// 打包 Android 时还要手动改 android/app/build.gradle 的 versionName / versionCode（Capacitor 不会读 package.json）。
window.MOCHI_VERSION = '10.1.1';
// 作者 Instagram：菜单底部（menu.js）和常见问题页底部都用这个函数生成链接，要改链接只改这里。
window.MOCHI_IG = 'https://www.instagram.com/stz_0506/';
window.mochiCreatorLink = function () {
  var l = window.LANG || 'en', a = document.createElement('a');
  a.href = window.MOCHI_IG; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'mochi-by';
  a.textContent = ({ zh: '作者 Instagram：@stz_0506', en: 'Created by @stz_0506 on Instagram', ms: 'Dicipta oleh @stz_0506 di Instagram' })[l] || 'Created by @stz_0506 on Instagram';
  return a;
};

;
/* === js/install.js === */
// 📲 安装成 App（PWA）：Android / 电脑 Chrome 一键安装；iPhone 没有一键安装，给出“添加到主屏幕”的步骤。
// 入口：顶栏右上角的 📲 圆形图标按钮 + ≡ 菜单里的「安装成 App」。已经装好（独立窗口打开）就都不显示。
(function(){
  var L=window.LANG||'en',I=L==='zh'?0:L==='ms'?2:1;
  var T={
    menu:[['安装成 App','Install as an app','Pasang sebagai app'],['添加到主屏幕，像 App 一样打开、离线也能用','Add to your home screen — opens like an app, works offline','Tambah ke skrin utama — buka seperti app, boleh guna luar talian']],
    bar:['把 Mochi 装到主屏幕','Put Mochi on your home screen','Letak Mochi di skrin utama'],
    go:['安装','Install','Pasang'],
    h:['📲 安装 Mochi','📲 Install Mochi','📲 Pasang Mochi'],
    ios:[['在 Safari 里打开这个网页（不是微信 / 其他 App 内置的浏览器）','Open this page in Safari (not inside another app’s browser)','Buka halaman ini dalam Safari (bukan pelayar dalam app lain)'],['点底部的「分享」按钮（方框加向上箭头）','Tap the Share button (square with an up arrow)','Ketik butang Kongsi (petak dengan anak panah ke atas)'],['往下滑，选「添加到主屏幕」，再点「添加」','Scroll down, choose “Add to Home Screen”, then Add','Tatal ke bawah, pilih “Add to Home Screen”, kemudian Add']],
    and:[['用 Chrome 打开这个网页','Open this page in Chrome','Buka halaman ini dalam Chrome'],['点右上角「⋮」菜单','Tap the ⋮ menu at the top right','Ketik menu ⋮ di penjuru kanan atas'],['选「安装应用」或「添加到主屏幕」','Choose “Install app” or “Add to Home screen”','Pilih “Install app” atau “Add to Home screen”']],
    ok:['好的','Got it','Faham'],
    done:['已安装！可以在主屏幕找到 Mochi 🐱','Installed! Find Mochi on your home screen 🐱','Siap! Cari Mochi di skrin utama 🐱']
  };
  function t(a){return a[I]}
  var standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
  if(standalone)return;
  var ua=navigator.userAgent||'',IOS=/iphone|ipad|ipod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  var dp=null,m=null;
  function mk(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
  function hideBtn(){var b=document.getElementById('instb');if(b)b.remove()}
  function help(){
    if(!m){
      m=mk('div','mask');m.onclick=function(){m.classList.remove('show')};
      var d=mk('div','dlg');d.onclick=function(e){e.stopPropagation()};
      d.appendChild(mk('h2',null,t(T.h)));
      var ol=mk('ol','inst-s');(IOS?T.ios:T.and).forEach(function(s){ol.appendChild(mk('li',null,t(s)))});d.appendChild(ol);
      var a=mk('div','acts'),b=mk('button','ok',t(T.ok));b.onclick=function(){m.classList.remove('show')};a.appendChild(b);d.appendChild(a);
      m.appendChild(d);document.body.appendChild(m)}
    m.classList.add('show')}
  window.openInstall=async function(){
    if(dp){var p=dp;dp=null;try{p.prompt();var c=await p.userChoice;if(c&&c.outcome==='accepted'&&window.showToast)showToast(t(T.done))}catch(e){help()}return}
    help()};
  window.INSTALL_MENU=['⬇️',t(T.menu[0]),t(T.menu[1]),function(){if(window.closeMenu)closeMenu();openInstall()}];
  window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();dp=e});
  window.addEventListener('appinstalled',function(){dp=null;hideBtn();window.INSTALL_MENU=null});
  var tip={zh:'安装成 App',ms:'Pasang sebagai app'};
  function addBtn(){
    var top=document.getElementById('top'),sr=document.getElementById('srchb');
    if(!top||document.getElementById('instb'))return;
    var b=mk('button','ibtn',null);b.id='instb';b.setAttribute('aria-label',tip[L]||'Install as an app');b.title=tip[L]||'Install as an app';
    b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>';   // Lucide download
    b.onclick=function(){openInstall()};top.insertBefore(b,sr||null)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addBtn);else addBtn();
})();

;
/* === js/lang-ui.js === */
// 翻译字典 1/2：页面（index.html）和菜单、设置、向导里的文字。格式：L(中文原文, 英文, 马来文)
(function(){var A=(window.I18N=window.I18N||[]);function L(z,e,m){A.push([z,e,m])}
L("Mochi 时间表","Mochi Timetable","Jadual Mochi");
L("使用 Google 继续","Continue with Google","Teruskan dengan Google");
L("或用邮箱","or use email","atau guna e-mel");
L("开源库加载状态","Open-source library status","Status pustaka sumber terbuka");
L("正在跳转到 Google…","Redirecting to Google…","Mengubah hala ke Google…");
L("Google 登录还没在后台开启（站长要先在 Supabase 里打开 Google 登录）","Google sign-in isn't enabled yet (the site owner must turn it on in Supabase)","Log masuk Google belum diaktifkan (pemilik tapak perlu aktifkannya dalam Supabase)");
L("✗ = 没加载到，对应功能自动退回基础版","✗ = didn't load; that feature falls back to the basic version","✗ = tidak dimuatkan; ciri itu kembali ke versi asas");
L("智能（推荐）","Smart (recommended)","Pintar (disyorkan)");
L("云端优先","Cloud first","Awan dahulu");
L("全部优先本机","On-device first","Pada peranti dahulu");
L("🧠 AI 来源（只对这台设备生效）","🧠 AI source (this device only)","🧠 Sumber AI (peranti ini sahaja)");
L("（可选）粘贴你自己的 Gemini API key","(Optional) Paste your own Gemini API key","(Pilihan) Tampal kunci API Gemini anda sendiri");
L("💡 建议填你自己的 Gemini key：这样不受作者额度影响，也不需要登录。留空也能用，只是会走作者后端的 key（额度有限，用完当天就不能用了）。","💡 We recommend adding your own Gemini key: it isn't affected by the author's quota and needs no sign-in. Leaving it empty still works, but requests use the author's backend key (limited quota — once it's used up, AI stops working for the day).","💡 Disyorkan: masukkan kunci Gemini anda sendiri — tidak terjejas oleh kuota penulis dan tidak perlu log masuk. Dibiarkan kosong pun boleh, tetapi permintaan guna kunci bahagian belakang penulis (kuota terhad — jika habis, AI tidak berfungsi untuk hari itu).");
L("智能：一句话添加用本机 AI，整周重排用云端。本机 AI = Chrome 内置 Gemini Nano、WebLLM 小模型，电脑上还可以用 Ollama（免额度，数据不出设备；WebLLM 首次要下载约 1GB）。拍照识别默认走云端，也可以在「拍照」里改用本机 OCR（免费，图片不上传）。也可以填自己的 Gemini API key（aistudio.google.com/apikey 免费申请）。","Smart: one-line add uses on-device AI, full-week rescheduling uses the cloud. On-device AI = Chrome's built-in Gemini Nano or the small WebLLM model, plus Ollama on a computer (no quota, data stays on the device; WebLLM downloads about 1 GB the first time). Photo import uses the cloud by default; in the Photo tab you can switch to on-device OCR (free, the photo never leaves your device). You can also add your own Gemini API key (free at aistudio.google.com/apikey).","Pintar: tambah satu ayat guna AI pada peranti, susun semula seminggu guna awan. AI pada peranti = Gemini Nano terbina dalam Chrome atau model kecil WebLLM, dan Ollama pada komputer (tiada kuota, data kekal pada peranti; WebLLM memuat turun kira-kira 1 GB kali pertama). Import foto guna awan secara lalai; dalam tab Foto anda boleh tukar kepada OCR pada peranti (percuma, foto tidak keluar dari peranti). Anda juga boleh masukkan kunci API Gemini sendiri (percuma di aistudio.google.com/apikey).");
L("✓ 已设置自己的 key：AI 请求会用它，不占站长额度，也不需要登录。key 只存在这台设备，不会同步；它会经过本站的后端转发给 Google，不会被保存。","✓ Your own key is set: AI requests use it, so they don't use the author's quota and don't need sign-in. The key stays on this device only and is never synced; it's relayed to Google through this site's backend and not stored.","✓ Kunci anda sendiri telah ditetapkan: permintaan AI menggunakannya, jadi tidak guna kuota penulis dan tidak perlu log masuk. Kunci hanya disimpan pada peranti ini dan tidak disegerakkan; ia dihantar ke Google melalui bahagian belakang tapak ini dan tidak disimpan.");
L("自动下载本机模型（Wi-Fi 下，后台进行）","Auto-download on-device model (on Wi-Fi, in the background)","Muat turun model pada peranti secara automatik (guna Wi-Fi, di latar belakang)");
L("📲 手机日历（只有手机 App）","📲 Phone calendar (phone app only)","📲 Kalendar telefon (app telefon sahaja)");
L("📤 写入手机日历（未来 4 周）","📤 Write to phone calendar (next 4 weeks)","📤 Tulis ke kalendar telefon (4 minggu akan datang)");
L("📥 从手机日历导入","📥 Import from phone calendar","📥 Import dari kalendar telefon");
L("🗑️ 删掉写入过的","🗑️ Remove what Mochi wrote","🗑️ Buang yang ditulis Mochi");
L("写入 = 把未来 4 周的课程和活动放进手机的系统日历（Google 日历等）；再写一次会先删掉上次写入的，不会重复。导入 = 把系统日历里未来 4 周的非全天事件加成 Mochi 的活动。","Write = put the next 4 weeks of lessons and activities into the phone's calendar (Google Calendar etc.); writing again first removes what was written last time, so nothing is duplicated. Import = add non-all-day events from the phone's calendar (next 4 weeks) to Mochi as activities.","Tulis = letak pelajaran dan aktiviti 4 minggu akan datang ke kalendar telefon (Google Calendar dll.); tulis lagi akan buang yang ditulis sebelum ini, jadi tiada pendua. Import = tambah acara bukan sepanjang hari dari kalendar telefon (4 minggu akan datang) ke Mochi sebagai aktiviti.");
L("打开菜单","Open menu","Buka menu");
L("你好","Hello","Hai");
L("点一下可以跳到某一天","Tap to jump to a date","Ketik untuk lompat ke tarikh");
L("🗓️ 本周","🗓️ This week","🗓️ Minggu ini");
L("切换课表","Switch timetable","Tukar jadual");
L("视图","View","Paparan");
L("上一周","Previous week","Minggu lepas");
L("今天","Today","Hari ini");
L("下一周","Next week","Minggu depan");
L("复制→下周","Copy → next week","Salin → minggu depan");
L("清空","Clear","Kosongkan");
L("AI 添加","Add with AI","Tambah dengan AI");
L("添加安排","Add event","Tambah acara");
L("📝 作业与任务","📝 Homework & tasks","📝 Kerja rumah & tugasan");
L("🔍 搜索标题、科目、备注","🔍 Search title, subject, notes","🔍 Cari tajuk, subjek, nota");
L("＋ 新作业","＋ New homework","＋ Kerja rumah baharu");
L("📚 学习计划","📚 Study plan","📚 Pelan belajar");
L("🔁 复习（上午）","🔁 Review (morning)","🔁 Ulang kaji (pagi)");
L("✏️ 做题（下午）","✏️ Practice (afternoon)","✏️ Latihan (petang)");
L("👀 预习（晚上）","👀 Preview (evening)","👀 Pratonton (malam)");
L("新增科目，如：历史","New subject, e.g. History","Subjek baharu, cth: Sejarah");
L("+科目","+ Subject","+ Subjek");
L("加入章节，如：函数与导数","Add a topic, e.g. Functions","Tambah topik, cth: Fungsi");
L("加入","Add","Tambah");
L("🪄 一键排进本周课表","🪄 Schedule into this week","🪄 Susun ke minggu ini");
L("先选科目，再加入要学的章节～","Pick a subject, then add the topics to study~","Pilih subjek, kemudian tambah topik untuk dipelajari~");
L("✅ 本周学习清单","✅ This week’s study list","✅ Senarai belajar minggu ini");
L("🏃 运动计划","🏃 Sports plan","🏃 Pelan sukan");
L("喜欢的运动，如：长跑 / 游泳 / 羽毛球","A sport you like, e.g. running / swimming / badminton","Sukan kegemaran, cth: larian / renang / badminton");
L("🏃 填入长跑示例","🏃 Fill in a running example","🏃 Isi contoh larian");
L("🪄 排进本周课表（学习优先）","🪄 Schedule into this week (study first)","🪄 Susun ke minggu ini (belajar dahulu)");
L("写下现在的成绩和目标，我会排针对性的训练～","Write your current result and goal, and I’ll plan targeted training~","Tulis keputusan semasa dan sasaran anda, saya akan susun latihan yang sesuai~");
L("✅ 本周训练清单","✅ This week’s training list","✅ Senarai latihan minggu ini");
L("⚙️ 设置","⚙️ Settings","⚙️ Tetapan");
L("外观与日历","Appearance & calendar","Rupa & kalendar");
L("🎨 外观","🎨 Appearance","🎨 Rupa");
L("📅 日历","📅 Calendar","📅 Kalendar");
L("一周从哪天开始","Week starts on","Minggu bermula pada");
L("隐藏周末","Hide weekends","Sembunyikan hujung minggu");
L("课表只显示周一到周五","The timetable shows Monday to Friday only","Jadual hanya memaparkan Isnin hingga Jumaat");
L("24 小时制","24-hour clock","Jam 24 jam");
L("关闭后显示 8am / 2pm","When off, shows 8am / 2pm","Jika dimatikan, dipaparkan 8am / 2pm");
L("我的课表","My timetables","Jadual saya");
L("🗂️ 我的课表","🗂️ My timetables","🗂️ Jadual saya");
L("＋ 新建课表","＋ New timetable","＋ Jadual baharu");
L("🪄 重新运行向导","🪄 Re-run the setup guide","🪄 Jalankan semula panduan");
L("例如：学校、运动、备考各一个。当前课表：","E.g. one each for school, sports and exam prep. Current timetable: ","Cth: satu untuk sekolah, sukan dan persediaan peperiksaan. Jadual semasa: ");
L("。每个课表的安排、固定课、重复活动、作业都是分开的。",". Each timetable keeps its own events, fixed classes, repeating events and homework.",". Setiap jadual mempunyai acara, kelas tetap, acara berulang dan kerja rumah yang berasingan.");
L("固定课表","Fixed classes","Kelas tetap");
L("🏫 固定课表（每周重复，不会被排进别的活动）","🏫 Fixed classes (repeat weekly; nothing else gets scheduled over them)","🏫 Kelas tetap (berulang setiap minggu; tiada acara lain disusun di atasnya)");
L("启用固定课表","Enable fixed classes","Aktifkan kelas tetap");
L("放假时可以先关掉","Turn this off during holidays if you like","Boleh dimatikan semasa cuti");
L("⏱ 节次时间","⏱ Period times","⏱ Masa waktu kelas");
L("首节开始","First period starts","Waktu pertama bermula");
L("每节(分)","Period (min)","Waktu (min)");
L("课间(分)","Break (min)","Rehat (min)");
L("共几节","Periods","Bil. waktu");
L("⚙ 按上面的数字生成","⚙ Generate from the numbers above","⚙ Jana daripada nombor di atas");
L("＋ 加一节","＋ Add a period","＋ Tambah waktu");
L("📖 课程","📖 Classes","📖 Kelas");
L("＋ 加一节课","＋ Add a class","＋ Tambah kelas");
L("📷 拍照导入课表","📷 Import timetable from a photo","📷 Import jadual daripada foto");
L("假期","Holidays","Cuti");
L("🎌 假期","🎌 Holidays","🎌 Cuti");
L("名称，如：学期假","Name, e.g. Term break","Nama, cth: Cuti penggal");
L("＋ 加入假期（结束日期可留空 = 只放一天）","＋ Add holiday (leave the end date empty = one day)","＋ Tambah cuti (kosongkan tarikh tamat = satu hari)");
L("假期里隐藏固定课表","Hide fixed classes during holidays","Sembunyikan kelas tetap semasa cuti");
L("放假期间课表不显示课程，也不发上课提醒","No classes are shown and no class reminders are sent during holidays","Tiada kelas dipaparkan dan tiada peringatan kelas semasa cuti");
L("账号与云同步","Account & cloud sync","Akaun & segerak awan");
L("☁️ 账号与云同步","☁️ Account & cloud sync","☁️ Akaun & segerak awan");
L("分享与导出","Share & export","Kongsi & eksport");
L("📤 分享与导出","📤 Share & export","📤 Kongsi & eksport");
L("🔗 分享课表","🔗 Share timetable","🔗 Kongsi jadual");
L("📅 导出日历 (.ics)","📅 Export calendar (.ics)","📅 Eksport kalendar (.ics)");
L("分享 = 把当前课表的固定课程压成一个链接 / 二维码，朋友打开就能导入为新课表。.ics 可导入 Google / Apple 日历。","Sharing turns this timetable’s fixed classes into a link / QR code; a friend who opens it can import it as a new timetable. .ics files can be imported into Google / Apple Calendar.","Kongsi menukar kelas tetap jadual ini kepada pautan / kod QR; rakan yang membukanya boleh mengimportnya sebagai jadual baharu. Fail .ics boleh diimport ke Kalendar Google / Apple.");
L("备份","Backup","Sandaran");
L("💾 备份","💾 Backup","💾 Sandaran");
L("导出备份","Export backup","Eksport sandaran");
L("导入备份","Import backup","Import sandaran");
L("换手机或清缓存前，先导出备份文件。","Export a backup before changing phones or clearing the cache.","Eksport sandaran sebelum menukar telefon atau mengosongkan cache.");
L("⏰ 提醒","⏰ Reminders","⏰ Peringatan");
L("📌 今天的安排","📌 Today’s schedule","📌 Jadual hari ini");
L("🔔 我的提醒","🔔 My reminders","🔔 Peringatan saya");
L("＋ 加一条提醒","＋ Add a reminder","＋ Tambah peringatan");
L("🔔 开启通知","🔔 Turn on notifications","🔔 Hidupkan notifikasi");
L("勾选 = 完成。网页要开着才会提醒；真正的后台推送之后再做 🐱","Tick = done. The page must be open to remind you; true background push comes later 🐱","Tanda = selesai. Halaman mesti dibuka untuk peringatan; tolakan latar belakang akan datang 🐱");
L("📊 统计","📊 Statistics","📊 Statistik");
L("📝 作业","📝 Homework","📝 Kerja rumah");
L("🗓️ 这一周每天的安排时长（小时）","🗓️ Scheduled hours per day this week","🗓️ Jam dijadualkan setiap hari minggu ini");
L("更多","More","Lagi");
L("统计","Statistics","Statistik");
L("作业完成率、每天安排时长","Homework completion, daily scheduled hours","Kadar siap kerja rumah, jam harian");
L("学习计划","Study plan","Pelan belajar");
L("章节、考试日期、复习排程","Topics, exam dates, review schedule","Topik, tarikh peperiksaan, jadual ulang kaji");
L("运动计划","Sports plan","Pelan sukan");
L("训练安排","Training schedule","Jadual latihan");
L("设置","Settings","Tetapan");
L("外观、课表、假期、云同步、备份","Appearance, timetables, holidays, cloud sync, backup","Rupa, jadual, cuti, segerak awan, sandaran");
L("喵～我是你的 AI 小助手！之后我会根据你的作息和精力，帮你把复习排得刚刚好 ✨","Meow~ I’m your AI helper! I’ll fit your revision around your routine and energy ✨","Meow~ Saya pembantu AI anda! Saya akan susun ulang kaji mengikut rutin dan tenaga anda ✨");
L("示范：帮我排一周","Demo: plan my week","Demo: susun minggu saya");
L("📝 记录本周特别安排","📝 Log special plans this week","📝 Catat rancangan khas minggu ini");
L("＋ 一条","＋ One more","＋ Satu lagi");
L("排","Plan","Susun");
L("把这周的临时活动打在这里，我会帮你排进去、挪开冲突～","Type this week’s one-off plans here and I’ll fit them in and move anything that clashes~","Taip rancangan sekali sahaja minggu ini di sini; saya akan susun dan alihkan yang bertindih~");
L("菜单","Menu","Menu");
L("主导航","Main navigation","Navigasi utama");
L("课表","Timetable","Jadual");
L("作业","Homework","Kerja rumah");
L("提醒","Reminders","Peringatan");
L("关闭","Close","Tutup");
L("新增安排","New event","Acara baharu");
L("保存","Save","Simpan");
L("做什么？例如：数学复习","What to do? e.g. Maths revision","Buat apa? cth: Ulang kaji Matematik");
L("星期","Day","Hari");
L("开始时间","Start time","Masa mula");
L("持续时间","Duration","Tempoh");
L("重复","Repeat","Ulang");
L("不重复","Does not repeat","Tidak berulang");
L("每周重复","Every week","Setiap minggu");
L("每 2 周重复","Every 2 weeks","Setiap 2 minggu");
L("每 3 周重复","Every 3 weeks","Setiap 3 minggu");
L("每 4 周重复","Every 4 weeks","Setiap 4 minggu");
L("每月第几个周几","Monthly (nth weekday)","Bulanan (hari ke-n)");
L("每月最后一个周几","Monthly (last weekday)","Bulanan (hari terakhir)");
L("重复到哪天（留空 = 一直重复）","Repeat until (empty = forever)","Ulang sehingga (kosong = selama-lamanya)");
L("假期里不出现","Skip during holidays","Langkau semasa cuti");
L("在 设置 → 假期 里添加假期","Add holidays in Settings → Holidays","Tambah cuti di Tetapan → Cuti");
L("颜色","Colour","Warna");
L("只删本周","Delete this week only","Padam minggu ini sahaja");
L("删除","Delete","Padam");
L("添加课程","Add class","Tambah kelas");
L("科目，如：数学","Subject, e.g. Maths","Subjek, cth: Matematik");
L("类型","Type","Jenis");
L("楼栋","Building","Bangunan");
L("可选","Optional","Pilihan");
L("教室","Room","Bilik");
L("老师","Teacher","Guru");
L("🔗 链接","🔗 Links","🔗 Pautan");
L("📎 文件","📎 Files","📎 Fail");
L("添加链接","Add link","Tambah pautan");
L("添加照片 / 文件","Add photo / file","Tambah foto / fail");
L("📎 选择文件","📎 Choose files","📎 Pilih fail");
L("星期（可多选，一次加多天）","Days (pick several to add many at once)","Hari (pilih beberapa untuk tambah sekali gus)");
L("哪几周上（不选 = 每周）","Which weeks (none = every week)","Minggu yang mana (tiada = setiap minggu)");
L("开始节次","Start period","Waktu mula");
L("结束节次","End period","Waktu tamat");
L("结束时间","End time","Masa tamat");
L("开始日期（留空 = 不限）","Start date (empty = no limit)","Tarikh mula (kosong = tiada had)");
L("结束日期（留空 = 不限）","End date (empty = no limit)","Tarikh tamat (kosong = tiada had)");
L("模板","Template","Templat");
L("💾 把这节课存为模板","💾 Save this class as a template","💾 Simpan kelas ini sebagai templat");
L("欢迎","Welcome","Selamat datang");
L("跳过","Skip","Langkau");
L("上一步","Back","Kembali");
L("下一步","Next","Seterusnya");
L("✨ AI 添加","✨ Add with AI","✨ Tambah dengan AI");
L("说一句话就行，例如：下周三下午三点数学补习，每周重复 / 周五前交英语作文","Just say it, e.g. Maths tuition next Wednesday 3pm, repeat weekly / English essay due Friday","Cakap sahaja, cth: Tuisyen Matematik Rabu depan 3 petang, ulang setiap minggu / esei Bahasa Inggeris perlu hantar sebelum Jumaat");
L("🎤 语音","🎤 Voice","🎤 Suara");
L("先清空现有的固定课表","Clear existing fixed classes first","Kosongkan kelas tetap sedia ada dahulu");
L("勾选 = 用识别结果替换；不勾 = 追加","Ticked = replace with the result; unticked = add to existing","Ditanda = ganti dengan hasil; tidak ditanda = tambah pada yang sedia ada");
L("解析","Parse","Analisis");
L("新作业","New homework","Kerja rumah baharu");
L("做什么？例如：习题册 P23","What is it? e.g. Workbook p.23","Apa tugasnya? cth: Buku latihan m/s 23");
L("科目（可选）","Subject (optional)","Subjek (pilihan)");
L("备注（可选）","Notes (optional)","Nota (pilihan)");
L("链接（可选，如 https://…）","Link (optional, e.g. https://…)","Pautan (pilihan, cth https://…)");
L("📎 添加照片 / 文件","📎 Add photo / file","📎 Tambah foto / fail");
L("取消","Cancel","Batal");
// ---- 菜单 ----
L("⚙️ 设置","⚙️ Settings","⚙️ Tetapan");
L("上课时间、节次、课程","Class times, periods, classes","Masa kelas, waktu, kelas");
L("拍照导入课表","Import timetable from a photo","Import jadual daripada foto");
L("拍一张课表，AI 帮你填","Snap your timetable and AI fills it in","Ambil gambar jadual dan AI mengisinya");
L("切换 / 新建多个课表","Switch / create multiple timetables","Tukar / cipta beberapa jadual");
L("链接、二维码、.ics 日历","Link, QR code, .ics calendar","Pautan, kod QR, kalendar .ics");
L("主题色、深色、一周从哪天开始","Theme colour, dark mode, first day of the week","Warna tema, mod gelap, hari pertama minggu");
L("放假期间自动跳过安排","Skip events automatically during holidays","Langkau acara secara automatik semasa cuti");
L("多设备同步、附件","Multi-device sync, attachments","Segerak berbilang peranti, lampiran");
L("导出 / 导入","Export / import","Eksport / import");
L("分享给朋友","Share with friends","Kongsi dengan rakan");
L("把 Mochi 推荐给同学","Recommend Mochi to classmates","Syorkan Mochi kepada rakan sekelas");
L("我在用 Mochi 排课表，超可爱～","I’m using Mochi to plan my timetable — so cute~","Saya guna Mochi untuk susun jadual — comel sangat~");
L("链接已复制：","Link copied: ","Pautan disalin: ");
L("复制这个链接：","Copy this link: ","Salin pautan ini: ");
L("关闭菜单","Close menu","Tutup menu");
L("Mochi 时间表 · v6.1","Mochi Timetable · v6.1","Jadual Mochi · v6.1");
L("外观、课表、假期、云同步、备份（也可点左上角 ≡）","Appearance, timetables, holidays, cloud sync, backup (or tap ≡ at the top left)","Rupa, jadual, cuti, segerak awan, sandaran (atau ketik ≡ di kiri atas)");
L("‹ 菜单","‹ Menu","‹ Menu");
L("‹ 更多","‹ More","‹ Lagi");
L("🌐 语言 / Language","🌐 Language","🌐 Bahasa");
// ---- 设置页 ----
L("🌗 跟随系统","🌗 Follow system","🌗 Ikut sistem");
L("☀️ 亮色","☀️ Light","☀️ Cerah");
L("🌙 暗色","🌙 Dark","🌙 Gelap");
L("自选","Custom","Tersuai");
L(" 门固定课"," fixed classes"," kelas tetap");
L(" 周循环","-week rotation"," minggu kitaran");
L("切换","Switch","Tukar");
L("重命名","Rename","Namakan semula");
L("课表名称","Timetable name","Nama jadual");
L("恢复","Restore","Pulihkan");
L("归档","Archive","Arkib");
L("至少要保留一个正在用的课表","Keep at least one active timetable","Kekalkan sekurang-kurangnya satu jadual aktif");
L("这是唯一的课表，不能删","This is your only timetable and can’t be deleted","Ini satu-satunya jadual anda dan tidak boleh dipadam");
L("删除课表「","Delete timetable “","Padam jadual “");
L("」及里面所有安排、课程、作业？不能恢复。（想保留请用“归档”）","” and all its events, classes and homework? This can’t be undone. (Use “Archive” to keep them)","” dan semua acara, kelas serta kerja rumahnya? Ini tidak boleh dibatalkan. (Gunakan “Arkib” untuk menyimpannya)");
L("📦 已归档（数据保留，不再出现在切换列表）","📦 Archived (data kept, no longer shown in the switcher)","📦 Diarkib (data disimpan, tidak lagi dipaparkan dalam senarai tukar)");
L("新课表叫什么？例如：运动、备考","Name of the new timetable? e.g. Sports, Exam prep","Nama jadual baharu? cth: Sukan, Persediaan peperiksaan");
L("已创建「","Created “","Dicipta “");
L("」。现在切换过去吗？","”. Switch to it now?","”. Tukar kepadanya sekarang?");
L("已导出，请把文件存好（例如传到云盘）。","Exported — keep the file safe (e.g. upload it to cloud storage).","Telah dieksport — simpan fail ini dengan selamat (cth: muat naik ke storan awan).");
L("导入会覆盖目前的内容，确定吗？","Importing will overwrite your current data. Continue?","Import akan menimpa data semasa anda. Teruskan?");
L("这个文件不是有效的备份。","This file isn’t a valid backup.","Fail ini bukan sandaran yang sah.");
// ---- 向导 ----
L("👋 欢迎来到 Mochi","👋 Welcome to Mochi","👋 Selamat datang ke Mochi");
L("📅 日历习惯","📅 Calendar habits","📅 Tetapan kalendar");
L("⏱ 学校节次","⏱ School periods","⏱ Waktu sekolah");
L("🎉 准备好啦","🎉 All set","🎉 Siap sedia");
L("开始使用","Get started","Mula guna");
L("先挑个喜欢的样子，之后随时能在“设置”里改。","Pick a look you like — you can change it anytime in “Settings”.","Pilih rupa yang anda suka — boleh ditukar bila-bila masa dalam “Tetapan”.");
L("填一下学校每节课的时间，生成后可以在设置里微调。不用学校课表的话直接下一步。","Enter your school’s period times; you can fine-tune them in Settings afterwards. No school timetable? Just tap Next.","Isi masa setiap waktu di sekolah; boleh diubah suai dalam Tetapan kemudian. Tiada jadual sekolah? Terus ke Seterusnya.");
L("每节多少分钟","Minutes per period","Minit setiap waktu");
L("课间多少分钟","Minutes between periods","Minit rehat antara waktu");
L("一天几节","Periods per day","Bilangan waktu sehari");
L("每周一样","Same every week","Sama setiap minggu");
L("课表循环","Timetable rotation","Kitaran jadual");
L("设置好了！接下来可以：","All set! Next you can:","Siap! Seterusnya anda boleh:");
L("🏫 到“设置 → 固定课表”加上学校的课","🏫 Add your school classes under “Settings → Fixed classes”","🏫 Tambah kelas sekolah di “Tetapan → Kelas tetap”");
L("📝 到“作业”记下要交的东西","📝 Note what to hand in under “Homework”","📝 Catat apa yang perlu dihantar di “Kerja rumah”");
L("🪄 到“学习 / 运动”让 AI 帮你排进空档","🪄 Let AI fit things into free slots under “Study / Sports”","🪄 Biar AI susun ke slot kosong di “Belajar / Sukan”");
L("😺 作业","😺 Homework","😺 Kerja rumah");
// ---- 作业页 ----
L("待办","To do","Belum siap");
L("全部","All","Semua");
L("已完成","Done","Siap");
L("全部科目","All subjects","Semua subjek");
L("没有符合条件的作业～","No matching homework~","Tiada kerja rumah yang sepadan~");
L("还没有作业，点上面的“＋ 新作业”记一条吧 🐱","No homework yet — tap “＋ New homework” above to add one 🐱","Belum ada kerja rumah — ketik “＋ Kerja rumah baharu” di atas untuk menambah 🐱");
L("⚠️ 已逾期","⚠️ Overdue","⚠️ Tertunggak");
L("📭 没有截止日期","📭 No due date","📭 Tiada tarikh akhir");
L("✅ 已完成","✅ Done","✅ Siap");
L("附件功能没加载（缺少 Dexie 库，检查网络）","Attachments aren’t available (the Dexie library didn’t load — check your connection)","Lampiran tidak tersedia (pustaka Dexie tidak dimuatkan — semak sambungan anda)");
L("处理中…","Processing…","Memproses…");
L("明天","Tomorrow","Esok");
L("下周同一天","Same day next week","Hari sama minggu depan");
L("不设截止","No due date","Tiada tarikh akhir");
L("修改作业","Edit homework","Edit kerja rumah");
L("删除这条作业？","Delete this homework?","Padam kerja rumah ini?");
L("链接要以 http:// 或 https:// 开头（或直接写网址）","Links must start with http:// or https:// (or just type the address)","Pautan mesti bermula dengan http:// atau https:// (atau taip alamat sahaja)");
L(" · 今天"," · today"," · hari ini");
L(" · 明天"," · tomorrow"," · esok");
L(" · 昨天"," · yesterday"," · semalam");
L("这个浏览器不支持本地附件","This browser doesn’t support local attachments","Pelayar ini tidak menyokong lampiran setempat");
L("」超过 15MB","” is over 15 MB","” melebihi 15 MB");
L("这台设备上没有这个文件（登录云同步后可以下载）","This file isn’t on this device (sign in to cloud sync to download it)","Fail ini tiada pada peranti ini (log masuk segerak awan untuk memuat turun)");
L("处理中…","Processing…","Memproses…");
L("每周重复；这些时段不会被排进别的活动。","Repeats weekly; nothing else is scheduled into these slots.","Berulang setiap minggu; tiada acara lain disusun pada slot ini.");
// v9.8.2：AI 助手弹窗（标签页 / 整周重排 / 拍照页）补全三语，避免被机翻成 "One word" "Rehearsal week" 这类怪词
L("一句话","Quick add","Tambah pantas");
L("拍照课表","Photo import","Import foto");
L("整周重排","Re-plan week","Susun semula minggu");
L("重排整周","Re-plan the week","Susun semula minggu");
L("说一句话就行，例如：下周三下午三点半数学补习，每周重复 / 周五前交英语作文","Just say it, e.g. Maths tuition next Wednesday 3:30 pm, repeat weekly / English essay due Friday","Cakap sahaja, cth: Tuisyen Matematik Rabu depan 3:30 petang, ulang setiap minggu / esei Bahasa Inggeris sebelum Jumaat");
L("这周有什么特别安排？一行一条，例如：","Anything special this week? One per line, for example:","Ada apa-apa yang istimewa minggu ini? Satu baris satu, contohnya:");
L("周六下午三点和朋友打球","Play ball with friends on Saturday at 3 pm","Main bola dengan rakan pada hari Sabtu jam 3 petang");
L("周日早上有跑步比赛","Running race on Sunday morning","Perlumbaan lari pada pagi Ahad");
L("我会把它们放进对应时间，把冲突的旧安排挪到空档，并按你的作息重排整周。","I’ll put them at the right times, move any clashing plans into free slots, and re-plan the rest of the week around your routine.","Saya akan letakkan pada masa yang sesuai, alihkan jadual yang bertindih ke slot kosong, dan susun semula minggu mengikut rutin anda.");
L("💬 改为提问","💬 Ask a question instead","💬 Tanya soalan");
L("拍一张课表或选一张截图，我来识别每一节课。识别结果会先给你核对，确认后才会写入。","Snap a timetable or pick a screenshot and I’ll read every lesson. You can review the result first; nothing is saved until you confirm.","Ambil gambar jadual atau pilih tangkapan skrin, saya akan baca setiap pelajaran. Anda boleh semak dahulu; tiada apa disimpan sehingga anda sahkan.");
L("📷 拍照 / 选择课表图片","📷 Take / choose a timetable photo","📷 Ambil / pilih gambar jadual");
// v9.8.6：AI 设置默认走后端，本机 AI 收进“高级”
L("⚙️ 高级：本机 AI（可选）","⚙️ Advanced: on-device AI (optional)","⚙️ Lanjutan: AI pada peranti (pilihan)");
L("本机 AI = Chrome 内置 Gemini Nano、WebLLM 小模型，电脑上还可以用 Ollama（免额度，数据不出设备；WebLLM 首次要下载约 1GB）。选下面的「智能」或「全部优先本机」才会用到。","On-device AI = Chrome's built-in Gemini Nano or the small WebLLM model, plus Ollama on a computer (no quota, data stays on the device; WebLLM downloads about 1 GB the first time). It is only used if you pick “Smart” or “On-device first” below.","AI pada peranti = Gemini Nano terbina dalam Chrome atau model kecil WebLLM, dan Ollama pada komputer (tiada kuota, data kekal pada peranti; WebLLM memuat turun kira-kira 1 GB kali pertama). Ia hanya digunakan jika anda pilih “Pintar” atau “Pada peranti dahulu” di bawah.");
L("云端优先（推荐）","Cloud first (recommended)","Awan dahulu (disyorkan)");
L("智能（简单任务用本机）","Smart (simple tasks on-device)","Pintar (tugas mudah pada peranti)");
L("默认由本站后端提供 AI，不用安装或下载任何东西，直接可用。拍照识别也走云端，也可以在「拍照」里改用本机 OCR（免费，图片不上传）。想不受额度限制，可以填自己的 Gemini API key（aistudio.google.com/apikey 免费申请）。","AI is provided by this site's backend by default, so there is nothing to install or download and it works right away. Photo import also uses the cloud; in the Photo tab you can switch to on-device OCR (free, the photo never leaves your device). To avoid any quota limit, add your own Gemini API key (free at aistudio.google.com/apikey).","AI disediakan oleh bahagian belakang laman ini secara lalai, jadi tiada apa perlu dipasang atau dimuat turun dan ia terus berfungsi. Import foto juga guna awan; dalam tab Foto anda boleh tukar kepada OCR pada peranti (percuma, foto tidak keluar dari peranti). Untuk elak had kuota, masukkan kunci API Gemini sendiri (percuma di aistudio.google.com/apikey).");
})();

;
/* === js/lang-msg.js === */
// 翻译字典 2/2：代码里生成的提示、列表、日期等。L = 通用（也用于句子里的片段）；E = 只在整句完全相同时才翻；P = 带数字/星期的句式
(function(){var A=(window.I18N=window.I18N||[]),X=(window.I18N_X=window.I18N_X||[]),P=(window.I18N_P=window.I18N_P||[]);
function L(z,e,m){A.push([z,e,m])}function E(z,e,m){X.push([z,e,m])}
var CH='一二三四五六日',WD=[null,['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],['Isn','Sel','Rab','Kha','Jum','Sab','Aha']],
WL=[null,['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],['Isnin','Selasa','Rabu','Khamis','Jumaat','Sabtu','Ahad']],
MO=[null,['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],['Jan','Feb','Mac','Apr','Mei','Jun','Jul','Ogo','Sep','Okt','Nov','Dis']],
OR=['','1st','2nd','3rd','4th','5th'];
function P2(re,en,ms){P.push([re,en,ms])}
// ---- 星期 / 日期 ----
for(var i=0;i<7;i++){L("周"+CH[i],WD[1][i],WD[2][i]);E(CH[i],WD[1][i],WD[2][i])}
E("@vday","Day","Hari");E("@vweek","Week","Minggu");E("@vmonth","Month","Bulan");
P2(/(\d+)月(\d+)日 · 星期([一二三四五六日])(（今天）)?/g,function(m,mo,d,c,t){return WL[1][CH.indexOf(c)]+', '+d+' '+MO[1][mo-1]+(t?' (today)':'')},function(m,mo,d,c,t){return WL[2][CH.indexOf(c)]+', '+d+' '+MO[2][mo-1]+(t?' (hari ini)':'')});
P2(/每月第 (\d) 个周([一二三四五六日])/g,function(m,n,c){return 'Monthly, '+OR[n]+' '+WD[1][CH.indexOf(c)]},function(m,n,c){return 'Bulanan, '+WD[2][CH.indexOf(c)]+' ke-'+n});
P2(/每月最后一个周([一二三四五六日])/g,function(m,c){return 'Monthly, last '+WD[1][CH.indexOf(c)]},function(m,c){return 'Bulanan, '+WD[2][CH.indexOf(c)]+' terakhir'});
P2(/ · 每(\d+) 周重复/g," · every $1 weeks"," · setiap $1 minggu");
P2(/ · 每周重复/g," · every week"," · setiap minggu");
P2(/ · 还剩 (.+?)(?= · |$)/g," · $1 left"," · $1 lagi");
P2(/ · (\d+) 天后/g," · in $1 days"," · $1 hari lagi");
P2(/(\d+) 个附件/g,function(m,n){return n+(n==="1"?" attachment":" attachments")},"$1 lampiran");
P2(/第(\d+)–(\d+)节/g,"Periods $1–$2","Waktu $1–$2");
P2(/第(\d+)节/g,"Period $1","Waktu $1");
P2(/这周是第 (\d+) 周/g,"This week is week $1","Minggu ini ialah minggu ke-$1");
P2(/第 ([\d、]+) 周/g,"Wk $1","Minggu $1");
P2(/(\d+) 周一循环（单双周等）/g,"$1-week rotation (odd/even weeks, etc.)","Kitaran $1 minggu (minggu ganjil/genap, dll.)");
P2(/(\d+) 周一循环/g,"$1-week rotation","Kitaran $1 minggu");
P2(/📅 (.+?)考试剩 (\d+) 天/g,"📅 $1 exam in $2 days","📅 Peperiksaan $1 dalam $2 hari");
P2(/ · 第(\d+)周/g," · Wk $1"," · Minggu $1");
P2(/从 (.+?) 开始/g,"From $1","Dari $1");
P2(/到 (.+?) 结束/g,"To $1","Hingga $1");
// ---- 单位 ----
L(" 分钟"," min"," min");L(" 小时"," h"," jam");L("小时","h","j");L("分","m","m");L("秒","s","s");L("后"," later"," lagi");
L(" 分钟后）"," min)"," min lagi)");L(" 开始（约 "," starts (in about "," bermula (lebih kurang ");L(" 开始 · "," starts · "," bermula · ");
// ---- 标点（句子拼接用）----
L("（"," ("," (");L("）",")",")");L("　","  ","  ");L("、",", ",", ");L("，",", ",", ");L("；","; ","; ");L("：",": ",": ");L("「","“","“");L("」","”","”");L("」→","” → ","” → ");
// ---- 日视图 / 课表 ----
L("早安 ☀️","Good morning ☀️","Selamat pagi ☀️");L("中午好 🌤️","Good afternoon 🌤️","Selamat tengah hari 🌤️");L("下午好 🌤️","Good afternoon 🌤️","Selamat petang 🌤️");L("晚上好 🌙","Good evening 🌙","Selamat malam 🌙");
L("进行中","In progress","Sedang berlangsung");L("下一项","Up next","Seterusnya");
L("今天的安排都结束了 🎉","All done for today 🎉","Semua selesai untuk hari ini 🎉");
L("今天没有安排，好好休息 ☕","Nothing scheduled today — enjoy the rest ☕","Tiada jadual hari ini — berehatlah ☕");
L("（今天）"," (today)"," (hari ini)");L("这天没有安排 ☕","Nothing scheduled this day ☕","Tiada jadual pada hari ini ☕");
L("＋ 添加一项","＋ Add one","＋ Tambah satu");L("完成","Done","Siap");
L("本周 ","This week ","Minggu ini ");L("下周 ","Next week ","Minggu depan ");L("上周 ","Last week ","Minggu lepas ");
L("添加","Add","Tambah");L("新增","New","Baharu");L("修改重复活动","Edit repeating event","Edit acara berulang");L("修改","Edit","Edit");
L("删整个系列","Delete whole series","Padam keseluruhan siri");
L("那个时间已经有安排啦～","That time slot is already taken~","Slot masa itu sudah ada acara~");
L("“重复到”的日期不能早于这次活动的日期","The “Repeat until” date can’t be before this event’s date","Tarikh “Ulang sehingga” tidak boleh lebih awal daripada acara ini");
L("删除整个重复系列？（只想删这一周，请点“只删本周”）","Delete the whole repeating series? (To delete just this week, tap “Delete this week only”)","Padam keseluruhan siri berulang? (Untuk padam minggu ini sahaja, ketik “Padam minggu ini sahaja”)");
L("清空本周手动安排？（固定课表和重复活动不受影响）","Clear this week’s manual events? (Fixed classes and repeating events are not affected)","Kosongkan acara manual minggu ini? (Kelas tetap dan acara berulang tidak terjejas)");
L("📖 数学复习","📖 Maths revision","📖 Ulang kaji Matematik");L("🍱 午饭小憩","🍱 Lunch break","🍱 Rehat makan tengah hari");
L("📝 英语单词","📝 English vocabulary","📝 Kosa kata Bahasa Inggeris");L("🏃 运动","🏃 Exercise","🏃 Senaman");
L("下一周已有安排，要追加复制进去吗？","Next week already has events — copy these in as well?","Minggu depan sudah ada acara — salin ke dalamnya juga?");
// ---- 课程 ----
L("学校","School","Sekolah");L("考试","Exam","Peperiksaan");L("实验","Lab","Makmal");L("自习","Self-study","Belajar sendiri");L("活动","Event","Acara");E("课","Class","Kelas");
L("开学后在这里填上学校的上课时间（现在可以先空着）","After term starts, fill in your school’s period times here (you can leave it empty for now)","Selepas sesi bermula, isi masa waktu sekolah di sini (boleh dibiarkan kosong buat masa ini)");
L("请把四个数字填完整","Please fill in all four numbers","Sila isi keempat-empat nombor");
L("会替换现在的节次时间（已有课程不受影响）。继续吗？","This replaces the current period times (existing classes are unaffected). Continue?","Ini akan menggantikan masa waktu sedia ada (kelas sedia ada tidak terjejas). Teruskan?");
L("每周都一样","Same every week","Sama setiap minggu");
L("删除「","Delete “","Padam “");L("」？","”?","”?");
L("还没有链接","No links yet","Belum ada pautan");L("还没有文件","No files yet","Belum ada fail");L("最多 8 个文件","Up to 8 files","Maksimum 8 fail");
L("正在添加「","Adding “","Menambah “");L("」…","”…","”…");L("不使用模板","No template","Tiada templat");
L("开始节次…","Start period…","Waktu mula…");L("结束节次…","End period…","Waktu tamat…");
L("修改课程","Edit class","Edit kelas");
L("请填好开始和结束时间（结束要晚于开始）","Fill in start and end times (end must be after start)","Isi masa mula dan tamat (tamat mesti selepas mula)");
L("请至少选一天","Pick at least one day","Pilih sekurang-kurangnya satu hari");
// ---- 假期 / 云同步 / 账号 ----
L("还没有假期。加入后，勾了“假期里不出现”的重复活动会自动跳过这些日子。","No holidays yet. Once added, repeating events set to “Skip during holidays” will skip these days.","Belum ada cuti. Selepas ditambah, acara berulang yang ditanda “Langkau semasa cuti” akan melangkau hari-hari ini.");
L("（已过）"," (past)"," (sudah lalu)");L("请选开始日期","Pick a start date","Pilih tarikh mula");L("结束日期不能早于开始日期","The end date can’t be before the start date","Tarikh tamat tidak boleh lebih awal daripada tarikh mula");
L("开源库：","Open-source libraries: ","Pustaka sumber terbuka: ");
L("（✗ = 没加载到，对应功能自动退回基础版）"," (✗ = not loaded; that feature falls back to the basic version)"," (✗ = tidak dimuatkan; ciri itu kembali kepada versi asas)");
L("未启用","Not enabled","Tidak diaktifkan");L("。不开也能正常使用，数据只存在这台设备里。",". It works fine without this — your data stays on this device only.",". Berfungsi seperti biasa tanpanya — data anda hanya disimpan pada peranti ini.");
L("邮箱","Email","E-mel");L("密码（至少 6 位）","Password (6+ characters)","Kata laluan (min. 6 aksara)");
L("登录后，课表、作业、学习进度会在你的所有设备间同步。","After signing in, your timetable, homework and study progress sync across all your devices.","Selepas log masuk, jadual, kerja rumah dan kemajuan belajar anda disegerakkan merentas semua peranti.");
L("登录","Sign in","Log masuk");L("注册","Sign up","Daftar");
L("请填邮箱和至少 6 位的密码","Enter an email and a password of at least 6 characters","Masukkan e-mel dan kata laluan sekurang-kurangnya 6 aksara");
L("请稍等…","Please wait…","Sila tunggu…");
L("注册成功！请到邮箱点确认链接，然后回来登录。","Signed up! Click the confirmation link in your email, then come back and sign in.","Pendaftaran berjaya! Klik pautan pengesahan dalam e-mel anda, kemudian kembali dan log masuk.");
L("失败：","Failed: ","Gagal: ");L("立即同步","Sync now","Segerak sekarang");L("退出登录","Sign out","Log keluar");
L("退出登录。\n\n要同时清除这台设备上的数据吗？（数据仍保存在云端，适合公用电脑）\n\n【确定】清除本机　【取消】保留本机","Sign out.\n\nAlso clear the data on this device? (Your data stays in the cloud — good for shared computers)\n\n[OK] clear this device   [Cancel] keep it","Log keluar.\n\nPadam juga data pada peranti ini? (Data kekal di awan — sesuai untuk komputer awam)\n\n[OK] padam peranti ini   [Batal] kekalkan");
L("附件文件在登录后会自动上传到云端，换设备也能打开。","After signing in, attachments upload to the cloud automatically so you can open them on other devices.","Selepas log masuk, lampiran dimuat naik ke awan secara automatik supaya boleh dibuka pada peranti lain.");
L("已同步 ","Synced ","Disegerakkan ");L("同步失败：","Sync failed: ","Segerak gagal: ");
L("云端已经有这个账号的数据了。\n\n【确定】= 用云端数据覆盖这台设备\n【取消】= 用这台设备的数据覆盖云端","This account already has data in the cloud.\n\n[OK] = overwrite this device with the cloud data\n[Cancel] = overwrite the cloud with this device’s data","Akaun ini sudah mempunyai data di awan.\n\n[OK] = timpa peranti ini dengan data awan\n[Batal] = timpa awan dengan data peranti ini");
L("同步中…","Syncing…","Menyegerak…");
L("云端有新数据，关掉窗口后点“立即同步”刷新","There’s new data in the cloud — close this window, then tap “Sync now” to refresh","Ada data baharu di awan — tutup tetingkap ini, kemudian ketik “Segerak sekarang” untuk muat semula");
L("未配置（填 js/config.js）","Not configured (fill in js/config.js)","Belum dikonfigurasi (isi js/config.js)");
L("没加载到 supabase 库（检查网络）","The Supabase library didn’t load (check your connection)","Pustaka Supabase tidak dimuatkan (semak sambungan anda)");
// ---- AI / 记录 ----
L("🧠 云端 AI 不可用，改用浏览器内置 AI（第一次可能要先下载模型）…","🧠 Cloud AI unavailable — switching to the browser’s built-in AI (the first time may need a model download)…","🧠 AI awan tidak tersedia — beralih kepada AI terbina dalam pelayar (kali pertama mungkin perlu muat turun model)…");
L("⬇️ 正在下载内置 AI 模型 ","⬇️ Downloading the built-in AI model ","⬇️ Memuat turun model AI terbina dalam ");
L("；内置 AI 也失败：","; built-in AI also failed: ","; AI terbina dalam juga gagal: ");
L("出错了：","Something went wrong: ","Berlaku ralat: ");L("超时了，再试一次","Timed out — try again","Tamat masa — cuba lagi");
L("（云端和内置 AI 都不可用时，手动添加照常可用）"," (When neither cloud nor built-in AI works, adding manually still works)"," (Apabila AI awan dan AI terbina dalam tidak boleh digunakan, tambah secara manual masih berfungsi)");
L("正在理解你的话…","Understanding what you said…","Memahami kata-kata anda…");
L("没听懂要加什么，换个说法试试～","I couldn’t tell what to add — try rephrasing~","Saya tidak faham apa yang perlu ditambah — cuba ayat lain~");
L("📝 作业：","📝 Homework: ","📝 Kerja rumah: ");L(" · 截止 "," · due "," · tarikh akhir ");L(" · 没有截止日期"," · no due date"," · tiada tarikh akhir");
L(" 小时 · "," h · "," jam · ");
L("日期或时间不对","Invalid date or time","Tarikh atau masa tidak sah");L("⚠️ 和已有安排时间重叠","⚠️ Overlaps an existing event","⚠️ Bertindih dengan acara sedia ada");
L("勾选要加入的，再点「加入」。","Tick the ones to add, then tap “Add”.","Tanda yang hendak ditambah, kemudian ketik “Tambah”.");
L("正在压缩图片…","Compressing the image…","Memampatkan imej…");L("正在识别课表（可能要 10–20 秒）…","Reading the timetable (may take 10–20 s)…","Membaca jadual (mungkin mengambil masa 10–20 saat)…");
L("这张图片打不开","This image can’t be opened","Imej ini tidak boleh dibuka");L("没识别到课程，换一张更清晰的试试～","No classes found — try a clearer photo~","Tiada kelas ditemui — cuba foto yang lebih jelas~");
L("识别到 ","Found ","Ditemui ");L(" 节课。"," classes. "," kelas. ");L("请核对后再加入～","Please check them before adding~","Sila semak sebelum menambah~");
L("还没有勾选任何一项","Nothing is ticked yet","Belum ada yang ditanda");L("会先清空现有的 ","This will first clear the existing ","Ini akan memadam dahulu ");L(" 节固定课程，确定？"," fixed classes. Continue?"," kelas tetap sedia ada. Teruskan?");
L("说完了？点「解析」。","Done speaking? Tap “Parse”.","Dah selesai bercakap? Ketik “Analisis”.");
L("没有麦克风权限，请在浏览器里允许","No microphone permission — please allow it in the browser","Tiada kebenaran mikrofon — sila benarkan dalam pelayar");
L("语音识别失败：","Voice recognition failed: ","Pengecaman suara gagal: ");
L("这台手机没有可用的语音识别（需要 Google 语音服务）","Speech recognition is not available on this phone (needs Google speech services)","Pengecaman suara tidak tersedia pada telefon ini (perlu perkhidmatan suara Google)");
L("没有麦克风权限，请在手机设置里允许","No microphone permission — please allow it in the phone settings","Tiada kebenaran mikrofon — sila benarkan dalam tetapan telefon");
L("没有日历权限：请在手机设置 → 应用 → Mochi → 权限 里允许“日历”","No calendar permission: allow “Calendar” in phone Settings → Apps → Mochi → Permissions","Tiada kebenaran kalendar: benarkan “Kalendar” dalam Tetapan → Apl → Mochi → Kebenaran");
L("找不到手机上的日历。请先在系统日历 App 里登录一个账号（例如 Google）。","No calendar found on this phone. Sign in to an account (e.g. Google) in the system Calendar app first.","Tiada kalendar pada telefon ini. Log masuk akaun (cth. Google) dalam app Kalendar dahulu.");
L("正在写入… ","Writing… ","Menulis… ");L("已写入 ","Wrote ","Telah menulis ");L(" 项到「"," items to “"," item ke “");L("默认日历","default calendar","kalendar lalai");
L("」（未来 4 周）","” (next 4 weeks)","” (4 minggu akan datang)");L("，失败 ",", failed ",", gagal ");
L("。再点一次会先删掉上次写入的，不会重复。",". Tapping again first removes what was written last time — no duplicates.",". Tekan lagi akan buang yang ditulis sebelum ini — tiada pendua.");
L("写入失败：","Write failed: ","Gagal menulis: ");L("已删掉上次写入的 ","Removed what was written last time: ","Telah buang yang ditulis sebelum ini: ");L("没有写入过的事件","Nothing was written before","Tiada acara yang ditulis sebelum ini");
L("系统日历里未来 4 周没有可导入的事件（全天事件、跨天事件会跳过）","No importable events in the next 4 weeks (all-day and multi-day events are skipped)","Tiada acara boleh diimport dalam 4 minggu akan datang (acara sepanjang hari dan berbilang hari dilangkau)");
L("从手机日历导入 ","Import from the phone calendar: ","Import dari kalendar telefon: ");L(" 项活动？","activities?"," aktiviti?");
L("（另有 "," (another ","（lagi ");L(" 项因跨天 / 超出课表时间范围 / 已存在而跳过）"," skipped: multi-day, outside the timetable hours, or already there)"," dilangkau: berbilang hari, di luar waktu jadual, atau sudah ada)");
L("已加入 ","Added ","Ditambah ");L("导入失败：","Import failed: ","Gagal import: ");L("⏹ 停止","⏹ Stop","⏹ Henti");L("在听…","Listening…","Mendengar…");
L("内置 AI 需要先下载约 1 GB 的模型（只下载一次，之后离线可用，建议用 Wi-Fi）。现在下载吗？","The built-in AI needs to download a model of about 1 GB (one time only; works offline afterwards — Wi-Fi recommended). Download now?","AI terbina dalam perlu memuat turun model kira-kira 1 GB (sekali sahaja; boleh digunakan luar talian selepas itu — disyorkan Wi-Fi). Muat turun sekarang?");
L("已取消下载","Download cancelled","Muat turun dibatalkan");L("这个浏览器不支持内置 AI","This browser doesn’t support built-in AI","Pelayar ini tidak menyokong AI terbina dalam");
L("内置 AI 没给出有效 JSON","The built-in AI didn’t return valid JSON","AI terbina dalam tidak memulangkan JSON yang sah");L("内置 AI 的结果格式不对","The built-in AI returned the wrong format","AI terbina dalam memulangkan format yang salah");
L("」排不下，已暂时移除","” didn’t fit and was removed for now","” tidak muat dan dialih keluar buat sementara");
L("；已重排 ","; rescheduled ","; disusun semula ");
L("🤔 没看懂时间：","🤔 Couldn’t read the time: ","🤔 Tidak dapat baca masa: ");L("（请写“周六”“明天”等）"," (please write “Saturday”, “tomorrow”, etc.)"," (sila tulis “Sabtu”, “esok”, dll.)");
L("AI 的结果排到了固定时段/隐藏的日子，或格式不对","The AI’s result landed in a fixed slot / hidden day, or has the wrong format","Hasil AI jatuh pada slot tetap / hari tersembunyi, atau formatnya salah");
L("🧠 内置 AI 已重排（小模型，请检查一下结果）","🧠 Rescheduled by the built-in AI (small model — please check the result)","🧠 Disusun semula oleh AI terbina dalam (model kecil — sila semak hasilnya)");
L("🤖 AI 已重排","🤖 Rescheduled by AI","🤖 Disusun semula oleh AI");L("🔌 AI 未连接（","🔌 AI not connected (","🔌 AI tidak bersambung (");
L("等了 60 秒没回应","no response after 60 s","tiada respons selepas 60 saat");L("），先用本地规则排","), using local rules instead","), menggunakan peraturan setempat");
L("周六与朋友打球","Football with friends on Saturday","Bermain bola dengan kawan pada hari Sabtu");L("周日有跑步比赛","Running race on Sunday","Perlumbaan larian pada hari Ahad");
L("全选","Select all","Pilih semua");L("清除已排","Clear planned","Kosongkan yang disusun");L("👆 先勾选要排的那几条，再按“排”","👆 Tick the items to plan, then press “Plan”","👆 Tanda item yang hendak disusun, kemudian tekan “Susun”");
L("📝 记录本周特别安排 · v3","📝 Log special plans this week","📝 Catat rancangan khas minggu ini");
// ---- 提醒 / 通知 ----
L("⏰ 提醒","⏰ Reminder","⏰ Peringatan");L("马上开始：","Starting soon: ","Akan bermula: ");L("🏫 马上上课：","🏫 Class starting soon: ","🏫 Kelas akan bermula: ");
L("🔔 开启系统通知","🔔 Turn on system notifications","🔔 Hidupkan notifikasi sistem");
L("已开启：会提前排好未来 7 天的提醒，App 关掉也会响 🐱","Enabled: reminders for the next 7 days are scheduled in advance and will ring even when the app is closed 🐱","Diaktifkan: peringatan 7 hari akan datang dijadualkan lebih awal dan akan berbunyi walaupun aplikasi ditutup 🐱");
L("没有通知权限，请到手机系统设置里打开","No notification permission — please enable it in your phone’s system settings","Tiada kebenaran notifikasi — sila aktifkan dalam tetapan sistem telefon anda");
L("这个浏览器不支持通知。","This browser doesn’t support notifications.","Pelayar ini tidak menyokong notifikasi.");
L("🔔 通知已开启（点一下发测试）","🔔 Notifications on (tap to send a test)","🔔 Notifikasi dihidupkan (ketik untuk hantar ujian)");L("这是一条测试通知","This is a test notification","Ini ialah notifikasi ujian");
L("重复活动","Repeating events","Acara berulang");L("还没有安排～","Nothing scheduled yet~","Belum ada jadual~");L("点下面“加一条提醒”～","Tap “Add a reminder” below~","Ketik “Tambah peringatan” di bawah~");
L("要提醒自己什么？","What should I remind you about?","Apa yang perlu diingatkan?");L("不限日","Any day","Mana-mana hari");
L("　📝 作业：","  📝 Homework: ","  📝 Kerja rumah: ");L("逾期 ","Overdue: ","Tertunggak: ");L(" 项 "," · "," · ");L("今天截止 ","Due today: ","Tamat hari ini: ");L(" 项","","");
L("⏰ 该做啦：","⏰ Time for: ","⏰ Masa untuk: ");L("📌 今天还有 ","📌 ","📌 ");L(" 件事要完成，加油！"," things left to do today — you’ve got this!"," perkara lagi untuk disiapkan hari ini — semangat!");
L("🎉 今天的事都完成啦！","🎉 Everything for today is done!","🎉 Semua untuk hari ini sudah siap!");
// ---- 运动 ----
L("还差 ","Gap: ","Beza: ");L("%）","%)","%)");L("已达标 🎉","Goal reached 🎉","Sasaran dicapai 🎉");L("每周 ","","");L(" 次","× per week","× seminggu");
L("项目/距离","Event / distance","Acara / jarak");L("现在成绩","Current result","Keputusan semasa");L("目标成绩","Goal result","Sasaran");L("如 5k","e.g. 5k","cth: 5k");L("如 21:00","e.g. 21:00","cth: 21:00");L("如 20:00","e.g. 20:00","cth: 20:00");L("＋ 加一个项目","＋ Add an event","＋ Tambah acara");
L("长跑","Long-distance running","Larian jarak jauh");L("节奏跑","Tempo run","Larian rentak");L("间歇","Intervals","Selang");L("长距离","Long run","Larian jauh");L("轻松跑","Easy run","Larian santai");L("综合","Mixed","Campuran");L("技术","Skills","Kemahiran");L("体能","Fitness","Kecergasan");L("实战","Match play","Perlawanan");
L("重点提升 "," focus: "," fokus: ");L("已排 ","Scheduled ","Dijadualkan ");L(" 次训练（隔天练、给身体恢复时间）"," workouts (every other day, to let your body recover)"," sesi latihan (selang sehari, untuk badan pulih)");
L("。建议先按“学习”排好再来排运动 🐱",". Tip: plan “Study” first, then sports 🐱",". Petua: susun “Belajar” dahulu, kemudian sukan 🐱");L("没有可排的空档或还没加运动～","No free slots, or no sports added yet~","Tiada slot kosong, atau belum tambah sukan~");
// ---- 统计 ----
L("作业共 ","Homework total: ","Jumlah kerja rumah: ");L(" 份：完成 "," — done "," — siap ");L("，逾期 ",", overdue ",", tertunggak ");L("。这一周共安排 ",". This week you have ",". Minggu ini anda ada ");L(" 小时。"," h scheduled."," jam dijadualkan.");
L("还没有作业记录。这一周共安排 ","No homework yet. This week you have ","Belum ada kerja rumah. Minggu ini anda ada ");
L("Chart.js 没加载到，图表暂时显示不了（设置页最下面能看到开源库状态）。","Chart.js didn’t load, so charts can’t be shown right now (library status is at the bottom of Settings).","Chart.js tidak dimuatkan, jadi carta tidak dapat dipaparkan (status pustaka ada di bahagian bawah Tetapan).");
L("时长是课表页当前翻到的那一周（含固定课程和重复活动）。","Hours are for the week currently shown in the timetable (including fixed classes and repeating events).","Jam ialah untuk minggu yang sedang dipaparkan dalam jadual (termasuk kelas tetap dan acara berulang).");L("已逾期","Overdue","Tertunggak");
// ---- 学习 ----
L("华文","Chinese","Bahasa Cina");L("英文","English","Bahasa Inggeris");L("数学","Maths","Matematik");L("物理","Physics","Fizik");L("化学","Chemistry","Kimia");
L(" 考试日"," exam date"," tarikh peperiksaan");L("删除科目「","Delete subject “","Padam subjek “");L("」及其章节？","” and its topics?","” dan topiknya?");
L("还没有章节～","No topics yet~","Belum ada topik~");L("🆕 还没学过","🆕 Not studied yet","🆕 Belum dipelajari");L("🔔 今天该复习","🔔 Review today","🔔 Ulang kaji hari ini");
L("下次复习 ","Next review ","Ulang kaji seterusnya ");L("（间隔 "," (interval "," (sela ");L(" 天）"," days)"," hari)");
L("忘了","Forgot","Lupa");L("模糊","Fuzzy","Kabur");L("记得","Got it","Ingat");L("没关系，明天再来一次 💪","No worries — try again tomorrow 💪","Tak apa — cuba lagi esok 💪");L("下次复习：","Next review: ","Ulang kaji seterusnya: ");
L("·做题"," · practice"," · latihan");L("已排好：复习 ","Scheduled: review ","Dijadualkan: ulang kaji ");L("、做题 ",", practice ",", latihan ");L("、预习 ",", preview ",", pratonton ");L(" 个时段"," slots"," slot");
L("考试还有 "," exam in "," peperiksaan dalam ");L(" 天，已加强"," days — extra sessions added"," hari — sesi tambahan ditambah");L("，去时间表看看吧 🐱"," — go check the timetable 🐱"," — lihat jadual anda 🐱");
L("没有可排的内容，先加入章节吧～","Nothing to schedule — add some topics first~","Tiada untuk dijadualkan — tambah topik dahulu~");
// ---- 分享 / 导出 ----
L("还没有可导出的内容～","Nothing to export yet~","Belum ada kandungan untuk dieksport~");L("已导出 ","Exported ","Dieksport ");
L(" 项（重复课程写成了重复规则；假期没有排除，导入后可在日历里删掉）。"," items (repeating classes were written as repeat rules; holidays aren’t excluded — delete them in your calendar after importing)."," item (kelas berulang ditulis sebagai peraturan ulang; cuti tidak dikecualikan — padam dalam kalendar selepas import).");
L("lz-string 没加载到，暂时不能生成分享链接。","lz-string didn’t load, so share links can’t be generated right now.","lz-string tidak dimuatkan, jadi pautan kongsi tidak dapat dijana sekarang.");
L("这个课表还没有固定课程可分享～（先到「固定课表」里加课）","This timetable has no fixed classes to share yet~ (add some under “Fixed classes” first)","Jadual ini belum ada kelas tetap untuk dikongsi~ (tambah dahulu di “Kelas tetap”)");
L("复制链接","Copy link","Salin pautan");L("已复制 ✓","Copied ✓","Disalin ✓");L("请长按链接框手动复制","Long-press the link box to copy it manually","Tekan lama kotak pautan untuk salin secara manual");L("系统分享","Share via…","Kongsi melalui…");
L("Mochi 课表：","Mochi timetable: ","Jadual Mochi: ");L("课表比较大，二维码装不下，请用链接分享。","This timetable is too big for a QR code — please share by link.","Jadual ini terlalu besar untuk kod QR — sila kongsi melalui pautan.");
L("朋友打开链接 / 扫码就能把「","A friend who opens the link / scans the code can import “","Rakan yang membuka pautan / mengimbas kod boleh mengimport “");L("」导入成新课表（","” as a new timetable (","” sebagai jadual baharu (");L(" 节课）。"," classes). "," kelas). ");
L(" 链接较长，建议用「系统分享」。"," The link is long — try “Share via…”."," Pautan panjang — cuba “Kongsi melalui…”.");
L("lz-string 没加载到","lz-string didn’t load","lz-string tidak dimuatkan");L("链接内容不对","The link content is invalid","Kandungan pautan tidak sah");L("里面没有课程","It contains no classes","Tiada kelas di dalamnya");L("分享的课表","Shared timetable","Jadual dikongsi");
L("收到分享的课表「","You received a shared timetable “","Anda menerima jadual dikongsi “");L("」（","” (","” (");L(" 节课）。\n导入为一个新课表？（不会改动你现有的课表）"," classes).\nImport it as a new timetable? (Your existing timetables won’t change)"," kelas).\nImport sebagai jadual baharu? (Jadual sedia ada anda tidak akan berubah)");
L("这个分享链接打不开：","This share link can’t be opened: ","Pautan kongsi ini tidak boleh dibuka: ");
})();

;
/* === js/lang-static.js === */
// 自动生成（node scripts/extract-i18n.mjs）：词典里还没有译文的界面文字，运行时交给翻译模型。
window.I18N_STATIC = ["退出登录。","要同时清除这台设备上的数据吗？（数据仍保存在云端，适合公用电脑）","【确定】清除本机　【取消】保留本机","明天哪段时间有空？","这周哪天最空？","哪些作业快到期了？","帮我把今天没做完的事挪到明天","周","⚠️ 和「","」时间重叠","日期不对","那天是隐藏的周末列","时间超出课表显示范围（","📅 添加","🔀 移动「","这条安排已经变了，跳过","🗑️ 删除「","📝 新作业：","· 截止","📝 作业「","找不到这份作业，跳过","✅ 标记完成：","↩️ 标记未完成：","📅 改截止日期：","已应用","项改动","✓ 已应用","项（可以点下面的「撤销」）","应用","项","思考中…","（问答需要联网并登录的云端 AI；手动编辑照常可用）","重排整周","🧠 用本机 AI 解析（第一次可能要先下载模型）…","⬇️ 正在下载内置 AI 模型","本机 AI 没成功，改用云端…","🧠 云端 AI 不可用（","），改用浏览器内置 AI（第一次可能要先下载模型）…","正在重排…","排完了，去课表看看吧 🐱","· 没有截止日期","· 每","周重复","正在加载文字识别（第一次要下载约 10–20 MB）…","识别中","正在准备识别（","几乎没识别到文字：换一张更清晰的图，或改用「AI 看图」。","识别完成，请检查文字。","文字识别没成功：","（可以改用「AI 看图」）","文字太少，没法整理。","正在整理成课表…","识别到","节课。","会先清空现有的","节固定课程，确定？","已加入","🎤 中文","本机 AI 模块没加载","检查中…","Chrome 内置 Gemini Nano：","可用","支持，但模型还没下载","这个浏览器不支持","这台设备 / 浏览器没有 WebGPU","模型已下载，可离线使用","无法检查（可能没网）","模型还没下载（约 1GB）","已连接，模型","已连接，但还没有下载模型","没连上（要先安装并运行 Ollama，并设置 OLLAMA_ORIGINS 放行本站网址）","现在下载 WebLLM 模型（约 1GB，只下载一次，建议用 Wi-Fi）？","⬇️ 下载中","✅ WebLLM 模型已下载。","下载失败：","测试中…","✅ 本机 AI 回复正常","❌ 本机 AI 没跑通：","⬇️ 本机 AI 模型后台下载中","未知错误","等了太久没回应","云端 AI 需要先登录账号（设置 → 账号与同步）","请求太频繁了，稍等一下再试","📚 复习计划","💄 美容","🥗 饮食","Mochi 小伙伴","显示 Mochi 小伙伴","一只小小的助手，显示今天日程的状态","安静模式","小伙伴不会主动冒出来，只有你点它时才说话","平静模式","关闭小伙伴的动作（系统的“减少动态效果”设置始终有效）","小伙伴的位置","右侧","左侧","今天“{a}”和“{b}”时间重叠了，有空看一下吧。","查看今天","“{t}”进行到 {e}。","下一项：“{t}”，{s} 开始（{m}后）。","时间不早了，也许该准备休息了。","今天计划的事情都结束了。","今天没有安排，享受空白时光吧。","现在没有安排。适合添加点什么，或者就休息一下。","你正在看另一周的课表。","回到今天","{n} 分钟","{n} 小时","{h} 小时 {n} 分钟","月","日 · 星期","分钟","· 还剩","开始 ·","还没有任何安排","📝 近期作业","已逾期 ·","没有截止日期","洁面","保湿","防晒","卸妆","☀️ 早上","🌙 晚上","还没有步骤，在下面加一个～","今天完成","· 连续打卡","天","午餐","今天已记录","（超过目标了，别太苛责自己 🌱）","杯","早餐","晚餐","加餐","今天还没记录，吃了什么就加一条～","查询中…（Open Food Facts 开源食品数据库）","点一个结果，再调整克数；热量会自动算好。数据来自 Open Food Facts（开源，可能有误差）。","没查到。可以直接手动输入热量。","查不到（可能没网）。可以直接手动输入热量。","请填食物名称和热量（kcal）","· 今天","· 明天","· 昨天","天后","个附件","（无标题）","这个文件读不了：","已经有同样的假期","全天事项：勾选 = 加为假期","已经有同样的安排，跳过","原时间","，超出显示范围，已截短","只显示前","项，其余","项没列出（把范围改小可以看到）","个事件不在课表显示的时间范围（","）里，已跳过","个落在隐藏的周末，已跳过","个事件用了内置解析不支持的重复规则，只导入了第一次","个单次修改的重复事件没导入","读到","个事件，未来","周内展开成下面","项。勾选要导入的，再点「导入」。","未来","周内没有可导入的事件。","（没加载到 ical.js，用的是内置简易解析：只懂每天 / 每周重复，时区按本机处理。）","已导入","项活动","个假期","文件超过 3MB，太大了","这不是 .ics 日历文件","文件里没有事件","读取文件失败","安装成 App","添加到主屏幕，像 App 一样打开、离线也能用","把 Mochi 装到主屏幕","安装","📲 安装 Mochi","在 Safari 里打开这个网页（不是微信 / 其他 App 内置的浏览器）","点底部的「分享」按钮（方框加向上箭头）","往下滑，选「添加到主屏幕」，再点「添加」","用 Chrome 打开这个网页","点右上角「⋮」菜单","选「安装应用」或「添加到主屏幕」","好的","已安装！可以在主屏幕找到 Mochi 🐱","目标","把目标变成时间。","告诉 Mochi 你想达成什么。","只保存在这台设备上。目标暂时不会同步到你的账号或其他设备。","Mochi 只会在你预览并确认之后，才把学习时段加到时间表里。","学习","工作","生活","新目标","编辑目标","还没有目标。从模板或空白目标开始吧。","这个场景下还没有目标。","显示已归档","备份与恢复","返回","有 {n} 个已保存的目标无法读取，已原样保留。","草稿","暂停","已归档","{n} 个步骤","截止 {d}","还剩 {n} 天","已完成 {p}%","{n} 项待估时","预计总时长：{t}","从模板开始","准备考试","完成一个项目","规划个人目标","空白目标","考试复习","我的项目","我的目标","第 1 章","里程碑 1","第一步","已保存在这台设备上。","目标已删除。","删除目标","删除这个目标？此操作无法撤销。","放弃修改？","例如：SPM 复习","场景","状态","截止日期","希望提前完成于","步骤","例如：数学第 1 章","步骤名称","预计时长（分钟）","最多（分钟，可选）","步骤截止日（可选）","这是估计值","估计值，请核对","先填预计时长才能标记完成","添加步骤","添加我的科目","已从「学习」添加 {n} 个科目。","「学习」里还没有科目。","步骤上移","步骤下移","删除步骤","每日上限","每天最多（分钟）","单次时长（分钟）","休息（分钟）","找空档时会用到这些限制。只有在你确认预览之后，才会往时间表里添加内容。","请给目标起个名字。","希望完成日期晚于截止日期。","每个步骤都需要名称。","保存失败，存储空间可能已满。","这个目标在另一个标签页被修改过，请返回后重新打开。","这个目标由更新版本的 Mochi 创建，这里无法编辑。","目标数量已达上限（200 个）。","导出","复制这段文字并妥善保存。这是你的目标唯一的备份。","复制","已复制","请选中文字后手动复制","把导出的文字粘贴到这里。本机上更新的目标会被保留。","新增 {a}，更新 {u}，跳过 {s}，无效 {i}。","这不是有效的 Mochi 目标备份。","规划目标与步骤 · 只保存在这台设备","时间安排","寻找空档","时间表里还没有为它排时间。","已在时间表里排好：共 {t}，{n} 个即将到来的时段。","已排：{t}，{n} 个时段","下一个：{d} {t}。","请先保存修改，再来排时间。","把目标状态设为“草稿”或“进行中”才能排时间。","排程预览","点“添加”之前不会往时间表里写任何东西。固定课程和重复活动不会被移动或覆盖。","时段会加到这个课表：{name}","没有设置截止日，所以按接下来 14 天来排。","学习时段会在截止日 / 考试前一天结束。","排程最多看未来 180 天。","有些步骤的先后关系绕成了圈，已忽略。","需要","已排","这段时间里的空闲","预计完成","冲突","都已经排好了，没有新的要添加。","都排得下，找到 {n} 个时段。","空闲时间不够：还有 {t} 排不进去。不会超排。","你可以：","每天最多允许 {t}","改用最终截止日，不用希望完成日","减少预估时间","就算每天 12 小时也排不下。请缩小范围或把截止日往后挪。","排程选项","按哪个估时来排","区间上限","预计时间","节奏","平均分散","尽早排完","每日上限（分钟，只对这次排程有效）","更新预览","没有估时，已跳过。","已经完成。","已经排好。","已排 {p} / {n}","排到 {d}","最晚可排 {d}","还有 {t} 没排进去。","排得下","不够","等待中","已跳过","已排好","截止日之前已经没有日子了。","那段时间里没有空闲。","截止日之前空闲时间用完了。","在等前面一个排不下的步骤。","时段","没有要添加的时段，什么都不会写入。","排了 {p} · 已有安排 {e}","查看这一天的时间表","收起时间表","课程","新","添加选中的 {n} 个时段","预览期间这个目标被改动了。请关闭后重新排程。","没能写入时间表，什么都没有改动。","这些时间刚刚被占用了。下面是重新算的预览。","已把 {n} 个时段加到时间表。","有 {n} 个因为时间被占用而跳过。","Mochi 没能记住这些时段属于这个目标。","已添加 {n} 个学习时段","健康","💄 美容护肤","🥗 饮食与饮水","加一步，如：精华 / 面膜","＋ 一杯水","搜索","记录","克","热量 kcal","吃了什么？（可搜索开源食品库）","🎯 每日目标","杯水","🔍 检查本机 AI","⬇️ 下载 WebLLM 模型","▶️ 测试","壁纸","图案、渐变或你自己的照片","蜜桃渐变","无壁纸","圆点图案","方格图案","斜纹图案","极光渐变","我的照片","选一张照片","移除照片","壁纸浓淡","图案颜色会跟着你选的主题色走；照片只保存在这台设备上，不会上传，也不参与云同步。","这张照片太大，存不下，换一张小一点的试试。","图案、渐变或你的照片","AI 与工具","个性化","课表与数据","外观与显示","主题色、深色、视图密度","主题色、深色、日历、视图密度","课表与课程","多个课表、节次、课程","多个课表、节次、课程、拍照导入","通知与提醒","课前 / 作业提醒、手机权限","课前 / 作业提醒、提示方式、手机权限","账号与同步","数据：分享与备份","链接 / .ics 分享、导出 / 导入备份","链接、二维码、.ics、备份","AI 助手","一句话添加 · 拍照导入 · 整周重排","问问 Mochi","问日程、让 AI 帮你改（先预览，可撤销）","课程、活动、作业、提醒","关于 Mochi","手动添加","一句话 AI","先把课表放进来，之后我来帮你排复习和运动","添加第一节课","一句话添加","复制本周手动安排 → 下周","清空本周手动安排…","更多操作","科目","无","编辑科目","添加科目","还没有科目。点右下角 ＋ 添加，之后就能一点选中～","科目名，如：数学","常用楼栋（可选）","常用教室（可选）","常用老师（可选）","已经有这个科目了","删除这个科目（不影响已有课程）","从科目库选","☁️ AI 看图（更准）","🔤 本机文字识别（免额度）","请检查并修正识别出的文字（错字会影响结果），没问题再点「生成课表」。图片没有上传，只有这段文字会发给 AI 整理。","生成课表","🌍 你的空间","🪄 一点小魔法","📥 先把课表放进来","多一点时间，留给重要的事。","认识 Mochi：陪你学习、工作和过好每一天的温暖小伙伴。","选择你的语言","之后可以随时在设置里更改。","你为什么来这里？","想选几个都可以。一份课表，装下生活的每一面。","大计划，小步骤。","告诉 Mochi 你的目标，我们帮你找时间，不会背着你改日程。","AI 帮你排","拍照导入课表、一句话添加、整周重排：先给方案，你确认才写入。","学习、工作、生活","一份课表装下所有，随时切换。","你说了算","数据默认只存在你的设备上，登录后才会同步。","你最想做的一件事是什么？（可选）","先记一下就好，现在不会加进课表。","例如：每周练三次羽毛球","已记下你的想法：","开始吧","🔊 提示方式","中文","Chinese · 华文","Language · 语言","第","节","周一循环","这周是第","没连上 Ollama","一二三四五六日","七","八","九","十","两","半","一刻","三刻","中午","」→周","✅ 周","；已重排","起的一周（一周从周","开始，列顺序：","🧠 用本机 AI 重排（第一次可能要先下载模型）…","‹ 设置","给 Mochi 评分","喜欢 Mochi 吗？告诉我们！","常见问题与帮助","常见问题和使用技巧","功能介绍与开源","根据精力合理安排","查看每月时间回顾","个人配置","新手引导与模式","先看引导，再选择学习 / 工作 / 生活","选择使用场景","可多选，所有模式共用同一份时间表，也能随时调整。","课程、作业、复习","班表、会议、项目","运动、习惯、日常安排","今天你的精力怎么样？这里只提供建议，不会擅自改变日程。","精力充沛","适合专注工作","普通状态","保持平稳节奏","比较疲惫","保留必要安排，适当休息","今日建议","先保留必要事项及截止任务，考虑推迟可选的高强度安排，并增加休息。","按舒适的节奏进行，尽量在安排之间预留 10–15 分钟。","把高强度任务放在精神较好的时段，也要留出吃饭和休息时间。","今天的安排","选择月份","你的时间，写成了故事。","根据已保存的时间表生成，与 Spotify 账号无关。","本月手动安排的计划时长","安排事项","标记完成","完成任务","有安排的天数","本月亮点","最忙的一天","安排最多的项目","本月没有可统计的手动安排。","仅当前课表已保存的手动安排，计划时长并非实际时长；不含固定课与重复活动。","导出分享图片（PNG）","把这个月的时间表变成可以分享的故事。","打开每月回顾","Chrono 时间预览","识别英语日期与部分中文时间表达；不会跳过原来的 AI 确认。","输入日期或时间即可预览。","继续使用原本的「解析」按钮。","尚未识别到明确日期，仍可交给 AI。","欢迎来到 Mochi","你的智能时间管理中心。","同一个时间表","学习、工作和生活共享一份日历。","快速添加","手动创建日程，或使用 AI 一句话添加。","常用工具","任务、健康、统计与更多功能都在这里。","探索功能","在这里找到精力、月报和其他设置。","快速介绍","① 时间表：安排日常。② ＋：添加活动。③ 更多：查看工具和设置。","离线状态下无法加载交互引导。","继续","选择模式","后天","下周","下午","晚上","提醒（声音 + 振动）","上课、活动、作业提醒","提醒（仅振动）","只振动，不响铃","提醒（静音）","只在通知栏显示","建通知渠道失败","排通知失败","这是一条测试通知（约 3 秒后）","已发出，3 秒后看通知栏。没响的话看下面的“收不到准时提醒”。","精确闹钟权限已开启 ✓","这台设备不需要单独设置（或系统版本较旧）。","精确闹钟没开：马上打开系统设置页，请把 Mochi 的“闹钟和提醒”打开。","这个浏览器不支持通知。装成手机 App 后会用系统通知。","🔔 通知已开启","🔕 通知被浏览器禁用","通知被禁用了：请在浏览器地址栏左边的站点设置里改成“允许”。","不提醒","5 分钟前","10 分钟前","15 分钟前","30 分钟前","1 小时前","开始（约","分钟后）","📝 作业今天截止","📝 作业明天截止","没加载到文字识别库（检查网络）",". 周","提醒内容","时间","删除提醒","考试剩","逾期","今天截止","📌 今天还有","件事要完成，加油！","这个重复活动本周没有出现，翻到有它的那一周再点开就能改。","截止","无截止日期","早上护肤","晚上护肤","输入关键字，例如：数学 / 教室号 / 老师 / 作业名（打错一两个字也能找到）","没找到“","只显示前 40 条，请缩小关键字","从",":00 开始","到",":00 结束","门固定课","周循环","已导出（不含附件）。请把文件存好，例如传到云盘。","附件功能没加载（缺少 Dexie 库），只能导出普通备份。","正在打包附件…","-附件","已导出，含","个附件。文件可能比较大，请存好。","导出失败：","已导出","项（重复课程写成了重复规则；已按学期起止日期截断，设置了“假期里不出现”的课程 / 活动已把假期日期排除）。","节课）。","链接较长，建议用「系统分享」。","导入为一个新课表？（不会改动你现有的课表）","还差","每周","次","重点提升","次训练（隔天练、给身体恢复时间）","作业共","份：完成","，逾期","。这一周共安排","小时。","还没有作业记录。这一周共安排","考试日","下次复习","（间隔","天）","已排好：复习","、做题","、预习","个时段","考试还有","天，已加强","编辑","把已有的「","」课程也改成「","从科目库删除「","已同步","那一周的安排","某一周的安排","固定课程","课表列表","完成记录","云端已经有这个账号的数据了。","【确定】= 用云端数据覆盖这台设备","【取消】= 用这台设备的数据覆盖云端","有","项数据在这台设备和云端都被改过了：","【确定】= 用云端的版本（这台设备对它们的改动会丢）","【取消】= 保留这台设备的版本（覆盖云端）","正在写入…","已写入","项到「","，失败","已删掉上次写入的","从手机日历导入","项活动？","（另有","项因跨天 / 超出课表时间范围 / 已存在而跳过）","1.5 小时","· ⚠ 与「","」重叠","· 第","本周","上周","展开周末","30 分","45 分","1 小时","2 小时","3 小时","每月第","个周","每月最后一个周","时间要在",":00 之内。（可以在 设置 → 外观与显示 里改课表的时间范围）","展开周末列","折叠周末列","本周还没有手动安排可以复制","本周没有手动安排","清空本周的","项手动安排？","（固定课表和重复活动不受影响）","再确认一次：清空后无法恢复，真的要清空吗？","撤销","🖼️ 壁纸","🎨 挑个样子","先做最重要的一件事：把课表放进来。（后面几步都可以先跳过）","拍一张课表，AI 帮你识别（需要登录账号）","手动添加第一节课","自己填，最稳","先逛逛","之后随时能在“更多”里导入","周一循环（单双周等）","挑个喜欢的样子，之后随时能在“设置”里改。","设置好了！点“开始使用”后会直接打开拍照导入。","设置好了！点“开始使用”后会直接打开“添加课程”。","设置好了！随时可以点右下角 ＋ 开始添加。","登录后，课表、作业会在你的所有设备间同步，AI 助手也需要登录才能使用。不登录也能用，之后可以在设置里再登录。","使用 Google 登录","Google 登录还没开启，先跳过吧。","先不登录，直接使用","月度","年度","时间范围","上一张","下一张","第 {i} 张，共 {n} 张","你的时间安排","计划时长","安排数","每个活跃日平均","你的节奏","上午 05–12","下午 12–17","晚上 17–22","深夜 22–05","最忙的时段","时间花在哪里","安排最多的活动","单次安排","活动 {n}","未命名","计划与完成","已过去的安排被标记完成","已过去的安排","已标记完成","标记完成的时长","课程不能打勾，所以不计入。“标记完成”指你点了完成，不代表实际花费的时间。","你的亮点","上课时间","完成的任务","最长的单个安排","最忙的一周","最长连续有安排","没有安排的晚上","{d} 起的一周","{n} 天","数据还不够","Wrapped 至少需要 {b} 个不同日期上的 {a} 条安排。这个时间范围只有 {y} 天的 {x} 条。多添加一些安排再来看看吧。","数据还不够：至少需要 {a} 条已过去且可打勾的安排，这个时间范围只有 {x} 条。","这是怎么算的？","计划时长 = {from} 到 {to} 每天已安排时间的总和，重叠的时间只算一次。共 {n} 条：单次 {m}、重复 {r}、课程 {f}。只统计到今天。","最忙的一天 = 已安排时间最长的一天。时段分布把每个安排拆到它覆盖的每个小时里。","每个活动累计其所有安排的时长（同名视为同一活动，忽略大小写和表情）。重叠的安排各算各的，所以合计可能大于计划时长。来源占比 = 各来源占安排时长的比例。","统计结束时间已过去的单次/重复安排：{a} 条，其中 {b} 条已打勾。时长 = 这些安排的计划长度。","保存为图片","分享","保存图片","隐藏事件名称（推荐）","图片里会显示“活动 1、2…”而不是你自己的标题。你屏幕上始终显示真实名称。","图片预览","全部在本机计算，不会上传任何内容。","使用经典版","Mochi · 在你的设备上计算","生成图片失败，请重试。","故事卡片、计划与完成对比，分享前可预览隐私。关闭后使用经典版。","👀 视图","视图密度","周视图每小时的高度、日视图卡片的松紧","紧凑","标准","宽松","周视图时间吸附","点空白处新增时，开始时间对齐到几分钟","15 分钟","30 分钟","周视图里把周六、周日收窄（点周视图左上角的按钮也能切换）","列表里显示教室","列表里显示老师","🏫 固定课表","轮换只影响固定课程。重复活动按各自的起始日期计算，不会因为这里切换轮换周数而错位。","🔔 提醒时间","课前 / 活动前提醒","上课、活动开始前多久提醒","作业截止提醒","作业截止当天提醒一次","截止当天几点提醒","截止前一晚 20:00 也提醒","声音 / 振动","手机 App：改了之后新排的提醒生效；网页版由浏览器决定","声音 + 振动","仅振动","静音（只在通知栏显示）","发一条测试通知","网页版：页面开着才会提醒。装成手机 App 后会用系统闹钟，App 关掉也会响。","⏰ 检查「精确闹钟」权限","手机收不到准时提醒？看这里","允许通知","：系统设置 → 应用 → Mochi → 通知，全部打开。","精确闹钟","（Android 12 及以上）：系统设置 → 应用 → Mochi → 「闹钟和提醒」，打开。也可以点上面的“检查精确闹钟权限”。","电池优化","：系统设置 → 电池 → Mochi → 选“不受限制”或“允许后台活动”。","自启动 / 后台弹出","设置完成后重新打开一次 Mochi，提醒会重新排好。","📥 导入日历 (.ics)","分享 = 把当前课表的固定课程压成一个链接 / 二维码，朋友打开就能导入为新课表。.ics 可导入 Google / Apple 日历（假期会自动排除）。","导出（含附件）","普通备份只含文字数据，","不含作业 / 课程附件","；要连附件一起带走，请用“导出（含附件）”（文件会比较大）。","时长（点一下 = 从开始时间往后算）","✨ AI 助手","一句话","拍照课表","整周重排","💬 改为提问","拍一张课表或选一张截图，我来识别每一节课。识别结果会先给你核对，确认后才会写入。","📷 拍照 / 选择课表图片","中文 + English","中文 + Melayu + English","我会把它们放进对应时间，把冲突的旧安排挪到空档，并按你的作息重排整周。","🤖 问问 Mochi","发送","我只“提方案”，你点「应用」才会生效；应用后可以撤销。需要登录账号。","清空对话","📥 导入日历文件","导入未来 4 周","导入未来 8 周","导入未来 16 周","导入","课表开始时间","课表结束时间","这周是第几周","Ollama 地址（默认 http://localhost:11434）","Ollama 模型名，如 qwen2.5:3b（留空用第一个）","说一句话就行，例如：下周三下午三点半数学补习，每周重复 / 周五前交英语作文","这周有什么特别安排？一行一条，例如：&#10;周六下午三点和朋友打球&#10;周日早上有跑步比赛","搜索课程、教室、活动、作业、提醒","问我日程，或让我帮你改…","导入范围"];

;
/* === js/lang-new.js === */
// 翻译字典 3/3：v8.2 新增的界面文字（壁纸、更多页分组）。格式同 lang-ui.js：L(中文, 英文, 马来文)
(function(){var A=(window.I18N=window.I18N||[]);function L(z,e,m){A.push([z,e,m])}
L("壁纸","Wallpaper","Kertas dinding");
L("图案、渐变或你自己的照片","Patterns, gradients or your own photo","Corak, kecerunan atau foto anda sendiri");
L("蜜桃渐变","Peach glow","Cahaya pic");
L("无壁纸","No wallpaper","Tiada kertas dinding");
L("圆点图案","Dots","Titik");
L("方格图案","Grid","Grid");
L("斜纹图案","Stripes","Belang");
L("极光渐变","Aurora","Aurora");
L("我的照片","My photo","Foto saya");
L("选一张照片","Choose a photo","Pilih foto");
L("移除照片","Remove photo","Buang foto");
L("壁纸浓淡","Wallpaper strength","Kekuatan kertas dinding");
L("图案颜色会跟着你选的主题色走；照片只保存在这台设备上，不会上传，也不参与云同步。","Patterns follow your accent colour. Photos stay on this device only — never uploaded or synced.","Corak mengikut warna tema anda. Foto kekal pada peranti ini sahaja — tidak dimuat naik atau disegerakkan.");
L("这张照片太大，存不下，换一张小一点的试试。","That photo is too large to store. Try a smaller one.","Foto ini terlalu besar untuk disimpan. Cuba yang lebih kecil.");
L("图案、渐变或你的照片","Patterns, gradients or your photo","Corak, kecerunan atau foto anda");
L("AI 与工具","AI & tools","AI & alatan");
L("个性化","Personalise","Peribadikan");
L("课表与数据","Timetable & data","Jadual & data");
// —— 菜单 / 更多页 / 设置入口（v8.1 里这些靠离线翻译模型，没有模型时会一直显示中文）——
L("外观与显示","Appearance & display","Rupa & paparan");
L("主题色、深色、视图密度","Accent colour, dark mode, view density","Warna tema, mod gelap, ketumpatan paparan");
L("主题色、深色、日历、视图密度","Accent colour, dark mode, calendar, density","Warna tema, mod gelap, kalendar, ketumpatan");
L("课表与课程","Timetables & classes","Jadual & kelas");
L("多个课表、节次、课程","Multiple timetables, periods, classes","Berbilang jadual, waktu, kelas");
L("多个课表、节次、课程、拍照导入","Multiple timetables, periods, classes, photo import","Berbilang jadual, waktu, kelas, import foto");
L("通知与提醒","Notifications & reminders","Pemberitahuan & peringatan");
L("课前 / 作业提醒、手机权限","Class & homework reminders, phone permissions","Peringatan kelas & kerja rumah, kebenaran telefon");
L("课前 / 作业提醒、提示方式、手机权限","Class & homework reminders, alert style, phone permissions","Peringatan kelas & kerja rumah, gaya amaran, kebenaran telefon");
L("账号与同步","Account & sync","Akaun & segerak");
L("数据：分享与备份","Data: share & backup","Data: kongsi & sandaran");
L("链接 / .ics 分享、导出 / 导入备份","Link / .ics sharing, backup export / import","Perkongsian pautan / .ics, eksport / import sandaran");
L("链接、二维码、.ics、备份","Links, QR codes, .ics, backup","Pautan, kod QR, .ics, sandaran");
L("AI 助手","AI assistant","Pembantu AI");
L("一句话添加 · 拍照导入 · 整周重排","One-line add · Photo import · Re-plan the week","Tambah sebaris · Import foto · Susun semula minggu");
L("问问 Mochi","Ask Mochi","Tanya Mochi");
L("问日程、让 AI 帮你改（先预览，可撤销）","Ask about your schedule or let AI edit it (preview first, undoable)","Tanya tentang jadual atau minta AI mengubahnya (pratonton dahulu, boleh buat asal)");
L("搜索","Search","Cari");
L("课程、活动、作业、提醒","Classes, events, homework, reminders","Kelas, acara, kerja rumah, peringatan");
L("关于 Mochi","About Mochi","Tentang Mochi");
L("学习","Study","Belajar");
L("手动添加","Add manually","Tambah secara manual");
L("一句话 AI","One-line AI","AI sebaris");
L("还没有任何安排","Nothing scheduled yet","Belum ada apa-apa dijadualkan");
L("先把课表放进来，之后我来帮你排复习和运动","Add your timetable first — then I’ll help plan revision and exercise","Masukkan jadual dahulu — kemudian saya bantu susun ulang kaji dan senaman");
L("添加第一节课","Add your first class","Tambah kelas pertama");
L("一句话添加","Add with one line","Tambah sebaris");
L("复制本周手动安排 → 下周","Copy this week’s manual events → next week","Salin acara manual minggu ini → minggu depan");
L("清空本周手动安排…","Clear this week’s manual events…","Kosongkan acara manual minggu ini…");
L("回到今天","Back to today","Kembali ke hari ini");
L("更多操作","More actions","Lebih banyak tindakan");
L("科目","Subject","Subjek");L("无","None","Tiada");L("编辑科目","Edit subject","Edit subjek");L("添加科目","Add subject","Tambah subjek");
L("还没有科目。点右下角 ＋ 添加，之后就能一点选中～","No subjects yet. Tap ＋ to add one, then pick it with one tap~","Belum ada subjek. Ketik ＋ untuk tambah, kemudian pilih dengan satu ketikan~");
L("科目名，如：数学","Subject name, e.g. Maths","Nama subjek, cth: Matematik");
L("常用楼栋（可选）","Usual building (optional)","Bangunan biasa (pilihan)");L("常用教室（可选）","Usual room (optional)","Bilik biasa (pilihan)");L("常用老师（可选）","Usual teacher (optional)","Guru biasa (pilihan)");
L("保存","Save","Simpan");L("已经有这个科目了","This subject already exists","Subjek ini sudah wujud");
L("删除这个科目（不影响已有课程）","Delete this subject (existing lessons stay)","Padam subjek ini (kelas sedia ada kekal)");
L("从科目库选","Pick from subject library","Pilih dari pustaka subjek");
L("分钟"," min"," min");L(" 分钟"," min"," min");L(" 小时"," h"," j");L(" 分"," min"," min");
// 24 小时时间编辑器 / 完整 00:00–24:00 课表
L("结束于次日（跨午夜）","Ends next day (overnight)","Tamat hari berikutnya (lepas tengah malam)");
L("例如 22:00 → 次日 06:00","e.g. 22:00 → next day 06:00","cth. 22:00 → hari berikutnya 06:00");
L("时长（自动计算）","Duration (calculated automatically)","Tempoh (dikira automatik)");
L("快捷时长（可选，点一下 = 从开始时间往后算）","Quick durations (optional — tap to count from the start time)","Tempoh pantas (pilihan — ketik untuk kira dari masa mula)");
L("请选择有效时间","Please choose a valid time","Sila pilih masa yang sah");
L("请选择开始和结束时间","Please choose a start and an end time","Sila pilih masa mula dan masa tamat");
L("开始和结束时间不能相同。如果活动跨午夜，请勾选「结束于次日」","Start and end can't be the same. If the activity runs past midnight, tick “Ends next day”.","Masa mula dan tamat tidak boleh sama. Jika aktiviti melepasi tengah malam, tandakan “Tamat hari berikutnya”.");
L("结束时间早于开始时间。如果活动跨午夜（例如 22:00 → 次日 06:00），请勾选「结束于次日」","The end is earlier than the start. If the activity runs past midnight (e.g. 22:00 → next day 06:00), tick “Ends next day”.","Masa tamat lebih awal daripada masa mula. Jika aktiviti melepasi tengah malam (cth. 22:00 → hari berikutnya 06:00), tandakan “Tamat hari berikutnya”.");
L("活动最长 24 小时","An activity can be 24 hours at most","Aktiviti maksimum 24 jam");
L("结束时间要晚于开始时间","The end must be later than the start","Masa tamat mesti lebih lewat daripada masa mula");
L(" · ⚠ 与「"," · ⚠ overlaps “"," · ⚠ bertindih dengan “");
L("常用时间 从 ","Usual hours from ","Waktu biasa dari ");
L("课表始终显示完整的 00:00–24:00 并可上下滚动。这里选的是「常用时间」：课表默认滚动到的位置，以及 AI 自动安排时使用的时间范围。","The timetable always shows the full 00:00–24:00 and scrolls up and down. “Usual hours” is where it scrolls to by default, and the range the AI uses when it plans for you.","Jadual sentiasa memaparkan penuh 00:00–24:00 dan boleh digulung. “Waktu biasa” ialah kedudukan gulungan lalai, dan julat yang digunakan AI semasa merancang untuk anda.");
L("常用时间开始","Usual hours start","Waktu biasa mula");
L("常用时间结束","Usual hours end","Waktu biasa tamat");
L("个事件的时间无效，已跳过"," events have an invalid time and were skipped"," acara mempunyai masa tidak sah dan dilangkau");

// ===== v10.1.1 补全：向导 / 课表 / 月视图 / 任务 / 统计 / 提醒与切换音 / 离线 OCR / 设置 / 同步 =====
var P=(window.I18N_P=window.I18N_P||[]);
function P2(re,en,ms){P.push([re,en,ms])}

// —— 3 步极简向导 ——
L("欢迎来到 Mochi","Welcome to Mochi","Selamat datang ke Mochi");
L("日历习惯","Calendar habits","Tetapan kalendar");
L("挑个样子","Pick a look","Pilih gaya");
L("简洁好用的个人课表、任务与日程工具，数据默认保存在你的设备上。","A clean timetable, task and schedule tool. Your data stays on your device by default.","Alat jadual, tugasan dan rancangan masa yang ringkas. Data disimpan pada peranti anda secara lalai.");
L("选择语言","Choose language","Pilih bahasa");
L("之后可以随时在菜单或设置里更改。","You can change this anytime in the menu or Settings.","Anda boleh tukar bila-bila masa dalam menu atau Tetapan.");
L("不轮换","No rotation","Tiada kitaran");
L("每 2 周轮换","Every 2 weeks","Setiap 2 minggu");
L("每 3 周轮换","Every 3 weeks","Setiap 3 minggu");
L("每 4 周轮换","Every 4 weeks","Setiap 4 minggu");
L("课表轮换","Timetable rotation","Kitaran jadual");
L("挑个喜欢的主题和强调色，之后随时能在设置里改。","Pick a theme and accent colour — you can change them anytime in Settings.","Pilih tema dan warna aksen — boleh diubah bila-bila masa dalam Tetapan.");
L("开始使用","Get started","Mula guna");
L("下一步","Next","Seterusnya");
L("跳过","Skip","Langkau");

// —— 课表 / 视图 / 日编辑 / 月视图 ——
L("🖼️ 导出本周课表图片","🖼️ Export week as image","🖼️ Eksport minggu sebagai imej");
L("添加固定课程","Add fixed class","Tambah kelas tetap");
L("日期","Date","Tarikh");
L("全天事件","All-day event","Acara sepanjang hari");
L("全天","All day","Sepanjang hari");
L("挂在当天顶部，不占用具体时段","Shown at the top of the day without blocking a time slot","Dipaparkan di atas hari tanpa menyekat slot masa");
L("快捷时长（可选）","Quick durations (optional)","Tempoh pantas (pilihan)");
L("地点","Location","Lokasi");
L("链接","Link","Pautan");
L("备注","Notes","Nota");
L("做什么？例如：小组周会 / 数学复习","What is it? e.g. Team sync / Maths review","Apa aktiviti? cth. Mesyuarat / Ulang kaji");
L("可选，如：A101 / 会议室 / 诊所","Optional, e.g. A101 / Meeting room","Pilihan, cth. A101 / Bilik mesyuarat");
L("可选，如 https://…","Optional, e.g. https://…","Pilihan, cth. https://…");
L("可选备注","Optional notes","Nota pilihan");
L("课程或班次名称，如：高等数学 / 早班","Class or shift name, e.g. Calculus / Morning shift","Nama kelas atau syif, cth. Kalkulus / Syif pagi");
L("早上好 ☀️","Good morning ☀️","Selamat pagi ☀️");
L("中午好 ☀️","Good afternoon ☀️","Selamat tengah hari ☀️");
L("今天没有定时安排 ☕","No timed events today ☕","Tiada acara bermasa hari ini ☕");
L("今天没有具体时段的安排 ☕","No timed events today ☕","Tiada acara bermasa hari ini ☕");
L("这天还没有安排 ☕","Nothing scheduled this day ☕","Tiada jadual hari ini ☕");
L("还没有安排，点右上或 ＋ 开始添加","Nothing yet — tap ＋ to add something","Belum ada — ketik ＋ untuk tambah");
L("📝 近期任务","📝 Upcoming tasks","📝 Tugasan akan datang");
L("没有截止日期","No due date","Tiada tarikh akhir");
L("折叠周末列","Collapse weekends","Lipat hujung minggu");
L("展开周末列","Expand weekends","Kembang hujung minggu");
L("展开周末","Expand weekends","Kembang hujung minggu");
L("休","Off","Cuti");
L("本周","This week","Minggu ini");
L("上周","Last week","Minggu lepas");
L("下周","Next week","Minggu depan");
L("‹ 上周","‹ Prev week","‹ Minggu lepas");
L("下周 ›","Next week ›","Minggu depan ›");
L("删除系列","Delete series","Padam siri");
L("追加复制","Append copy","Salin tambahan");
L("已复制到下周","Copied to next week","Disalin ke minggu depan");
L("本周还没有手动安排可以复制","No manual events this week to copy","Tiada acara manual minggu ini untuk disalin");
L("本周没有手动安排","No manual events this week","Tiada acara manual minggu ini");
L("清空本周","Clear this week","Kosongkan minggu ini");
L("已清空本周手动安排","Cleared this week’s manual events","Acara manual minggu ini dikosongkan");
L("已保存并跳转至","Saved & jumped to ","Disimpan & lompat ke ");
L("已移至 周","Moved to ","Dipindah ke ");
L("已移至","Moved to ","Dipindah ke ");
L("已调整至","Resized to ","Diubah ke ");
L("」时间重叠，仍可保存","” — you can still save","” — masih boleh disimpan");
L("⚠️ 与「","⚠️ Overlaps “","⚠️ Bertindih dengan “");
L("撤销","Undo","Buat asal");
L("减 1 分钟","Minus 1 minute","Tolak 1 minit");
L("加 1 分钟","Plus 1 minute","Tambah 1 minit");
L("清除","Clear","Kosongkan");
L("确定","OK","OK");
L("请确认","Please confirm","Sila sahkan");
L("次日","next day ","hari berikutnya ");
L("继续","Continue","Teruskan");
L("编辑","Edit","Edit");
L("稍后","Later","Kemudian");

// —— 任务与统计 ——
L("任务","Tasks","Tugasan");
L("📝 任务与作业","📝 Tasks & homework","📝 Tugasan & kerja rumah");
L("任务与作业","Tasks & homework","Tugasan & kerja rumah");
L("＋ 新任务","＋ New task","＋ Tugasan baharu");
L("新任务","New task","Tugasan baharu");
L("修改任务","Edit task","Edit tugasan");
L("删除这条任务？","Delete this task?","Padam tugasan ini?");
L("全部类别","All categories","Semua kategori");
L("没有符合条件的任务～","No matching tasks","Tiada tugasan sepadan");
L("还没有任务，点上面的“＋ 新任务”记一条吧","No tasks yet — tap “＋ New task” above to add one","Belum ada tugasan — ketik “＋ Tugasan baharu” di atas");
L("🔍 搜索标题、分类、备注","🔍 Search title, category, notes","🔍 Cari tajuk, kategori, nota");
L("做什么？例如：提交周报 / 习题册 P23","What to do? e.g. Submit weekly report","Apa yang perlu dibuat? cth. Hantar laporan");
L("分类或科目（可选）","Category or subject (optional)","Kategori atau subjek (pilihan)");
L("📝 任务完成情况","📝 Task completion","📝 Kemajuan tugasan");
L("🗓️ 每天安排时长（小时）","🗓️ Scheduled hours per day","🗓️ Jam dijadualkan sehari");
L("还没有任务记录。","No tasks yet. ","Belum ada tugasan. ");
L("Chart.js 没加载到，图表暂时显示不了。","Chart.js didn’t load; charts are temporarily unavailable.","Chart.js tidak dimuatkan; carta sementara tidak tersedia.");
L("（含固定课程和重复活动，不含全天事件）。"," (includes fixed classes & repeats; excludes all-day events)."," (termasuk kelas tetap & ulangan; tidak termasuk acara sepanjang hari).");
L("统计范围为","Showing ","Julat: ");
L("· 昨天"," · yesterday"," · semalam");

// —— 设置与导航 ——
L("‹ 返回设置","‹ Settings","‹ Tetapan");
L("调整外观、课表、提醒与备份。","Customise appearance, timetables, reminders and backups.","Sesuaikan rupa, jadual, peringatan dan sandaran.");
L("视图密度","View density","Ketumpatan paparan");
L("周视图每小时的高度、日视图卡片的松紧","Hour height in week view and card spacing in day view","Ketinggian jam dalam paparan minggu dan jarak kad");
L("紧凑","Compact","Padat");
L("标准","Standard","Standard");
L("宽松","Roomy","Lega");
L("周视图时间吸附","Week view snap","Lekat masa paparan minggu");
L("点空白处新增或拖拽时对齐到几分钟","Rounding interval when tapping or dragging","Sela pembundaran semasa mengetik atau menyeret");
L("周视图里把周六、周日收窄","Narrow Saturday and Sunday columns in week view","Sempitkan lajur Sabtu dan Ahad");
L("列表里显示教室","Show room in list","Papar bilik dalam senarai");
L("列表里显示老师","Show teacher in list","Papar guru dalam senarai");
L("当前课表：","Current timetable: ","Jadual semasa: ");
L("。每个课表的安排、固定课、重复活动、任务都是分开的。",". Events, fixed classes, repeats and tasks are separate for each timetable.",". Acara, kelas tetap, ulangan dan tugasan adalah berasingan bagi setiap jadual.");
L("每周重复；用于固定课程、班次或例会。","Repeats weekly — great for classes, shifts or regular meetings.","Berulang setiap minggu — sesuai untuk kelas, syif atau mesyuarat.");
L("轮换只影响固定课程。重复活动按各自的起始日期计算。","Rotation only affects fixed classes. Repeating events follow their own start dates.","Kitaran hanya menjejaskan kelas tetap. Acara berulang mengikut tarikh mula sendiri.");
L("课表始终显示完整的 00:00–24:00 并可上下滚动。这里选的是「常用时间」：默认滚动位置与图片导出范围。","The grid always shows the full 00:00–24:00 and scrolls vertically. “Usual hours” sets the default scroll position and PNG export range.","Grid sentiasa memaparkan 00:00–24:00 dan boleh digulung. “Waktu biasa” menetapkan posisi gulungan lalai dan julat eksport PNG.");
L("常用时间已更新：","Usual hours updated: ","Waktu biasa dikemas kini: ");
L("常用时间 从","Usual hours from","Waktu biasa dari");
L("」及里面所有安排、课程、任务？不能恢复。（想保留请用“归档”）","” and all its events, classes and tasks? This cannot be undone. (Use Archive to keep it.)","” dan semua acara, kelas serta tugasannya? Tidak boleh dibuat asal.");
L("快捷工具","Quick tools","Alat pantas");
L("数据与关于","Data & about","Data & tentang");
L("语言","Language","Bahasa");
L("语言设置仅保存在当前设备。","Language preference is stored on this device only.","Pilihan bahasa hanya disimpan pada peranti ini.");
L("关闭提醒","Dismiss alert","Tutup makluman");

// —— 通知、提醒与切换提示音 ——
L("🔔 提醒时间","🔔 Timing","🔔 Masa peringatan");
L("课前 / 活动前提醒","Before start","Sebelum bermula");
L("上课、活动开始前多久提醒","How early to alert before a class or event","Berapa awal untuk memberi peringatan sebelum bermula");
L("活动结束 / 切换提醒与提示音","End / switch alerts & sound","Makluman tamat / tukar aktiviti & bunyi");
L("当前活动时间到、或需要切换到下一个活动时弹出提醒并播放提示音","Alert with a chime when an activity ends or it’s time to switch to the next one","Beri amaran dengan bunyi apabila aktiviti tamat atau masa untuk bertukar");
L("切换提示音","Transition tone","Nada peralihan");
L("网页打开时播放；静音模式下不会发声","Plays while the page is open; silent when muted","Dimainkan semasa halaman dibuka; senyap jika mod bisu");
L("清脆三连音（推荐）","Bright chime (recommended)","Loceng ceria (disyorkan)");
L("柔和铃声","Soft bell","Loceng lembut");
L("简短提示音","Short beep","Bip ringkas");
L("🔊 试听切换提示音","🔊 Preview tone","🔊 Uji nada");
L("任务截止提醒","Task deadline alerts","Peringatan tarikh akhir tugasan");
L("任务截止当天提醒一次","Remind once on the due date","Ingat sekali pada tarikh akhir");
L("截止当天几点提醒","Alert time on due date","Masa peringatan pada tarikh akhir");
L("截止前一晚 20:00 也提醒","Also remind the night before at 20:00","Juga ingat malam sebelumnya jam 20:00");
L("声音 / 振动","Sound / vibration","Bunyi / getaran");
L("手机 App：改了之后新排的提醒生效；网页版由浏览器决定","Phone app: applies to newly scheduled alerts; web follows browser settings","App telefon: digunakan pada makluman baharu; web mengikut tetapan pelayar");
L("声音 + 振动","Sound + vibrate","Bunyi + getar");
L("仅振动","Vibrate only","Getar sahaja");
L("静音（只在通知栏显示）","Silent (banner only)","Senyap (pemberitahuan sahaja)");
L("发一条测试通知","Send test notification","Hantar pemberitahuan ujian");
L("网页版：页面开着时会弹出顶部提醒并播放提示音。装成手机 App 后会用系统闹钟，App 关掉也会响。","Web: shows a top banner and plays sound while open. In the phone app, system alarms fire even when closed.","Web: memaparkan sepanduk atas dan memainkan bunyi semasa dibuka. Dalam app telefon, penggera sistem berbunyi walaupun ditutup.");
L("⏰ 检查「精确闹钟」权限","⏰ Check exact alarm permission","⏰ Semak kebenaran penggera tepat");
L("手机收不到准时提醒？看这里","Not getting alerts on time?","Tidak menerima makluman tepat masa?");
L("允许通知","Allow notifications","Benarkan pemberitahuan");
L("：系统设置 → 应用 → Mochi → 通知，全部打开。",": System Settings → Apps → Mochi → Notifications (turn all on).",": Tetapan → Aplikasi → Mochi → Pemberitahuan (hidupkan semua).");
L("精确闹钟","Exact alarms","Penggera tepat");
L("（Android 12 及以上）：系统设置 → 应用 → Mochi → 「闹钟和提醒」，打开。"," (Android 12+): System Settings → Apps → Mochi → Alarms & reminders (allow)."," (Android 12+): Tetapan → Aplikasi → Mochi → Penggera & peringatan.");
L("电池优化","Battery optimisation","Pengoptimuman bateri");
L("：系统设置 → 电池 → Mochi → 选“不受限制”或“允许后台活动”。",": System Settings → Battery → Mochi → Unrestricted / allow background.",": Tetapan → Bateri → Mochi → Tanpa had / benarkan latar belakang.");
L("设置完成后重新打开一次 Mochi，提醒会重新排好。","Re-open Mochi after changing settings so reminders reschedule.","Buka semula Mochi selepas ubah tetapan untuk menjadual semula peringatan.");
L("不提醒","Off","Tutup");
L("5 分钟前","5 min before","5 min sebelum");
L("10 分钟前","10 min before","10 min sebelum");
L("15 分钟前","15 min before","15 min sebelum");
L("30 分钟前","30 min before","30 min sebelum");
L("1 小时前","1 hour before","1 jam sebelum");
L("🔔 通知已开启","🔔 Notifications enabled","🔔 Pemberitahuan diaktifkan");
L("🔕 通知被浏览器禁用","🔕 Blocked by browser","🔕 Disekat oleh pelayar");
L("通知被禁用了：请在浏览器地址栏左边的站点设置里改成“允许”。","Notifications are blocked — allow them in your browser site settings.","Pemberitahuan disekat — benarkan dalam tetapan laman pelayar.");
L("这个浏览器不支持系统通知，但页面打开时仍会显示顶部提醒并播放提示音。装成手机 App 后会用系统通知。","Browser notifications aren’t supported, but top banners & chimes still work while open.","Pemberitahuan pelayar tidak disokong, tetapi sepanduk atas & bunyi tetap berfungsi.");
L("🔔 时间到了！切换下一个活动","🔔 Time’s up — switch to next activity","🔔 Masa tamat — tukar ke aktiviti seterusnya");
L("「高等数学」已结束 → 现在开始「小组讨论」（试听示例）","“Calculus” ended → Starting “Team discussion” (preview)","“Kalkulus” tamat → Mula “Perbincangan” (pratonton)");
L("」已结束 → 现在开始「","” ended → Starting “","” tamat → Mula “");
L("⏰ 时间到了：「","⏰ Time’s up: “","⏰ Masa tamat: “");
L("」已结束","” ended","” tamat");
L("▶️ 活动开始：","▶️ Starting: ","▶️ Bermula: ");
L("📝 任务今天截止","📝 Task due today","📝 Tugasan tamat hari ini");
L("📝 任务明天截止","📝 Task due tomorrow","📝 Tugasan tamat esok");
L("已到点","Time’s up","Masa tamat");
L("提醒内容","Reminder text","Teks peringatan");
L("时间","Time","Masa");
L("今天截止","due today","tamat hari ini");
L("逾期","overdue","lewat");
L("📝 任务：","📝 Tasks: ","📝 Tugasan: ");
L("这是一条测试通知","This is a test notification","Ini ialah pemberitahuan ujian");
L("提醒（声音 + 振动）","Alerts (Sound + vibrate)","Makluman (Bunyi + getar)");
L("上课、活动、切换与任务提醒","Class, event, switch and task alerts","Makluman kelas, acara, pertukaran & tugasan");
L("提醒（仅振动）","Alerts (Vibrate only)","Makluman (Getar sahaja)");
L("只振动，不响铃","Vibrate without sound","Getar tanpa bunyi");
L("提醒（静音）","Alerts (Silent)","Makluman (Senyap)");
L("只在通知栏显示","Banner only","Sepanduk sahaja");
L("这是一条测试通知（约 3 秒后）","Test notification (in ~3 seconds)","Pemberitahuan ujian (~3 saat lagi)");
L("已发出，3 秒后看通知栏。没响的话看下面的“收不到准时提醒”。","Scheduled — check your notifications in 3 seconds.","Dijadualkan — semak pemberitahuan dalam 3 saat.");
L("精确闹钟权限已开启 ✓","Exact alarm permission granted ✓","Kebenaran penggera tepat diberikan ✓");
L("这台设备不需要单独设置（或系统版本较旧）。","Not needed on this device.","Tidak diperlukan pada peranti ini.");
L("精确闹钟没开：马上打开系统设置页，请把 Mochi 的“闹钟和提醒”打开。","Exact alarms are off — opening settings so you can allow them.","Penggera tepat mati — membuka tetapan untuk membenarkannya.");

// —— 本机离线 OCR 拍照导入 ——
L("📷 拍照导入课表（本机离线识别）","📷 Import timetable from photo (offline OCR)","📷 Import jadual dari foto (OCR luar talian)");
L("本机 OCR 免费识别，图片仅在当前设备处理、不会上传。识别结果可逐项核对和修改，确认后才会写入。","Free on-device OCR — your photo never leaves this device. Review and edit every item before saving.","OCR percuma pada peranti — foto tidak pernah keluar dari peranti. Semak setiap item sebelum simpan.");
L("本机免费识别，图片不上传","Free offline OCR, stays on device","OCR percuma luar talian");
L("课表上的文字","Text on timetable","Teks pada jadual");
L("对“星期在上、时间在左”的网格课表效果最好；首次使用需联网下载一次识别引擎（约 10–15 MB），之后可离线使用。","Works best on grids with days across the top and times on the left. First use downloads ~10–15 MB once, then works offline.","Paling sesuai untuk jadual grid. Guna pertama memuat turun ~10–15 MB sekali, kemudian berfungsi luar talian.");
L("本机 OCR 模块未加载，请刷新页面或手动添加课程。","Offline OCR module didn’t load. Refresh the page or add classes manually.","Modul OCR tidak dimuatkan. Muat semula halaman atau tambah kelas secara manual.");
L("下载本机 OCR","Download offline OCR","Muat turun OCR luar talian");
L("开始下载","Download","Muat turun");
L("没识别到课程。拍得更正、更清晰些，或手动添加。","No classes found. Try a straighter, clearer photo or add manually.","Tiada kelas ditemui. Cuba foto yang lebih jelas atau tambah secara manual.");
L("请对照上面的图片逐项核对，可以直接修改；把握较低的已自动取消勾选。","Compare against the photo above and edit as needed; low-confidence items are unchecked.","Bandingkan dengan foto di atas dan edit jika perlu; item keyakinan rendah dinyahpilih.");
L("识别引擎没能加载（首次使用需要联网下载）。请检查网络，或手动添加。","Couldn’t load the OCR engine (internet is needed once). Check your connection or add manually.","Enjin OCR gagal dimuatkan (perlu internet sekali). Semak rangkaian atau tambah manual.");
L("。拍得更正、更清晰些，或手动添加。",". Try a straighter, clearer photo or add manually.",". Cuba foto yang lebih jelas atau tambah secara manual.");
L("节课的名称或时间不对（结束要晚于开始）。请先改好，或取消勾选。"," class(es) have invalid names or times (end must be after start). Fix or uncheck them."," kelas mempunyai nama atau masa tidak sah. Betulkan atau nyahpilih.");
L("清空并替换","Replace all","Ganti semua");
L("已取消。","Cancelled.","Dibatalkan.");
L("正在准备本机 OCR…","Preparing offline OCR…","Menyediakan OCR luar talian…");
L("正在加载识别引擎…","Loading OCR engine…","Memuatkan enjin OCR…");

// —— 导入 / 导出 / 备份 / 搜索 / 同步 / 科目 / 手机日历 ——
L("📥 导入日历 (.ics)","📥 Import calendar (.ics)","📥 Import kalendar (.ics)");
L("📥 导入日历文件","📥 Import calendar file","📥 Import fail kalendar");
L("导入未来 4 周","Next 4 weeks","4 minggu akan datang");
L("导入未来 8 周","Next 8 weeks","8 minggu akan datang");
L("导入未来 16 周","Next 16 weeks","16 minggu akan datang");
L("导入","Import","Import");
L("导出（含附件）","Export (with files)","Eksport (dengan fail)");
L("覆盖导入","Overwrite","Tulis ganti");
L("普通备份只含文字数据，","Standard backup stores text only — ","Sandaran biasa menyimpan teks sahaja — ");
L("不含任务 / 课程附件","without task/class attachments","tanpa lampiran tugasan/kelas");
L("；要连附件一起带走，请用“导出（含附件）”。",". Use “Export (with files)” to include attachments.",". Guna “Eksport (dengan fail)” untuk sertakan lampiran.");
L("分享 = 把当前课表的固定课程压成一个链接 / 二维码，朋友打开就能导入为新课表。.ics 可导入 Google / Apple 日历（假期会自动排除）。","Share turns your fixed classes into a link / QR code. .ics exports to Google / Apple Calendar (holidays excluded).","Kongsi menukar kelas tetap kepada pautan / kod QR. .ics boleh diimport ke Google / Apple Calendar.");
L("写入 = 把未来 4 周的课程和活动放进手机的系统日历；再写一次会先删掉上次写入的，不会重复。","Write adds the next 4 weeks to your phone calendar; writing again replaces the previous batch.","Tulis menambah 4 minggu akan datang ke kalendar telefon; menulis semula menggantikan yang lama.");
L("文件超过 3MB，太大了","File exceeds 3 MB","Fail melebihi 3 MB");
L("这不是 .ics 日历文件","Not a valid .ics calendar file","Bukan fail kalendar .ics yang sah");
L("文件里没有事件","No events found in file","Tiada acara dalam fail");
L("读取文件失败","Failed to read file","Gagal membaca fail");
L("（无标题）","(Untitled)","(Tanpa tajuk)");
L("已经有同样的假期","Holiday already exists","Cuti sudah wujud");
L("全天事项：勾选 = 加为假期","All-day event: check to add as holiday","Acara sepanjang hari: tanda untuk tambah sebagai cuti");
L("已经有同样的安排，跳过","Already exists — skipped","Sudah wujud — dilangkau");
L("已经导出","Exported","Dieksport");
L("已导出图片：","Exported image: ","Imej dieksport: ");
L("导出图片失败：","Image export failed: ","Gagal eksport imej: ");
L("链接较长，建议用「系统分享」。","Link is long — try System Share.","Pautan panjang — cuba Kongsi Sistem.");
L("导入分享课表","Import shared timetable","Import jadual dikongsi");
L("已导出（不含附件）。请把文件存好，例如传到云盘。","Exported (text only). Keep the file safe.","Dieksport (teks sahaja). Simpan fail dengan selamat.");
L("附件功能没加载（缺少 Dexie 库），只能导出普通备份。","Attachments unavailable (Dexie missing); text-only backup available.","Lampiran tidak tersedia; sandaran teks sahaja.");
L("正在打包附件…","Packaging attachments…","Membungkus lampiran…");
L("搜索课程、地点、活动、任务、提醒","Search classes, locations, events, tasks, reminders","Cari kelas, lokasi, acara, tugasan, peringatan");
L("输入关键字，例如：数学 / 地点 / 老师 / 备注 / 任务名","Search by keyword, e.g. Maths / location / teacher / notes / task","Cari kata kunci, cth. Matematik / lokasi / guru / nota");
L("前后 52 周内未找到该重复活动（可能已结束或被跳过）","No occurrence found within ±52 weeks","Tiada acara ditemui dalam ±52 minggu");
L("只显示前 40 条，请缩小关键字","Showing first 40 results — refine your search","Memaparkan 40 hasil pertama — perhalusi carian");
L("没找到“","No matches for “","Tiada padanan untuk “");
L("退出登录。\n\n要同时清除这台设备上的数据吗？（数据仍保存在云端，适合公用电脑）","Sign out.\n\nAlso clear data on this device? (Cloud data remains safe — good for shared devices.)","Log keluar.\n\nPadam data pada peranti ini juga? (Data awan kekal selamat.)");
L("清除本机","Clear device","Padam peranti");
L("保留本机","Keep on device","Kekalkan");
L("发现云端数据","Cloud data found","Data awan ditemui");
L("云端已经有这个账号的数据了。\n选择要保留的版本：","This account already has data in the cloud.\nChoose which copy to keep:","Akaun ini sudah ada data di awan.\nPilih versi untuk disimpan:");
L("用云端覆盖本机","Use cloud copy","Guna data awan");
L("用本机覆盖云端","Use device copy","Guna data peranti");
L("同步冲突","Sync conflict","Konflik segerak");
L("用云端版本","Use cloud","Guna awan");
L("保留本机版本","Keep device","Kekalkan peranti");
L("固定课程","Fixed classes","Kelas tetap");
L("课表列表","Timetable list","Senarai jadual");
L("完成记录","Completion log","Rekod siap");
L("那一周的安排"," week schedule"," jadual minggu");
L("某一周的安排","A week’s schedule","Jadual satu minggu");
L("已同步","Synced","Disegerakkan");
L("同步改名","Rename classes too","Tukar nama kelas juga");
L("不改","Keep as is","Kekalkan");
L("导入手机日历","Import phone calendar","Import kalendar telefon");
L("正在写入…","Writing…","Menulis…");
L("把已有的「","Also rename existing “","Tukar nama kelas sedia ada “");
L("」课程也改成「","” classes to “","” kepada “");
L("从科目库删除「","Delete “","Padam “");
L("安装成 App","Install as an app","Pasang sebagai app");
L("添加到主屏幕，离线也能打开","Add to home screen, works offline","Tambah ke skrin utama, guna luar talian");
L("关于 Mochi","About Mochi","Tentang Mochi");
L("版本信息与隐私说明","Version & privacy info","Info versi & privasi");
L("切换到亮色模式","Switch to light mode","Tukar ke mod cerah");
L("切换到暗色模式","Switch to dark mode","Tukar ke mod gelap");
L("当前：暗色","Current: Dark","Semasa: Gelap");
L("当前：亮色","Current: Light","Semasa: Cerah");
L("导出本周课表图片","Export week as image","Eksport minggu sebagai imej");
L("生成 PNG 图片保存或分享","Save or share a PNG image","Simpan atau kongsi imej PNG");
L("管理固定课表","Manage fixed timetable","Urus jadual tetap");
L("节次、课程、多个课表","Periods, courses, timetables","Waktu, kelas, jadual");
L("分享与备份","Share & backup","Kongsi & sandaran");
L("课前 / 任务提醒、提示方式、手机权限","Class & task alerts, style, permissions","Peringatan kelas & tugasan, gaya, kebenaran");
L("日期不对","Invalid date","Tarikh tidak sah");
L("截止","Due ","Tamat ");
L("无截止日期","No due date","Tiada tarikh akhir");
L("这周是第几周","Which week is this","Minggu ke berapa");
L("导入范围","Import range","Julat import");
L("课程、活动、任务、提醒","Classes, events, tasks, reminders","Kelas, acara, tugasan, peringatan");
L("本机 OCR 模块未加载，请刷新页面或手动添加。","Offline OCR module didn’t load. Refresh or add manually.","Modul OCR tidak dimuatkan. Muat semula atau tambah manual.");
L("导出失败：","Export failed: ","Eksport gagal: ");
L("· 第","· Wk ","· M");

// —— 正则动态模式 ——
P2(/📌 今天还有 (\d+) 件事要完成，加油！/g,"📌 $1 item(s) left today — you’ve got this!","📌 $1 lagi hari ini — teruskan!");
P2(/清空本周的 (\d+) 项手动安排？\n（固定课表和重复活动不受影响，清空后无法恢复）/g,"Clear $1 manual event(s) this week?\n(Fixed classes and repeats stay untouched. This cannot be undone.)","Kosongkan $1 acara manual minggu ini?\n(Kelas tetap dan ulangan tidak terjejas.)");
P2(/任务共 (\d+) 项：完成 (\d+)（(\d+)%）(?:，逾期 (\d+))?。/g,function(_,a,b,c,d){return a+" task(s): "+b+" done ("+c+"%)"+(d?", "+d+" overdue":"")+". "},function(_,a,b,c,d){return a+" tugasan: "+b+" siap ("+c+"%)"+(d?", "+d+" lewat":"")+". "});
P2(/共安排 ([\d.]+) 小时。/g,"$1 h scheduled.","$1 j dijadualkan.");
P2(/休息 (\d+) 分钟，下一个是「/g,"Break $1 min — next: “","Rehat $1 min — seterusnya: “");
P2(/(\d+) 门固定课/g,"$1 fixed class(es)","$1 kelas tetap");
P2(/(\d+) 周循环/g,"$1-week rotation","kitaran $1 minggu");
P2(/这周是第 (\d+) 周/g,"This week: Week $1","Minggu ini: Minggu $1");
P2(/· 第(\d+)周/g,"· Week $1","· Minggu $1");
P2(/第(\d+)节/g,"P$1","W$1");
P2(/(\d+) 天后/g,"in $1d","$1 hari lagi");
P2(/(\d+) 个附件/g,"$1 file(s)","$1 fail");
P2(/识别到 (\d+) 节课（平均把握 (\d+)%）/g,"Found $1 class(es) (avg confidence $2%)","Ditemui $1 kelas (keyakinan $2%)");
P2(/正在下载识别数据 (\d+)%（只下载一次）…/g,"Downloading OCR data $1% (once only)…","Memuat turun data OCR $1%…");
P2(/正在识别 (\d+)%…/g,"Reading image $1%…","Membaca imej $1%…");
P2(/会先清空现有的 (\d+) 节固定课程，确定？/g,"This will clear $1 existing fixed class(es). Continue?","Ini akan memadam $1 kelas tetap sedia ada. Teruskan?");
P2(/已加入 (\d+) 节课/g,"Added $1 class(es)","Ditambah $1 kelas");
P2(/已导入 (\d+) 项/g,"Imported $1 item(s)","Diimport $1 item");
P2(/从手机日历导入 (\d+) 项活动？/g,"Import $1 event(s) from phone calendar?","Import $1 acara dari kalendar telefon?");
P2(/已写入 (\d+) 项到「/g,"Wrote $1 item(s) to “","Ditulis $1 item ke “");
P2(/，失败 (\d+)/g,", $1 failed",", $1 gagal");
P2(/已删掉上次写入的 (\d+)/g,"Removed $1 previously written","Dipadam $1 yang ditulis sebelum ini");
P2(/有 (\d+) 项数据在这台设备和云端都被改过了：/g,"$1 item(s) changed on both this device and the cloud: ","$1 item berubah di peranti dan awan: ");
P2(/已导出，含 (\d+) 个附件。文件可能比较大，请存好。/g,"Exported with $1 attachment(s). Keep the file safe.","Dieksport dengan $1 lampiran. Simpan fail dengan selamat.");
P2(/每月第 (\d+) 个周([一二三四五六日])/g,"Monthly (week $1)","Bulanan (minggu $1)");
P2(/每月最后一个周([一二三四五六日])/g,"Monthly (last weekday)","Bulanan (akhir bulan)");
P2(/每 (\d+) 周重复/g,"Every $1 weeks","Setiap $1 minggu");
P2(/收到分享的课表「([^」]+)」（(\d+) 节课）。\n导入为一个新课表？（不会改动你现有的课表）/g,"Received shared timetable “$1” ($2 classes).\nImport as a new timetable? (Your existing one won’t change.)","Terima jadual dikongsi “$1” ($2 kelas).\nImport sebagai jadual baharu?");
P2(/开始（约 (\d+) 分钟后）/g,"starts (in ~$1 min)","bermula (~$1 min lagi)");
P2(/· 还剩 (\d+) 分钟/g,"· $1 min left","· $1 min lagi");
P2(/(\d+) 项/g,"$1 item(s)","$1 item");
})();

;
/* === js/lang-onb.js === */
// 翻译字典：v8.9.7 新手引导（欢迎 / 空间 / 功能介绍）。格式：L(中文, 英文, 马来文)
(function(){var A=(window.I18N=window.I18N||[]);function L(z,e,m){A.push([z,e,m])}
L("🌍 你的空间","🌍 Your spaces","🌍 Ruang anda");
L("🪄 一点小魔法","🪄 A little magic","🪄 Sedikit keajaiban");
L("📥 先把课表放进来","📥 Bring in your timetable","📥 Bawa masuk jadual anda");
L("多一点时间，留给重要的事。","A little more time for what matters.","Sedikit lebih masa untuk perkara yang penting.");
L("认识 Mochi：陪你学习、工作和过好每一天的温暖小伙伴。","Meet Mochi, your cozy companion for study, work and everyday life.","Kenali Mochi, teman selesa anda untuk belajar, bekerja dan kehidupan seharian.");
L("选择你的语言","Choose your language","Pilih bahasa anda");
L("之后可以随时在设置里更改。","You can change this anytime in Settings.","Anda boleh ubah ini bila-bila masa di Tetapan.");
L("你为什么来这里？","What brings you here?","Apa yang membawa anda ke sini?");
L("想选几个都可以。一份课表，装下生活的每一面。","Pick as many as you like. One timetable, every side of your life.","Pilih seberapa banyak yang anda suka. Satu jadual untuk setiap sisi kehidupan anda.");
L("大计划，小步骤。","Big plans, tiny steps.","Rancangan besar, langkah kecil.");
L("告诉 Mochi 你的目标，我们帮你找时间，不会背着你改日程。","Tell Mochi your goal. We’ll help you find time for it, without moving plans behind your back.","Beritahu Mochi matlamat anda. Kami bantu cari masa untuknya, tanpa mengubah rancangan di belakang anda.");
L("AI 帮你排","AI helps you plan","AI bantu anda merancang");
L("拍照导入课表、一句话添加、整周重排：先给方案，你确认才写入。","Import a timetable from a photo, add things in one sentence, or re-plan the week. Mochi only proposes — you confirm.","Import jadual dari foto, tambah dengan satu ayat, atau susun semula minggu. Mochi hanya mencadangkan — anda mengesahkan.");
L("学习、工作、生活","Study, work and life","Belajar, kerja dan kehidupan");
L("一份课表装下所有，随时切换。","One timetable for everything, switch anytime.","Satu jadual untuk semuanya, tukar bila-bila masa.");
L("你说了算","You’re in control","Anda yang tentukan");
L("数据默认只存在你的设备上，登录后才会同步。","Your data stays on your device unless you sign in to sync.","Data anda kekal pada peranti kecuali anda log masuk untuk segerak.");
L("你最想做的一件事是什么？（可选）","What’s something you’d love to do? (optional)","Apa yang anda ingin lakukan? (pilihan)");
L("先记一下就好，现在不会加进课表。","Just a thought for now. Nothing gets added to your timetable yet.","Sekadar buah fikiran buat masa ini. Tiada apa ditambah ke jadual anda.");
L("例如：每周练三次羽毛球","e.g. Play badminton three times a week","cth: Main badminton tiga kali seminggu");
L("已记下你的想法：","Noted your idea:","Idea anda dicatat:");
L("开始吧","Let’s begin","Mari mulakan");
L("🔊 提示方式","🔊 Alert style","🔊 Cara makluman");
})();

;
/* === js/lang-ocr.js === */
// 翻译字典：本机 OCR（课表照片，v8.9.7）。格式：L(中文, 英文, 马来文)
(function(){var A=(window.I18N=window.I18N||[]);function L(z,e,m){A.push([z,e,m])}
L("📷 拍照 / 选择课表图片","📷 Take a photo / choose a timetable image","📷 Ambil foto / pilih imej jadual");
L("← 重新选择图片","← Choose another photo","← Pilih foto lain");
L("☁️ 云端 AI（更准）","☁️ Cloud AI (more accurate)","☁️ AI awan (lebih tepat)");
L("🔤 本机 OCR（免费 · 图片不上传）","🔤 On-device OCR (free · photo stays here)","🔤 OCR pada peranti (percuma · foto kekal di sini)");
L("课表上的文字：","Text on the timetable:","Teks pada jadual:");
L("识别方式","Recognition method","Kaedah pengecaman");
L("本机 OCR 免费，图片只在这台设备上处理，不会上传；第一次要下载识别引擎。对“星期在上、时间在左”的网格课表最有效。识别难免出错，所以每一项都要你核对，也可以直接修改。","On-device OCR is free and the photo is only processed on this device and never uploaded; the first use downloads the recognition engine. It works best on grid timetables (days across the top, times down the left). Recognition makes mistakes, so you check every item and can edit it directly.","OCR pada peranti adalah percuma dan foto hanya diproses pada peranti ini, tidak dimuat naik; kali pertama ia memuat turun enjin pengecaman. Paling berkesan untuk jadual grid (hari di atas, masa di kiri). Pengecaman boleh silap, jadi anda semak setiap item dan boleh mengeditnya terus.");
L("本机 OCR 第一次使用要下载识别引擎和语言包（约 10–15 MB，只下载一次，之后可离线用）。图片始终只在这台设备上处理，不会上传。现在开始吗？","The first use of on-device OCR downloads the recognition engine and language data (about 10–15 MB, once only, then it works offline). The photo is always processed on this device and never uploaded. Start now?","Kali pertama OCR pada peranti memuat turun enjin pengecaman dan data bahasa (kira-kira 10–15 MB, sekali sahaja, kemudian boleh guna luar talian). Foto sentiasa diproses pada peranti ini dan tidak dimuat naik. Mulakan sekarang?");
L("已取消。","Cancelled.","Dibatalkan.");
L("正在准备本机 OCR…","Preparing on-device OCR…","Menyediakan OCR pada peranti…");
L("正在加载识别引擎…","Loading the recognition engine…","Memuatkan enjin pengecaman…");
L("正在下载识别数据 ","Downloading recognition data ","Memuat turun data pengecaman ");
L("%（只下载一次）…","% (once only)…","% (sekali sahaja)…");
L("正在识别 ","Recognising ","Mengecam ");
L("%…","%…","%…");
L("识别引擎没能加载（第一次需要联网下载）。请检查网络，或改用云端 AI。","The recognition engine could not load (the first use needs the internet). Check your connection or switch to Cloud AI.","Enjin pengecaman tidak dapat dimuatkan (kali pertama perlu internet). Semak sambungan atau tukar kepada AI awan.");
L("本机 OCR 出错了：","On-device OCR failed: ","OCR pada peranti gagal: ");
L("。可以改用云端 AI，或手动添加。",". You can switch to Cloud AI or add lessons by hand.",". Anda boleh tukar kepada AI awan atau tambah secara manual.");
L("没找到时间栏，时间是我猜的，请务必改成正确的。","No time column found, so the times are guesses — please fix them.","Lajur masa tidak ditemui, jadi masa adalah tekaan — sila betulkan.");
L("这张图按“一行一节”来识别。","This photo was read as one lesson per line.","Foto ini dibaca sebagai satu pelajaran setiap baris.");
L("相邻同名或跨行的课已合并成一节。","Adjacent same-name or multi-row lessons were merged into one.","Pelajaran bersebelahan dengan nama sama atau merentas baris telah digabungkan.");
L("图里认出的文字太少。","Very little text was recognised in the photo.","Sangat sedikit teks dikenali dalam foto.");
L("没识别到课程。拍得再正、再清楚一点，或改用云端 AI。","No lessons found. Try a straighter, clearer photo, or switch to Cloud AI.","Tiada pelajaran ditemui. Cuba foto yang lebih lurus dan jelas, atau tukar kepada AI awan.");
L("识别到 ","Found ","Ditemui ");
L(" 节课（平均把握 "," lessons (average confidence "," pelajaran (keyakinan purata ");
L("%）。","%). ","%). ");
L("请对照上面的图片逐项核对，可以直接修改；把握较低的已经取消勾选。","Check each one against the photo above and edit freely; low-confidence ones are already unticked.","Semak setiap satu dengan foto di atas dan edit dengan bebas; yang kurang yakin sudah dinyahtanda.");
L("没有放进课表的文字（","Text that was not placed (","Teks yang tidak diletakkan (");
L("你选的课表图片","The timetable photo you chose","Foto jadual yang anda pilih");
L("加入这一节","Add this lesson","Tambah pelajaran ini");
L("课程名称","Lesson name","Nama pelajaran");
L("时间是猜的，请改成正确的","The time is a guess — please fix it","Masa ini tekaan — sila betulkan");
L("识别把握较低（","Low confidence (","Keyakinan rendah (");
L("%），请核对","%) — please check","%) — sila semak");
L(" 节课的名称或时间不对（结束要晚于开始）。请先改好，或取消勾选。"," lessons have a missing name or a wrong time (the end must be after the start). Fix them or untick them first."," pelajaran tiada nama atau masa salah (tamat mesti selepas mula). Betulkan atau nyahtanda dahulu.");
L("已加入 "," Added ","Ditambah ");
L(" 节课"," lessons"," pelajaran");
L(" 拍照可以改用上面的「本机 OCR」（免费，图片不上传）。"," For photos you can switch to “On-device OCR” above (free, the photo is not uploaded)."," Untuk foto anda boleh tukar kepada “OCR pada peranti” di atas (percuma, foto tidak dimuat naik).");
})();

;
/* === js/i18n.js === */
// 界面语言：en（默认）/ zh（华文）/ ms（马来文）。
// 做法：代码和页面里的文字原样保留中文（zh 就是原文）；选了 en / ms 时，这里在“显示出来的那一刻”把文字换成译文。
// 好处：数据里存的东西（课程类型、科目名…）不会被翻译破坏，切换语言也不会丢数据。
// 切换语言 = 记住选择 + 刷新页面。选择只存在这台设备（键名 ui-lang，不参与云同步）。
(function(){
  var NAMES={en:'English',zh:'中文',ms:'Bahasa Melayu'},lang='en';
  try{lang=localStorage.getItem('ui-lang')||'en'}catch(e){}
  if(!NAMES[lang])lang='en';
  window.LANG=lang;window.LANG_NAMES=NAMES;
  document.documentElement.lang=lang==='zh'?'zh-CN':lang;
  window.setLang=function(l){try{localStorage.setItem('ui-lang',l)}catch(e){}location.reload()};
  // 语言按钮（设置页、向导、菜单里共用）
  window.mkLangChips=function(box){
    box.innerHTML='';
    Object.keys(NAMES).forEach(function(k){
      var b=document.createElement('button');b.className='chip'+(k===lang?' on':'');b.textContent=NAMES[k];
      b.setAttribute('lang',k==='zh'?'zh-CN':k);b.onclick=function(){if(k!==lang)window.setLang(k)};box.appendChild(b)})};
  window.tr=function(s){return s};
  if(lang==='zh')return;                         // 华文 = 原文，什么都不用做

  var CJK=/[\u4e00-\u9fff\u3000-\u303f\uff01\uff08\uff09\uff0c\uff1a\uff1b\uff1f]/,IDX=lang==='en'?1:2;
  var M=Object.create(null),XM=Object.create(null),PAT=[],keys=[];
  function load(){
    (window.I18N||[]).forEach(function(r){if(r[IDX]!==undefined){M[r[0]]=r[IDX];keys.push(r[0])}});
    (window.I18N_X||[]).forEach(function(r){if(r[IDX]!==undefined)XM[r[0]]=r[IDX]});
    (window.I18N_P||[]).forEach(function(p){var rep=p[IDX];if(rep!==undefined)PAT.push([p[0],rep])});
    keys.sort(function(a,b){return b.length-a.length});
    window.I18N=window.I18N_X=window.I18N_P=null}
  load();

  // ---- 词典里没有的界面文字：用开源 / 内置翻译模型现翻，译文缓存在本机（只翻 js/lang-static.js 里的写死文字，用户自己写的内容不动）----
  // ① Chrome 内置 Translator API（本机离线模型，免费）② 没有的话 transformers.js + Helsinki-NLP/opus-mt-zh-en（约 100MB，首次会先询问）。
  // 马来文：只有 ① 支持时才译成马来文；否则暂时显示英文。
  var MT={},ST=null,Q=[],QS={},FAIL={},MTK='i18n-mt-'+lang,busy=false,tmr=0,eng=null,engDone=false;
  try{MT=JSON.parse(localStorage.getItem(MTK)||'{}')||{}}catch(e){MT={}}
  if(window.I18N_STATIC){ST={};window.I18N_STATIC.forEach(function(x){ST[x]=1});window.I18N_STATIC=null}
  function kick(){clearTimeout(tmr);tmr=setTimeout(runQ,700)}
  async function getEng(){
    if(eng||engDone)return eng;
    try{
      if(window.Translator){
        var tgt=lang==='ms'?'ms':'en',av=await Translator.availability({sourceLanguage:'zh',targetLanguage:tgt});
        if(av&&av!=='unavailable'){
          var T=await Translator.create({sourceLanguage:'zh',targetLanguage:tgt});
          return eng=function(x){return T.translate(x)}}}
    }catch(e){}
    engDone=true;return null}
  async function runQ(){
    if(busy||!Q.length)return;busy=true;
    var E=await getEng();
    if(!E){Q.forEach(function(t){FAIL[t]=1});Q=[];busy=false;return}
    var n=0;
    while(Q.length&&n++<400){
      var t=Q.shift(),m=/^([^\u4e00-\u9fff]*)([\s\S]*?)([^\u4e00-\u9fff]*)$/.exec(t);
      try{
        var r=String(await E(m[2])||'').trim();
        if(!r||CJK.test(r)){FAIL[t]=1;continue}
        if(!/[。！？.!?]$/.test(m[2]))r=r.replace(/[.。]$/,'');
        MT[t]=m[1]+r+m[3]}
      catch(e){FAIL[t]=1}
      if(n%10===0){try{localStorage.setItem(MTK,JSON.stringify(MT))}catch(e){}walk(document.documentElement)}}
    try{localStorage.setItem(MTK,JSON.stringify(MT))}catch(e){}
    walk(document.documentElement);busy=false;if(Q.length)kick()}
  function esc(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
  var RE=keys.length?new RegExp(keys.map(esc).join('|'),'g'):null;
  var maxK=0;
  function subst(t){maxK=0;return RE?t.replace(RE,function(m){if(m.length>maxK)maxK=m.length;return M[m]}):t}
  // 句子框架翻译了、只剩用户自己写的词（被空格 / 标点 / 引号隔开）时，保留那些词原样；否则整句不动，免得把用户的中文弄成半中半英
  function partialOK(o){
    if(maxK<4)return false;
    var re=new RegExp(CJK.source+'+','g'),m;
    while((m=re.exec(o))){
      var b=o.charAt(m.index-1),a=o.charAt(m.index+m[0].length);
      if(/[A-Za-z0-9]/.test(b)||/[A-Za-z0-9]/.test(a))return false}
    return true}
  // 用户自己输入的内容（活动标题、作业、课程、提醒、饮食…）按原样显示：打中文就显示中文，打马来文就显示马来文。
  // 这里收集“用户数据里出现过的中文文字”，和界面文字恰好相同时也不翻译（比如一个活动就叫“数学”）。
  var UC=null,UT=0;
  function userSet(){
    var n=Date.now();if(UC&&n-UT<400)return UC;UT=n;var s=Object.create(null);
    function add(v){if(typeof v==='string'&&v.length<=80&&CJK.test(v))s[v.trim()]=1}
    function each(a,f){if(Array.isArray(a))a.forEach(function(x){if(x)f(x)})}
    try{
      if(typeof WK!=='undefined')Object.keys(WK).forEach(function(w){each(WK[w],function(x){add(x.t)})});
      if(typeof FX!=='undefined')each(FX,function(x){add(x.t);add(x.room);add(x.bld);add(x.teacher)});
      if(typeof RP!=='undefined')each(RP,function(x){add(x.t)});
      if(typeof RM!=='undefined')each(RM,function(x){add(x.t)});
      if(typeof HW!=='undefined')each(HW,function(x){add(x.t);add(x.sb);add(x.note)});
    }catch(e){}
    UC=s;return s}
  function core(t,deep){
    if(userSet()[t]===1)return null;
    if(t in M)return M[t];
    if(t in XM)return XM[t];
    if(t in MT)return MT[t];
    if(ST&&ST[t]===1&&!FAIL[t]&&!QS[t]){QS[t]=1;Q.push(t);kick()}      // 词典里没有的写死文字 → 交给翻译模型
    var o=t;
    PAT.forEach(function(p){o=o.replace(p[0],p[1])});
    o=subst(o);
    if(!CJK.test(o)||partialOK(o))return o.replace(/ {2,}/g,' ');
    if(!deep&&/ · |\n/.test(t)){            // 一行里有几段：能翻的翻，用户自己写的中文原样保留
      var ch=false,parts=t.split(/( · |\n)/).map(function(p){
        if(p===' · '||p==='\n'||!CJK.test(p))return p;
        var r=core(p,true);if(r!==null){ch=true;return r}return p});
      if(ch)return parts.join('')}
    return null}
  function tr1(s){
    var t=s.trim();if(!t)return s;
    var i=s.indexOf(t),out=core(t,false);
    return out===null?s:s.slice(0,i)+out+s.slice(i+t.length)}
  window.tr=function(s){s=String(s==null?'':s);return CJK.test(s)?tr1(s):s};

  // ---- 把页面上的文字换成译文（现有 + 以后新出现的）----
  var ATTRS=['placeholder','title','aria-label','alt','data-note'];
  function doText(n){var v=n.nodeValue;if(!v||!CJK.test(v))return;var o=tr1(v);if(o!==v)n.nodeValue=o}
  function doEl(e){
    var k=e.getAttribute&&e.getAttribute('data-i18n');          // 个别有歧义的词（如“日”= Day / Sun）用 data-i18n 指定
    if(k&&XM[k]!==undefined&&e.textContent!==XM[k])e.textContent=XM[k];
    for(var i=0;i<ATTRS.length;i++){var v=e.getAttribute&&e.getAttribute(ATTRS[i]);
      if(v&&CJK.test(v)){var o=tr1(v);if(o!==v)e.setAttribute(ATTRS[i],o)}}}
  function walk(root){
    if(root.nodeType===3){doText(root);return}
    if(root.nodeType!==1&&root.nodeType!==9)return;
    var tw=document.createTreeWalker(root,5,{acceptNode:function(n){return n.nodeType===1&&(n.tagName==='SCRIPT'||n.tagName==='STYLE')?2:1}});
    if(root.nodeType===1)doEl(root);
    var n;while((n=tw.nextNode())){if(n.nodeType===3)doText(n);else doEl(n)}}
  walk(document.documentElement);
  new MutationObserver(function(ml){
    ml.forEach(function(m){
      if(m.type==='characterData')doText(m.target);
      else if(m.type==='attributes')doEl(m.target);
      else[].forEach.call(m.addedNodes,walk)})
  }).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS});

  // ---- 弹窗 ----
  ['alert','confirm'].forEach(function(k){var o=window[k];window[k]=function(m){return o.call(window,window.tr(m))}});
  var op=window.prompt;window.prompt=function(m,d){return op.call(window,window.tr(m),d)};
})();

;
/* === js/wallpaper.js === */
// 壁纸：几款跟着主题色走的内置图案（纯 CSS 渐变，没有图片文件、不占流量）+ 你自己的照片。
// 只存在这台设备（键名 ui-wp*，不参与云同步）。开启后卡片变成半透明磨砂，壁纸从卡片之间透出来。
(function(){
  var M=function(a){return 'color-mix(in srgb,var(--pri) '+a+'%,transparent)'};
  var M3=function(a){return 'color-mix(in srgb,var(--pri3) '+a+'%,transparent)'};
  var M2=function(a){return 'color-mix(in srgb,var(--pri2) '+a+'%,transparent)'};
  var WP=[
    ['none','无壁纸',null,null],
    ['peach','蜜桃渐变','radial-gradient(60% 45% at 12% 8%,'+M(42)+',transparent 70%),radial-gradient(55% 45% at 95% 22%,'+M3(34)+',transparent 70%),radial-gradient(75% 55% at 45% 105%,'+M2(40)+',transparent 70%)','cover'],
    ['aurora','极光渐变','linear-gradient(165deg,'+M(30)+' 0%,transparent 38%),radial-gradient(70% 40% at 80% 70%,'+M3(30)+',transparent 70%),radial-gradient(60% 40% at 10% 85%,color-mix(in srgb,var(--sky) 70%,transparent),transparent 70%)','cover'],
    ['dots','圆点图案','radial-gradient('+M(34)+' 1.7px,transparent 2.2px)','22px 22px'],
    ['grid','方格图案','linear-gradient('+M(16)+' 1px,transparent 1px),linear-gradient(90deg,'+M(16)+' 1px,transparent 1px)','28px 28px'],
    ['stripes','斜纹图案','repeating-linear-gradient(135deg,'+M(15)+' 0 9px,transparent 9px 18px)','auto']
  ];
  var K='ui-wp',KO='ui-wp-o',KI='ui-wp-img';
  function g(k,d){try{var v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}}
  function s(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}
  function del(k){try{localStorage.removeItem(k)}catch(e){}}
  var cur=g(K,'none'),op=+g(KO,'100')||100;
  function h(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}

  function layer(id){
    if(id==='photo'){var u=g(KI,'');return u?['url("'+u+'")','cover']:null}
    for(var i=0;i<WP.length;i++)if(WP[i][0]===id&&WP[i][2])return [WP[i][2],WP[i][3]];
    return null}
  function apply(){
    var r=document.documentElement,L=layer(cur);
    if(!L){r.removeAttribute('data-wp');['--wp-img','--wp-size','--wp-o'].forEach(function(p){r.style.removeProperty(p)});return}
    r.setAttribute('data-wp',cur);
    r.style.setProperty('--wp-img',L[0]);r.style.setProperty('--wp-size',L[1]);r.style.setProperty('--wp-o',String(op/100))}
  apply();

  // ---- 选择面板 ----
  var sheet=null;
  function tile(id,name,prev){
    var b=h('button','wp-t'+(id===cur?' on':''));b.setAttribute('aria-pressed',id===cur?'true':'false');
    var p=h('span','wp-p');
    if(prev){p.style.backgroundImage=prev[0];p.style.backgroundSize=prev[1]==='cover'?'cover':prev[1]}
    else if(id==='photo')p.textContent='🖼️';
    b.appendChild(p);b.appendChild(h('small',null,name));
    b.onclick=function(){
      if(id==='photo'&&!g(KI,'')){fi.click();return}
      cur=id;s(K,id);apply();refresh()};
    return b}
  var fi=document.createElement('input');fi.type='file';fi.accept='image/*';fi.hidden=true;
  fi.onchange=function(){
    var f=fi.files&&fi.files[0];fi.value='';if(!f)return;
    var img=new Image(),url=URL.createObjectURL(f);
    img.onload=function(){
      var m=1080,k=Math.min(1,m/Math.max(img.width,img.height)),c=document.createElement('canvas');
      c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
      var data=c.toDataURL('image/jpeg',.78);
      if(!s(KI,data)){var msg=window.tr?tr('这张照片太大，存不下，换一张小一点的试试。'):'Photo too large.';if(window.showToast)showToast(msg);return}
      cur='photo';s(K,'photo');apply();refresh()};
    img.onerror=function(){URL.revokeObjectURL(url)};img.src=url};
  function refresh(){
    if(!sheet)return;var box=sheet.querySelector('.wp-g');box.innerHTML='';
    WP.forEach(function(w){box.appendChild(tile(w[0],w[1],w[2]?[w[2],w[3]]:null))});
    var u=g(KI,'');box.appendChild(tile('photo','我的照片',u?['url("'+u+'")','cover']:null));
    sheet.querySelector('.wp-rm').hidden=!u;
    sheet.querySelector('.wp-o').hidden=cur==='none';
    sheet.querySelector('.wp-o input').value=op;
    if(window.applyIcons)applyIcons(sheet);
    [].forEach.call(document.querySelectorAll('.wp-sub'),function(e){e.textContent=curName()})}
  function curName(){
    if(cur==='photo')return window.tr?tr('我的照片'):'Photo';
    for(var i=0;i<WP.length;i++)if(WP[i][0]===cur)return window.tr?tr(WP[i][1]):WP[i][1];return ''}
  function build(){
    sheet=h('div','mask sheet');sheet.id='mask-wp';
    var d=h('div','dlg wpd');d.onclick=function(e){e.stopPropagation()};
    var top=h('div','lgp-top');top.appendChild(h('h2',null,'🖼️ 壁纸'));
    var x=h('button','ed-x');x.setAttribute('aria-label','Close');var xi=h('i');xi.setAttribute('data-lucide','x');x.appendChild(xi);x.onclick=close;top.appendChild(x);d.appendChild(top);
    d.appendChild(h('div','wp-g'));
    var o=h('label','tp wp-o');var n=h('div','n');n.appendChild(h('span',null,'壁纸浓淡'));o.appendChild(n);
    var r=document.createElement('input');r.type='range';r.min=25;r.max=100;r.step=5;r.setAttribute('aria-label','Wallpaper strength');
    r.oninput=function(){op=+r.value;s(KO,String(op));apply()};o.appendChild(r);d.appendChild(o);
    var rm=h('button','chip wp-rm','移除照片');rm.onclick=function(){del(KI);if(cur==='photo'){cur='none';s(K,'none')}apply();refresh()};d.appendChild(rm);
    d.appendChild(h('div','msg','图案颜色会跟着你选的主题色走；照片只保存在这台设备上，不会上传，也不参与云同步。'));
    d.appendChild(fi);sheet.appendChild(d);sheet.onclick=close;document.body.appendChild(sheet)}
  function open(){
    if(window.closeMenu)try{closeMenu()}catch(e){}
    if(sheet)sheet.remove();build();refresh();sheet.classList.add('show')}
  function close(){if(sheet)sheet.classList.remove('show')}
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  window.openWallpaper=open;
  window.wpMenuItem=function(){return['🖼️','壁纸','图案、渐变或你自己的照片',open]};
  window.mkWpRow=function(box){
    if(!box)return;box.innerHTML='';
    var b=h('button','mrow');b.setAttribute('aria-haspopup','dialog');
    var sp=h('span',null,'🖼️'),d=h('div');d.appendChild(h('b',null,'壁纸'));d.appendChild(h('small','wp-sub',curName()));
    b.appendChild(sp);b.appendChild(d);b.appendChild(h('i',null,'›'));b.onclick=open;box.appendChild(b)};
})();

;
/* === js/langrow.js === */
// 语言栏：不再是一排要“点来点去”的小按钮，而是和菜单里其他功能一样的一行（图标 + 标题 + 当前语言 + ›）。
// 点开是一张底部列表：每种语言一行，当前的打勾，点哪个就切换（切换 = 记住选择 + 刷新页面，逻辑仍在 i18n.js）。
(function(){
  var NAMES=window.LANG_NAMES||{en:'English',zh:'中文',ms:'Bahasa Melayu'};
  var SUB={en:'English',zh:'Chinese · 华文',ms:'Malay'};
  var ORDER=['en','zh','ms'];
  var sheet=null;
  function h(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
  function lname(k){return k==='zh'?'zh-CN':k}

  function langLabel(){return window.LANG==='en'?'Language':window.LANG==='ms'?'Bahasa':'语言'}
  function build(){
    sheet=h('div','mask sheet');sheet.id='mask-lang';
    var d=h('div','dlg lgp');d.onclick=function(e){e.stopPropagation()};
    var top=h('div','lgp-top');top.appendChild(h('h2',null,langLabel()));
    var x=h('button','ed-x');x.setAttribute('aria-label',window.LANG==='en'?'Close':window.LANG==='ms'?'Tutup':'关闭');x.appendChild(h('i'));x.firstChild.setAttribute('data-lucide','x');x.onclick=close;top.appendChild(x);
    d.appendChild(top);
    var list=h('div','dw-g');
    ORDER.forEach(function(k){
      var b=h('button','dw-r lgp-r'+(k===window.LANG?' on':''));b.setAttribute('lang',lname(k));
      var ic=h('i');ic.setAttribute('data-lucide','languages');b.appendChild(ic);
      var t=h('div');t.appendChild(h('b',null,NAMES[k]));t.appendChild(h('small',null,SUB[k]));b.appendChild(t);
      var ck=h('em','lgp-ck');if(k===window.LANG){var c=h('i');c.setAttribute('data-lucide','check');ck.appendChild(c)}b.appendChild(ck);
      b.onclick=function(){if(k===window.LANG){close();return}window.setLang(k)};
      list.appendChild(b)});
    d.appendChild(list);
    d.appendChild(h('div','msg',window.LANG==='en'?'Remembered on this device only.':window.LANG==='ms'?'Disimpan pada peranti ini sahaja.':'语言设置仅保存在当前设备。'));
    sheet.appendChild(d);sheet.onclick=close;document.body.appendChild(sheet)}
  function open(){
    if(window.closeMenu)try{closeMenu()}catch(e){}
    if(sheet)sheet.remove();build();sheet.classList.add('show');
    if(window.applyIcons)applyIcons(sheet)}
  function close(){if(sheet)sheet.classList.remove('show')}
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  window.openLangPicker=open;

  // 一行（设置页用）：返回 <button class="mrow">
  window.mkLangRow=function(box){
    if(!box)return;box.innerHTML='';
    var b=h('button','mrow');b.setAttribute('aria-haspopup','dialog');
    var s=h('span',null,'🌐');var d=h('div');d.appendChild(h('b',null,langLabel()));d.appendChild(h('small',null,NAMES[window.LANG]||''));
    b.appendChild(s);b.appendChild(d);b.appendChild(h('i',null,'›'));b.onclick=open;box.appendChild(b)};
  // 一行（菜单用）：[emoji, 标题, 副标题, 点击]
  window.langMenuItem=function(){return['🌐',langLabel(),NAMES[window.LANG]||'',open]};
  // 向导里仍用小按钮（第一次打开时一步选完最快）
})();

