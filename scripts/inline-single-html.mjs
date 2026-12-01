// 빌드 결과(dist)를 파일 하나짜리 HTML로 묶습니다. 자산은 data URL로 넣습니다. 미리보기 배포용이며 외부 업로드는 하지 않습니다.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const dir = process.argv[2], out = process.argv[3];
let html = readFileSync(dir + '/index.html', 'utf8');
const assets = readdirSync(dir + '/assets');
const mime = (f) => f.endsWith('.svg') ? 'image/svg+xml' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream';
const dataUrl = (f) => `data:${mime(f)};base64,` + readFileSync(dir + '/assets/' + f).toString('base64');
for (const f of assets.filter((f) => f.endsWith('.js'))) {
  let js = readFileSync(dir + '/assets/' + f, 'utf8');
  for (const a of assets.filter((a) => !a.endsWith('.js') && !a.endsWith('.css'))) {
    js = js.split(`"./${a}"`).join(JSON.stringify(dataUrl(a))).split(`"/assets/${a}"`).join(JSON.stringify(dataUrl(a)));
    js = js.split(`new URL(\`${a}\`,import.meta.url).href`).join(JSON.stringify(dataUrl(a)));
    js = js.split(`new URL("${a}",import.meta.url).href`).join(JSON.stringify(dataUrl(a)));
  }
  if (/import\.meta\.url/.test(js)) console.error('WARN import.meta.url remains');
  html = html.replace(new RegExp(`<script type="module" crossorigin src="\\./assets/${f.replace('.', '\\.')}"></script>`), () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>`);
}
for (const f of assets.filter((f) => f.endsWith('.css'))) {
  html = html.replace(new RegExp(`<link rel="stylesheet" crossorigin href="\\./assets/${f.replace('.', '\\.')}">`), () => `<style>${readFileSync(dir + '/assets/' + f, 'utf8')}</style>`);
}
writeFileSync(out, html);
console.log(out, html.length, /src="\.\/assets|href="\.\/assets/.test(html) ? 'EXTERNAL REFS LEFT' : 'self-contained');
