// node tests/run.js — проверки в Chromium (Playwright). Сервер поднимается сам.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), OUT = process.env.OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, s) => { let p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return } s.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' }[path.extname(p)] || 'application/octet-stream' }); s.end(d) }) });
let fails = 0; const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++ };
(async () => {
  await new Promise(r => srv.listen(8765, r)); const URL0 = 'http://localhost:8765/index.html';
  // 1. Названия известных цветов (без камеры)
  let b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  let p = await b.newPage({ viewport: { width: 400, height: 850 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL0 + '?x'); await p.evaluate(() => { localStorage.clear(); }); await p.goto(URL0);
  const cases = [['#FF0000','red'],['#00A000','green'],['#0000FF','blue'],['#FFFF00','yellow'],['#FFA500','orange'],['#808000','green'],['#7F7F7F','gray'],['#F8F8F8','white'],['#101010','black'],['#8B4513','brown'],['#FFC0CB','pink'],['#800080','purple'],['#40E0D0','teal'],['#87CEEB','lblue'],['#F5F5DC','beige'],['#6B8E23','green'],['#B22222','red']];
  const res = await p.evaluate(cs => cs.map(([hx]) => { const a = analyse(hex2rgb(hx).map(v => S2L[v])); return [hx, FK[DICT[a.i].f], COLORS[a.i][3], COLORS[a.i][4], COLORS[a.i][2], a.d.toFixed(1), T.ru.L[a.li], T.ru.C[a.ci]] }), cases);
  res.forEach((r, i) => ok(r[1] === cases[i][1], r.join(' | ')));
  // все словари полны
  ok(await p.evaluate(() => COLORS.every(c => c.length === 5 && FAM[c[1]] && /^#[0-9A-F]{6}$/.test(c[0]))), 'словарь цветов: формат и группы');
  ok(await p.evaluate(() => { const k = Object.keys(T.en); return ['uk', 'ru'].every(l => k.every(x => x in T[l])) }), 'тексты: все ключи на uk/ru');
  await p.screenshot({ path: OUT + '/home.png' });
  for (const s of ['find', 'dalt', 'mag', 'hist', 'set']) { await p.evaluate(s => go(s), s); await p.waitForTimeout(1500); await p.screenshot({ path: OUT + '/' + s + '.png' }); await p.evaluate(() => home()) }
  await p.evaluate(() => go('find')); await p.waitForFunction(() => FIND.lut, null, { timeout: 60000 }); await p.waitForTimeout(800); await p.screenshot({ path: OUT + '/find2.png' });
  ok(/%/.test(await p.textContent('#fSt')), 'найти цвет: ' + await p.textContent('#fSt'));
  await p.evaluate(() => home()); await p.click('#hlp'); await p.screenshot({ path: OUT + '/help.png' }); await p.click('#hlp');
  ok(errs.length === 0, 'нет ошибок JS: ' + errs.join('; ')); await b.close();
  // 2. Камера с известным цветом
  for (const [hx, lang, expFam] of [['#6B8E23', 'ru', 'green'], ['#C04000', 'uk', 'brown'], ['#1E90FF', 'en', 'lblue']]) {
    const f = path.join(OUT, 'cam.y4m'); execFileSync('python3', [path.join(__dirname, 'make_y4m.py'), f, hx]);
    b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + f] });
    p = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 2 }); const e2 = []; p.on('pageerror', e => e2.push(e.message));
    await p.goto(URL0); await p.evaluate(l => { localStorage.setItem('sc.set', JSON.stringify({ lang: l })) }, lang); await p.goto(URL0 + '?open=color');
    await p.waitForTimeout(2500);
    const fam = await p.evaluate(() => COL.cur && FK[DICT[COL.cur.i].f]), txt = await p.textContent('#rFam') + ' / ' + await p.textContent('#rName') + ' / ' + await p.textContent('#rHex');
    ok(fam === expFam, 'камера ' + hx + ' → ' + txt);
    await p.screenshot({ path: OUT + '/color-' + lang + '.png' });
    if (lang === 'ru') { // сравнение: запомнить и проверить «тот же цвет»
      await p.click('text=Сравнить'); await p.waitForTimeout(600); ok(/Тот же цвет/.test(await p.textContent('#rCmp')), 'сравнение: ' + await p.textContent('#rCmp'));
      await p.click('text=Стоп-кадр'); await p.waitForTimeout(300); await p.mouse.click(200, 150); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/color-frozen.png' });
      await p.click('text=Сохранить'); await p.evaluate(() => go('hist')); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/hist2.png' });
      await p.evaluate(() => go('dalt')); await p.waitForTimeout(1500); await p.screenshot({ path: OUT + '/dalt2.png' });
    }
    ok(e2.length === 0, 'нет ошибок JS (' + lang + '): ' + e2.join('; ')); await b.close();
  }
  srv.close(); console.log(fails ? '\nОШИБОК: ' + fails : '\nВсё в порядке'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
