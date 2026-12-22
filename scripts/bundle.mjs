// 零依赖网页打包脚本：把 48 个本地 JS 与 3 个 CSS 按加载顺序合并到 dist/，保留 js/config.js 方便直接修改配置。
// 用法：node scripts/bundle.mjs
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const CSS_FILES = [
  'css/style.css',
  'css/onboarding-v91.css',
  'css/menu-polish.css'
];

export const BOOT_JS = [
  'js/hook.js',
  'js/version.js',
  'js/install.js',
  'js/lang-ui.js',
  'js/lang-msg.js',
  'js/lang-static.js',
  'js/lang-new.js',
  'js/lang-onb.js',
  'js/lang-ocr.js',
  'js/i18n.js',
  'js/wallpaper.js',
  'js/langrow.js'
];

export const APP_JS = [
  'js/sync.js',
  'js/api.js',
  'js/core.js',
  'js/dates.js',
  'js/theme.js',
  'js/recur.js',
  'js/timetable.js',
  'js/dayview.js',
  'js/log.js',
  'js/remind.js',
  'js/store.js',
  'js/hw.js',
  'js/lessons.js',
  'js/subjects.js',
  'js/timepick.js',
  'js/settings.js',
  'js/wizard.js',
  'js/holidays.js',
  'js/account.js',
  'js/sched.js',
  'js/undo.js',
  'js/ocr.js',
  'js/ai.js',
  'js/icsimport.js',
  'js/share.js',
  'js/stats.js',
  'js/notifyset.js',
  'js/notify.js',
  'js/native.js',
  'js/syscal.js',
  'js/search.js',
  'js/sortable.js',
  'js/app.js',
  'js/about.js',
  'js/menu.js',
  'js/icons.js'
];

function joinFiles(files, sep) {
  return files.map(f => {
    if (!existsSync(f)) throw new Error('缺少源文件：' + f);
    const body = readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
    return `/* === ${f} === */\n${body}`;
  }).join(sep) + '\n';
}

function main() {
  mkdirSync('dist', { recursive: true });

  // 确认 js/ 目录里没有漏掉的脚本
  const covered = new Set(['js/config.js', ...BOOT_JS, ...APP_JS]);
  for (const f of readdirSync('js')) {
    if (f.endsWith('.js') && !covered.has('js/' + f)) {
      throw new Error('scripts/bundle.mjs 漏掉了 js/' + f);
    }
  }

  writeFileSync('dist/app.bundle.css', joinFiles(CSS_FILES, '\n\n'));
  writeFileSync('dist/boot.bundle.js', joinFiles(BOOT_JS, '\n;\n'));
  writeFileSync('dist/app.bundle.js', joinFiles(APP_JS, '\n;\n'));

  for (const out of ['dist/boot.bundle.js', 'dist/app.bundle.js']) {
    execFileSync(process.execPath, ['--check', out], { stdio: 'inherit' });
  }

  const sizes = ['dist/app.bundle.css', 'dist/boot.bundle.js', 'dist/app.bundle.js'].map(f => {
    const kb = (readFileSync(f).length / 1024).toFixed(1);
    return `${f} (${kb} KB)`;
  }).join(', ');
  console.log('✓ 打包完成：' + sizes);
}

main();
