// npm install && npm run build  ->  the finished site in dist/
import { build } from 'esbuild'; import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
const out = 'dist', id = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8); fs.rmSync(out, { recursive: true, force: true }); fs.cpSync('public', out, { recursive: true });
const r = await build({ entryPoints: { app: 'src/js/app.js' }, bundle: true, splitting: true, format: 'esm', minify: true, target: ['safari16', 'chrome110'], outdir: out, entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', metafile: true, legalComments: 'none', nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean) });
const js = Object.keys(r.metafile.outputs).map((f) => path.basename(f)), app = js.find((f) => f.startsWith('app-')), rest = js.filter((f) => f !== app), font = `geist-${id(fs.readFileSync('public/geist.woff2'))}.woff2`; fs.renameSync(`${out}/geist.woff2`, `${out}/${font}`);
let h = fs.readFileSync('src/index.html', 'utf8').replace(/\n\s*/g, '\n').replace(/<meta name="claude:search"[^>]*>\n?/, '<meta name="description" content="A slim card that opens a screen of light when you point your phone at it.">')
  .replace(/<script type="importmap">.*?<\/script>\n?/s, '').replace('<link rel="stylesheet" href="font.css">', `<link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin>\n${js.map((f) => `<link rel="modulepreload" href="${f}">`).join('\n')}\n<style>@font-face{font-family:Geist;src:url(${font}) format('woff2');font-weight:100 900;font-display:swap}</style>`)
  .replace('src="js/app.js"></script>', `src="${app}"></script>\n<script>if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{}))</script>`);
if (!h.includes(app) || !h.includes(font) || h.includes('importmap')) throw new Error('index.html did not take the new file names');
fs.writeFileSync(`${out}/index.html`, h); const files = ['./', app, ...rest, font];
fs.writeFileSync(`${out}/sw.js`, fs.readFileSync('src/sw.js', 'utf8').replace('__VERSION__', `light-card-${id(h)}`).replace('__FILES__', JSON.stringify(files)));
for (const f of fs.readdirSync(out)) console.log(f, fs.statSync(`${out}/${f}`).size);
