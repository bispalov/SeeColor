// Сборка www/ для APK: те же файлы, что и на сайте, + мост к Android (capacitor.js, native.js).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'www');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
for (const f of ['index.html', 'colors.js', 'help.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'ocr'])
  fs.cpSync(path.join(ROOT, f), path.join(OUT, f), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'node_modules/@capacitor/core/dist/capacitor.js'), path.join(OUT, 'capacitor.js'));
fs.copyFileSync(path.join(__dirname, 'native.js'), path.join(OUT, 'native.js'));
const p = path.join(OUT, 'index.html'); let s = fs.readFileSync(p, 'utf8');
if (!s.includes('<head>')) throw new Error('no <head>');
s = s.replace('<head>', '<head>\n<script src="capacitor.js"></script>\n<script src="native.js"></script>');
fs.writeFileSync(p, s);
const v = (s.match(/const APP_VERSION=(\d+)/) || [])[1]; if (!v) throw new Error('no APP_VERSION');
fs.writeFileSync(path.join(__dirname, 'version.txt'), v + '\n');
console.log('www готово, версія', v);
