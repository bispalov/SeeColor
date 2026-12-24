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
  // голос
  await p.evaluate(() => { __calls.length = 0; speak('Червоний', 'uk') }); await p.waitForTimeout(300);
  const tts = await p.evaluate(() => __calls.filter(c => c[0] === 'TextToSpeech' && c[1] === 'speak').map(c => [c[2].text, c[2].lang]));
  ok(tts.length === 1 && tts[0][0] === 'Червоний' && tts[0][1] === 'uk-UA', 'голос через системний синтезатор: ' + JSON.stringify(tts));
  await p.evaluate(() => { __calls.length = 0; ocrSpeak('Перше речення. Second sentence.') }); await p.waitForTimeout(400);
  const tts2 = await p.evaluate(() => __calls.filter(c => c[1] === 'speak').map(c => c[2].text));
  ok(tts2.length === 2, 'читання тексту вголос по реченнях: ' + JSON.stringify(tts2));
  // збереження кадру → «Галерея»
  await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(1500); await p.evaluate(() => { magFreeze(); render() }); await p.waitForTimeout(200);
  await p.evaluate(() => { __calls.length = 0 }); await p.click('#magSave'); await p.waitForTimeout(600);
  const sv = await p.evaluate(() => { const c = __calls.find(c => c[1] === 'saveFile'); return c && [c[2].name, c[2].mime, c[2].data.length] }); const tst = await p.textContent('.toast').catch(() => '');
  ok(sv && /^SeeColor-lupa-.*\.jpg$/.test(sv[0]) && sv[1] === 'image/jpeg' && sv[2] > 1000 && /Галерею/.test(tst), 'кадр → Галерея: ' + JSON.stringify(sv) + ' «' + tst + '»');
  // оновлення
  await p.evaluate(() => { settOpen('about') }); await p.waitForTimeout(300);
  ok(await p.isVisible('#updCheck') && !(await p.isVisible('#ocrDel')), 'налаштування: є «Перевірити оновлення»');
  await p.click('#updCheck'); await p.waitForSelector('#upd #updGo', { timeout: 5000 });
  const tx = await p.textContent('#upd'); ok(/версія 19 \(у вас — 18\)/i.test(tx) && /Нове: перевірка/.test(tx) && /5,9 МБ/.test(tx), 'пропозиція оновлення: ' + tx.slice(0, 120).replace(/\s+/g, ' '));
  await p.screenshot({ path: OUT + '/upd-offer.png' });
  await p.click('#updGo'); await p.waitForTimeout(300); ok(/дозволити встановлення/i.test(await p.textContent('#upd')), 'немає дозволу → пояснення й кнопка «Дозволити»');
  await p.click('#upd .go1'); ok(await p.evaluate(() => __calls.some(c => c[1] === 'openInstallSettings')), 'відкрито налаштування дозволу');
  await p.evaluate(() => { __canInstall = true; document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(1200);
  const inst = await p.evaluate(() => [__calls.find(c => c[1] === 'downloadApk'), __calls.find(c => c[1] === 'install')]);
  ok(inst[0] && /v19\/SeeColor-v19\.apk$/.test(inst[0][2].url) && inst[1] && /SeeColor-update\.apk$/.test(inst[1][2].path), 'після дозволу: завантаження й системне вікно «Встановити»');
  ok(/100%/.test(await p.textContent('#upd')), 'прогрес завантаження до 100%'); await p.screenshot({ path: OUT + '/upd-done.png' });
  await p.evaluate(() => modalBack()); await p.waitForTimeout(300); if (!(await p.isVisible('#updCheck'))) { await p.evaluate(() => settOpen('about')); await p.waitForTimeout(300) }
  rel = { tag_name: 'v18', assets: [] }; await p.evaluate(() => __calls.length = 0); await p.click('#updCheck'); await p.waitForTimeout(700);
  ok(/найновіша версія \(18\)/.test(await p.textContent('.toast').catch(() => '')), 'та сама версія → «У вас найновіша»');
  rel = { tag_name: 'v20', assets: [] }; await p.click('#updCheck'); await p.waitForTimeout(700);
  ok(/ще збирається/.test(await p.textContent('.toast').catch(() => '')), 'реліз без APK → «ще збирається»');
  // автоперевірка: не частіше ніж раз на 12 год; «Пропустити» більше не пропонує
  rel = { tag_name: 'v21', body: '', assets: [{ name: 'SeeColor-v21.apk', size: 6e6, browser_download_url: 'u' }] };
  await p.evaluate(() => { LS.set('updAt', 0); updCheck(false) }); await p.waitForSelector('#upd', { timeout: 5000 }); await p.click('text=Пропустити цю версію'); await p.waitForTimeout(200);
  await p.evaluate(() => { LS.set('updAt', 0); updCheck(false) }); await p.waitForTimeout(800); ok(!(await p.isVisible('#upd')), 'пропущена версія більше не пропонується автоматично');
  ok(errs.length === 0, 'нет ошибок JS: ' + errs.join('; '));
  await b.close(); srv.close(); console.log(fails ? 'Помилок: ' + fails : 'Всё в порядке'); process.exit(fails ? 1 : 0);
})();
