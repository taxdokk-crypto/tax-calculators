/* node build.js → dist/ 에 계산기별 단일 HTML 파일을 만듭니다. (외부 의존성 없음) */
const fs = require('fs'), path = require('path');
const root = __dirname, src = path.join(root, 'src'), dist = path.join(root, 'dist');
const site = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const css = fs.readFileSync(path.join(src, 'core.css'), 'utf8');
const taxJs = fs.readFileSync(path.join(src, 'tax.js'), 'utf8');
const coreJs = fs.readFileSync(path.join(src, 'core.js'), 'utf8');
global.TAX = require(path.join(src, 'tax.js'));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
fs.mkdirSync(dist, { recursive: true });
const list = [];
for (const f of fs.readdirSync(path.join(src, 'pages')).filter(f => f.endsWith('.js')).sort()) {
  const spec = require(path.join(src, 'pages', f));
  const pageJs = fs.readFileSync(path.join(src, 'pages', f), 'utf8');
  const name = f.replace('.js', '.html');
  const title = spec.title + (site.firmName ? ' | ' + site.firmName : '');
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(spec.desc)}">
<style>
${css}
</style>
</head>
<body>
<main id="app"></main>
<noscript>이 계산기를 사용하려면 브라우저의 자바스크립트를 켜 주세요.</noscript>
<script>window.TAXCALC_SITE = ${JSON.stringify(site)};</script>
<script>
${taxJs}
${coreJs}
${pageJs}
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dist, name), html);
  list.push({ name, title: spec.title, desc: spec.desc });
}
const index = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc('세금 계산기 모음' + (site.firmName ? ' | ' + site.firmName : ''))}</title>
<style>
${css}
.hub{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin-top:18px}
.hub a{display:block;padding:16px 18px;background:#fff;border:1px solid var(--tc-line);border-radius:var(--tc-radius);text-decoration:none;color:inherit}
.hub a:hover,.hub a:focus-visible{border-color:var(--tc-brand);outline:none;box-shadow:0 0 0 2px var(--tc-brand-weak)}
.hub b{display:block;font-size:15.5px;margin-bottom:4px;color:var(--tc-brand)}
.hub span{font-size:13px;color:var(--tc-sub)}
</style>
</head>
<body>
<main id="app">
<header class="tc-head"><h1>세금 계산기 모음</h1><p class="tc-desc">필요한 계산기를 선택하세요.</p><span class="tc-badge">${esc(TAX.RATES.baseLabel)}</span></header>
<nav class="hub">
${list.map(l => `<a href="${l.name}"><b>${esc(l.title)}</b><span>${esc(l.desc)}</span></a>`).join('\n')}
</nav>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(dist, 'index.html'), index);
console.log('built', list.length, 'calculators →', dist);
