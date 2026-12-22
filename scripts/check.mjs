// 发布前自检：所有 js/dist 语法、index.html 引用与 sw.js 预缓存清单一致、所有 js 都被打包收录、图标都在、版本号一致、ocr 边界、无内联 style。
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

let bad = 0;
const fail = m => { console.error('✗ ' + m); bad++; };

const files = [
  ...readdirSync('js').map(f => 'js/' + f),
  ...(existsSync('api') ? readdirSync('api').map(f => 'api/' + f) : []),
  ...(existsSync('dist') ? readdirSync('dist').map(f => 'dist/' + f) : []),
  'sw.js'
].filter(f => f.endsWith('.js'));

for (const f of files) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { fail('语法错误：' + f + '\n' + String(e.stderr).split('\n').slice(0, 4).join('\n')); }
}

const html = readFileSync('index.html', 'utf8');
const sw = readFileSync('sw.js', 'utf8');
const jsRefs = [...html.matchAll(/<script[^>]+src="((?:js|dist)\/[^"]+)"/g)].map(m => m[1]);
const cssRefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="((?:css|dist)\/[^"]+)"/g)].map(m => m[1]);

for (const r of [...jsRefs, ...cssRefs]) {
  if (!existsSync(r)) fail('index.html 引用了不存在的文件：' + r);
  else if (!sw.includes("'" + r + "'")) fail('sw.js 预缓存清单缺少：' + r);
}

for (const i of ['icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'manifest.json']) {
  if (!existsSync(i)) fail('缺少 ' + i);
}

// 确保 js/ 下每个脚本都在 scripts/bundle.mjs 或 js/config.js 中
const bundleSrc = readFileSync('scripts/bundle.mjs', 'utf8');
for (const f of readdirSync('js')) {
  if (f.endsWith('.js') && f !== 'config.js' && !bundleSrc.includes(`'js/${f}'`)) {
    fail('scripts/bundle.mjs 未收录：js/' + f);
  }
}

// 本机 OCR（Tesseract.js）边界
if (existsSync('js/ocr.js')) {
  const o = readFileSync('js/ocr.js', 'utf8');
  for (const w of ['localStorage', 'cloud.', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'FX.', 'fxSave', 'saveWeek', 'Undo.', 'WK[']) {
    if (o.includes(w)) fail('ocr.js 不应使用：' + w);
  }
  if (!/cdn\.jsdelivr\.net\/npm\/tesseract\.js@\d+\.\d+\.\d+\//.test(o)) fail('ocr.js 里的 Tesseract.js 必须固定到具体版本（@x.y.z）');
  if (/tesseract\.js@(latest|\^|~)/.test(o)) fail('ocr.js 不能用 latest / 范围版本');
  if ((o.match(/https?:\/\//g) || []).filter(u => !/jsdelivr\.net/.test(u)).length > 0 && /https?:\/\/(?!cdn\.jsdelivr\.net)[a-z]/.test(o.replace(/\/\/.*$/gm, ''))) {
    fail('ocr.js 里出现了 jsDelivr 以外的网址');
  }
}

// 版本号一致性
{
  const pv = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const vj = (/MOCHI_VERSION\s*=\s*['"]([^'"]+)['"]/.exec(readFileSync('js/version.js', 'utf8')) || [])[1];
  const sv = (/const VER = 'mochi-v([0-9-]+)'/.exec(sw) || [])[1];
  if (vj !== pv) fail('js/version.js 的版本（' + vj + '）和 package.json（' + pv + '）不一致');
  if (sv !== pv.replace(/\./g, '-')) fail('sw.js 的缓存名（mochi-v' + sv + '）和 package.json（' + pv + '）不一致');
  for (const f of readdirSync('js')) {
    if (f !== 'version.js' && f.endsWith('.js') && /Mochi Schedule · v\d|MOCHI_VERSION\s*=/.test(readFileSync('js/' + f, 'utf8'))) {
      fail(f + ' 里写死了版本号，请读 window.MOCHI_VERSION');
    }
  }
}

if (/style="/.test(html)) fail('index.html 里还有内联 style');

console.log(bad ? `\n${bad} 个问题` : `✓ 通过（检查了 ${files.length} 个脚本、${jsRefs.length + cssRefs.length} 个页面引用）`);
process.exit(bad ? 1 : 0);
