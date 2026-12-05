const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'site/assets');
async function build() {
  fs.mkdirSync(assets, { recursive: true });
  await esbuild.build({ entryPoints: [path.join(root, 'frontend/preview.cjs')], outfile: path.join(assets, 'math-blog-preview.js'), bundle: true, minify: true, platform: 'browser', target: ['es2020'], legalComments: 'eof' });
  const katexRoot = path.dirname(require.resolve('katex/package.json'));
  const katexCss = fs.readFileSync(path.join(katexRoot, 'dist/katex.min.css'), 'utf8').replace(
    /src:url\(fonts\/([^)]+\.woff2)\) format\("woff2"\)(?:,url\([^)]+\) format\("[^"]+"\))*/g,
    (_match, file) => `src:url(data:font/woff2;base64,${fs.readFileSync(path.join(katexRoot, 'dist/fonts', file)).toString('base64')}) format("woff2")`
  );
  const ownCss = fs.readFileSync(path.join(root, 'frontend/math-blog.css'), 'utf8');
  fs.writeFileSync(path.join(assets, 'math-blog.css'), katexCss + '\n' + ownCss);
  const previewFonts = ['Twentieth-Century.ttf', 'Twentieth-Century-Bold.ttf'].map((file, index) => {
    const filePath = path.join(assets, 'fonts', file);
    if (!fs.existsSync(filePath)) throw new Error(`Missing site font: ${file}`);
    return `@font-face{font-family:"Twentieth Century";font-style:normal;font-weight:${index ? 700 : 400};font-display:swap;src:url(data:font/ttf;base64,${fs.readFileSync(filePath).toString('base64')}) format("truetype")}`;
  }).join('\n');
  fs.writeFileSync(path.join(assets, 'preview-fonts.css'), previewFonts);
  // Inline WOFF2 keeps fonts working inside an opaque-origin sandbox without CORS.
  // Remove only this build's old KaTeX font copies; preserve site-owned fonts.
  const oldFonts = path.join(assets, 'fonts');
  if (fs.existsSync(oldFonts)) for (const file of fs.readdirSync(oldFonts)) {
    if (/^KaTeX_.*\.(woff2?|ttf)$/.test(file)) fs.unlinkSync(path.join(oldFonts, file));
  }
  const packages = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages;
  const notices = [];
  for (const [dir, meta] of Object.entries(packages)) {
    if (!dir || meta.dev || !dir.startsWith('node_modules/')) continue;
    const installed = path.join(root, dir);
    for (const file of fs.readdirSync(installed).filter(name => /^(?:licen[sc]e|copying|notice)(?:$|[. -])/i.test(name)).sort()) {
      if (fs.statSync(path.join(installed, file)).isFile()) {
        notices.push(dir.replace('node_modules/', '') + ' ' + meta.version + ' — ' + file,
          fs.readFileSync(path.join(installed, file), 'utf8'));
      }
    }
  }
  fs.writeFileSync(path.join(assets, 'THIRD-PARTY-LICENSES.txt'), notices.join('\n\n'));

  console.log('Built local Markdown/KaTeX preview assets.');
}
build().catch(error => { console.error(error); process.exitCode = 1; });
