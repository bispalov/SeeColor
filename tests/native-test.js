// Перевірка APK-частини в браузері: Capacitor і плагіни підмінено заглушками.
// Запуск: (cd app && npm ci && node build-www.js) && node tests/native-test.js
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'app', 'www'), OUT = process.env.OUT || '/tmp';
const STUB = `window.__calls=[];window.__info={versionCode:18};window.__canInstall=false;const L={};
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',registerPlugin:n=>new Proxy({},{get:(_,m)=>(...a)=>{__calls.push([n,m,a[0]]);
 if(n==='TextToSpeech'){if(m==='getSupportedLanguages')return Promise.resolve({languages:['uk-UA','ru-RU','en-US']});return new Promise(r=>setTimeout(r,50))}
 if(m==='getInfo')return Promise.resolve(__info);if(m==='canInstall')return Promise.resolve({allowed:__canInstall});
 if(m==='addListener'){L[a[0]]=a[1];return Promise.resolve({remove(){}})}
 if(m==='downloadApk')return new Promise(r=>{let p=0;const t=setInterval(()=>{p+=.25;L.progress&&L.progress({p});if(p>=1){clearInterval(t);r({path:'/cache/updates/SeeColor-update.apk'})}},60)});
 if(m==='saveFile')return Promise.resolve({gallery:true});return Promise.resolve({})}})};`;
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/capacitor.js') { s.writeHead(200, { 'Content-Type': 'text/javascript' }); s.end(STUB); return }
  let p = path.join(WWW, u); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return } s.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' }[path.extname(p)] || 'application/octet-stream' }); s.end(d) }) });
let fails = 0; const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++ };
(async () => {
  await new Promise(r => srv.listen(8799, r)); const URL0 = 'http://localhost:8799/index.html';
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const p = await b.newPage({ viewport: { width: 400, height: 850 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  let rel = { tag_name: 'v19', body: '• Нове: перевірка оновлень\n• Виправлення', assets: [{ name: 'SeeColor-v19.apk', size: 6.2e6, browser_download_url: 'https://github.com/bispalov/SeeColor/releases/download/v19/SeeColor-v19.apk' }] };
  await p.route('https://api.github.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rel) }));
  await p.goto(URL0); await p.evaluate(() => { localStorage.setItem('sc.setup', '1'); localStorage.setItem('sc.set', JSON.stringify({ lang: 'uk', tourOffer: false, updAuto: false })) }); await p.reload(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !!window.NATIVE && !navigator.serviceWorker.controller), 'APK: міст увімкнено, service worker не реєструється');
  ok(await p.evaluate(() => ocrHave().core && ocrHave().l.length === 3), 'APK: дані читання тексту вважаються вбудованими');
  // вібрація — через свій модуль; дозвіл у маніфесті обов'язковий
  await p.evaluate(() => { __calls.length = 0; vib([160, 110, 160]); vib(0) });
  ok(await p.evaluate(() => JSON.stringify(__calls.filter(c => c[1] === 'vibrate').map(c => c[2].pattern)) === '[[160,110,160],[]]'), 'вібрація через модуль Android');
  ok(/android\.permission\.VIBRATE/.test(fs.readFileSync(path.join(__dirname, '../app/android/app/src/main/AndroidManifest.xml'), 'utf8')), 'дозвіл VIBRATE є в маніфесті');
  // голос
  await p.evaluate(() => { __calls.length = 0; speak('Червоний', 'uk') }); await p.waitForTimeout(300);
  const tts = await p.evaluate(() => __calls.filter(c => c[0] === 'TextToSpeech' && c[1] === 'speak').map(c => [c[2].text, c[2].lang]));
  ok(tts.length === 1 && tts[0][0] === 'Червоний' && tts[0][1] === 'uk-UA', 'голос через системний синтезатор: ' + JSON.stringify(tts));
  await p.evaluate(() => { __calls.length = 0; ocrSpeak('Перше речення. Second sentence.') }); await p.waitForTimeout(400);
  const tts2 = await p.evaluate(() => __calls.filter(c => c[1] === 'speak').map(c => c[2].text));
  ok(tts2.length === 2, 'читання тексту вголос по реченнях: ' + JSON.stringify(tts2));
  // читання тексту: у APK мовні файли розпаковані (*.traineddata, без .gz) — як після збірки Android
  ok(!fs.readdirSync(path.join(WWW, 'ocr/lang')).some(f => f.endsWith('.gz')), 'www: мовні файли без .gz');
  const ocr = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 900; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 400); g.fillStyle = '#111'; g.font = 'bold 80px sans-serif'; g.textAlign = 'center'; g.fillText('МОЛОКО', 450, 170); g.fillText('Milk 2.5%', 450, 300);
    MAG.snap = c; MAG.fr = true; MAG.zf = 1; settings.magZ = 1; OCR.vis = { x: 0, y: 0, w: 900, h: 400 }; OCR.rect = null; await ocrRun(); const t = OCR.text, st = $('#ocrStat') && $('#ocrStat').textContent; modalBack(); return [t, OCR.busy, st] });
  ok(/МОЛОКО/.test(ocr[0]) && /Milk/.test(ocr[0]) && !ocr[1] && /^v\d+ APK · ⏱ \d+,\d с · проходів: \d · \d+×\d+ · [a-z-]+ · \d+ CPU · \d+ · холодний старт · \d+×\d+: \d+,\d$/.test(ocr[2]), 'читання тексту в APK-режимі: ' + JSON.stringify(ocr));
  await p.waitForTimeout(300);
  // прогрів: кадр зупинено → рушій у фоні створюється й «розминається»; наступне читання вже не «холодне»
  const warm = await p.evaluate(async () => { if (OCR.w) { await OCR.w.terminate(); OCR.w = null; OCR.key = ''; OCR.warm = false }
    ocrWarm(); const busy = !!OCR.wp; for (let i = 0; i < 100 && OCR.wp; i++) await new Promise(r => setTimeout(r, 200));
    await ocrRun(); const st = $('#ocrStat').textContent, t = OCR.text; modalBack(); return [busy, OCR.warm, /холодний/.test(st), t] });
  ok(warm[0] && warm[1] && !warm[2] && /МОЛОКО/.test(warm[3]), 'прогрів рушія після зупинки кадру: ' + JSON.stringify(warm));
  await p.waitForTimeout(300);
  // зависання рушія: закрили вікно — розпізнавання скасовано, кнопка знову працює
  const hang = await p.evaluate(async () => { const w0 = OCR.w; OCR.w = { recognize: () => new Promise(() => {}), setParameters: async () => {}, terminate: async () => {} }; OCR.key = ocrLangs().join('+');
    ocrRun(); await new Promise(r => setTimeout(r, 400)); const b1 = OCR.busy; history.back(); await new Promise(r => setTimeout(r, 400)); const b2 = OCR.busy; try { w0 && w0.terminate() } catch (_) {} return [b1, b2, !!document.getElementById('ocrM')] });
  ok(hang[0] === true && hang[1] === false && !hang[2], 'зависло → «Назад» скасовує, кнопка знову працює: ' + JSON.stringify(hang));
  // збереження кадру → «Галерея»
  await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(1500); await p.evaluate(() => { magFreeze(); render() }); await p.waitForTimeout(200);
  await p.evaluate(() => { __calls.length = 0 }); await p.click('#magSave'); await p.waitForTimeout(600);
  const sv = await p.evaluate(() => { const c = __calls.find(c => c[1] === 'saveFile'); return c && [c[2].name, c[2].mime, c[2].data.length] }); const tst = await p.textContent('.toast').catch(() => '');
  ok(sv && /^SeeColor-lupa-.*\.jpg$/.test(sv[0]) && sv[1] === 'image/jpeg' && sv[2] > 1000 && /Галерею/.test(tst), 'кадр → Галерея: ' + JSON.stringify(sv) + ' «' + tst + '»');
  // оновлення
  const open = () => p.evaluate(() => { if (!$('#sett')) settOpen('app'); SETT.show('upd') }), badge = () => p.evaluate(() => $('#setBtn').classList.contains('st-upd')), msg = async re => { await p.waitForFunction(s => { const e = document.querySelector('#updMsg'); return e && new RegExp(s).test(e.textContent) }, re.source, { timeout: 4000 }); return true };
  await p.evaluate(() => localStorage.removeItem('apk.updAuto')); ok(await p.evaluate(() => !NATIVE.upd.found()), 'оновлення: спочатку нічого немає');
  await open(); ok(await p.isVisible('#updCheck') && /У вас версія 18/.test(await p.textContent('#sett')) && await p.getAttribute('#setUpdAuto', 'aria-pressed') === 'false', 'сторінка «Оновлення»: версія, стара настройка «не перевіряти» збережена');
  await p.click('#updCheck'); await p.waitForSelector('#updGo', { timeout: 5000 });
  const tx = await p.textContent('#sett'); ok(/Нова версія 19/.test(tx) && /У вас версія 18. Розмір ≈6 МБ/.test(tx) && /Нове: перевірка/.test(tx), 'є нова версія: ' + tx.slice(0, 120).replace(/\s+/g, ' ')); await p.screenshot({ path: OUT + '/upd-offer.png' });
  await p.click('#stClose'); ok(await badge() && /Є нова версія 19/.test(await p.textContent('#sett [data-g=app]')) && /19/.test(await p.textContent('#sett [data-p=upd]')), 'значок 🔄 на ⚙️, групі й рядку'); await p.click('#stClose'); await p.waitForTimeout(200); await p.screenshot({ path: OUT + '/upd-badge.png' });
  await open(); await p.click('#updGo'); await p.waitForTimeout(300); ok(/дозволити встановлення/i.test(await p.textContent('#updSt')) && /Дозволити/.test(await p.textContent('#updGo')), 'немає дозволу → пояснення й кнопка «Дозволити»');
  await p.click('#updGo'); ok(await p.evaluate(() => __calls.some(c => c[1] === 'openInstallSettings')), 'відкрито налаштування дозволу');
  await p.evaluate(() => { __canInstall = true; document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(1500);
  const inst = await p.evaluate(() => [__calls.find(c => c[1] === 'downloadApk'), __calls.find(c => c[1] === 'install')]);
  ok(inst[0] && /v19\/SeeColor-v19\.apk$/.test(inst[0][2].url) && inst[1] && /SeeColor-update\.apk$/.test(inst[1][2].path), 'після дозволу: завантаження й системне вікно «Встановити»');
  ok(/Завантажено/.test(await p.textContent('#updSt')), 'завантажено, можна встановити ще раз'); await p.screenshot({ path: OUT + '/upd-done.png' });
  await open(); await p.click('#updSkip'); await p.waitForTimeout(150); ok(!await badge() && await p.isVisible('#updGo') && !await p.$('#updSkip'), 'пропущена версія: значка немає, оновити вручну можна');
  await p.evaluate(() => { localStorage.removeItem('apk.upd') }); await p.reload(); await p.waitForTimeout(500);
  rel = { tag_name: 'v18', assets: [] }; await open(); await p.click('#updCheck'); ok(await msg(/найновіша версія \(18\)/), 'та сама версія → «У вас найновіша»');
  rel = { tag_name: 'v20', assets: [] }; await p.click('#updCheck'); ok(await msg(/ще збирається/), 'реліз без APK → «ще збирається»');
  // автоперевірка: мовчки, не частіше ніж раз на 12 год; пропущена версія не нагадує
  rel = { tag_name: 'v21', body: '', assets: [{ name: 'SeeColor-v21.apk', size: 6e6, browser_download_url: 'u' }] };
  await p.evaluate(() => NATIVE.upd.check(false)); await p.waitForTimeout(400); ok(!await badge(), 'автоперевірка не частіше ніж раз на 12 год');
  await p.evaluate(() => { localStorage.setItem('apk.updAt', '0'); return NATIVE.upd.check(false) }); await p.waitForTimeout(200); ok(await badge(), 'автоперевірка: лише значок на ⚙️, без вікна');
  rel = null; await p.click('#updCheck'); ok(await msg(/Не вдалося/), 'немає зв’язку → зрозуміле повідомлення');
  // копія даних — через модуль Android у «Завантаження»
  await p.evaluate(() => { __calls.length = 0; SETT.show('copy') }); await p.click('#bkSave'); await p.waitForTimeout(500); const bk = await p.evaluate(() => { const c = __calls.find(c => c[1] === 'saveFile'); return c && [c[2].name, c[2].mime, atob(c[2].data).slice(0, 30)] }); ok(bk && /^seecolor-backup-.*json$/.test(bk[0]) && /json/.test(bk[1]) && /seecolor/.test(bk[2]), 'копія даних → модуль Android: ' + JSON.stringify(bk));
  ok(await p.evaluate(() => { SETT.show('web'); return !document.querySelector('.sx [data-p=web]') }), 'в APK рядка «версія із сайту» немає');
  ok(errs.length === 0, 'нет ошибок JS: ' + errs.join('; '));
  await b.close(); srv.close(); console.log(fails ? 'Помилок: ' + fails : 'Всё в порядке'); process.exit(fails ? 1 : 0);
})();
