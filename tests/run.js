// node tests/run.js — проверки в Chromium (Playwright). Сервер поднимается сам. Скриншоты — в tests/out (или $OUT).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), OUT = process.env.OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, s) => { let p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return } s.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' }[path.extname(p)] || 'application/octet-stream' }); s.end(d) }) });
// PART=1…4 — только часть проверок, чтобы запускать их одновременно: for i in 1 2 3 4; do PART=$i node tests/run.js & done; wait
const on = n => !process.env.PART || +process.env.PART === n;
let fails = 0; const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++ };
const ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
const y4m = hx => { const f = path.join(OUT, 'cam-' + hx.slice(1) + '.y4m'); execFileSync('python3', [path.join(__dirname, 'make_y4m.py'), f, hx]); return f };
// без мастера первого запуска и предложений обучения (их проверяем отдельно)
const quiet = (lang, extra) => { localStorage.setItem('sc.setup', '1'); localStorage.setItem('sc.set', JSON.stringify(Object.assign({ lang, tourOffer: false }, extra || {}))) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = `http://localhost:${srv.address().port}/index.html`;
  let b, p; if (on(1)) { b = await chromium.launch({ args: ARGS });
  p = await b.newPage({ viewport: { width: 400, height: 850 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  // 1. Первый запуск: язык → вопрос; затем обучение по шагам на главном экране
  await p.goto(URL0); await p.evaluate(() => localStorage.clear()); await p.goto(URL0);
  ok(await p.isVisible('#setup'), 'первый запуск: мастер показан'); await p.screenshot({ path: OUT + '/setup1.png' });
  await p.click('#suLang [data-v=ru]'); ok(/Шаг 1 из 4/.test(await p.textContent('#setup')) && /не медицинское/.test(await p.textContent('#setup')), 'первая настройка: язык сразу, предупреждение');
  await p.click('#suNext'); await p.click('#stTxt [data-v=l]'); ok(await p.evaluate(() => settings.txt === 'l'), 'первая настройка: размер текста сразу'); await p.click('#stTxt [data-v=m]');
  await p.click('#suNext'); ok(/различаете цвета/.test(await p.textContent('#setup')), 'первая настройка: вопрос о цветах'); await p.click('#setup [data-v=tri]'); await p.screenshot({ path: OUT + '/setup2.png' });
  await p.evaluate(() => appBack()); ok(/Шаг 2/.test(await p.textContent('#setup')), 'первая настройка: «Назад» — предыдущий шаг'); await p.click('#suNext'); await p.click('#suNext');
  ok(await p.evaluate(() => settings.dzType === 'tri'), 'первая настройка: ответ настроил фильтр'); await p.click('#suTeach'); await p.waitForTimeout(500);
  ok(/1 \/ 5/.test(await p.textContent('#tourBox')), 'обучение: шаг 1 из 5'); await p.screenshot({ path: OUT + '/tour.png' });
  await p.click('.tend');
  await p.evaluate(() => { settings.tourOffer = false; saveSettings() });
  // 2. Названия известных цветов
  const cases = [['#FF0000','red'],['#00A000','green'],['#0000FF','blue'],['#FFFF00','yellow'],['#FFA500','orange'],['#808000','green'],['#7F7F7F','gray'],['#F8F8F8','white'],['#101010','black'],['#8B4513','brown'],['#FFC0CB','pink'],['#800080','purple'],['#40E0D0','teal'],['#87CEEB','lblue'],['#F5F5DC','beige'],['#B22222','red']];
  const res = await p.evaluate(cs => cs.map(([hx]) => { const a = analyse(hex2rgb(hx).map(v => S2L[v])); return [hx, FK[DICT[a.i].f], COLORS[a.i][3]] }), cases);
  ok(res.every((r, i) => r[1] === cases[i][1]), 'названия 16 известных цветов: ' + res.filter((r, i) => r[1] !== cases[i][1]).map(r => r.join(' ')).join('; '));
  ok(await p.evaluate(() => COLORS.every(c => c.length === 5 && FAM[c[1]] && /^#[0-9A-F]{6}$/.test(c[0]))), 'словарь цветов: формат и группы');
  ok(await p.evaluate(() => { const miss = []; const walk = (a, b, pre) => { for (const k in a) { if (!(k in b)) miss.push(pre + k); else if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) walk(a[k], b[k], pre + k + '.'); else if (Array.isArray(a[k]) && a[k].length !== b[k].length) miss.push(pre + k + '[]') } }; ['uk', 'ru'].forEach(l => walk(T.en, T[l], l + ':')); return miss.length ? miss : true }) === true, 'тексты: все ключи на uk/ru');
  ok(await p.evaluate(() => ['uk', 'ru', 'en'].every(l => HELP[l].length === HELP_KEYS.length)), 'справка: все пункты на трёх языках');
  // 3. Таблицы теста: для «своего» типа дальтонизма цифра сливается с фоном, для нормального зрения — видна
  const pl = await p.evaluate(() => { const lab = (M, c) => lin2lab(...M.map(r => r.reduce((s, v, k) => s + v * c[k], 0)).map(v => Math.min(1, Math.max(0, v)))); const out = [];
    for (const ty of ['prot', 'deu', 'tri']) for (const st of [0, 1, 2]) { const pt = makePlate(ty, st, 5, 1234 + st); const { B, F } = pt.cols; const LMS = [[17.8824,43.5161,4.11935],[3.45565,27.1554,3.86714],[0.0299566,0.184309,1.46709]], lm = c => LMS.slice(0, 2).map(r => r.reduce((s, v, k) => s + v * c[k], 0)); const blind = ty === 'tri' ? Math.max(...lm(B).map((v, i) => Math.abs(v - lm(F)[i]) / v)) * 100 : de2000(lab(SIM[ty], B), lab(SIM[ty], F)); out.push([ty, st, de2000(lin2lab(...B), lin2lab(...F)).toFixed(1), blind.toFixed(2), pt.dots.length]) } return out });
  pl.forEach(r => ok(+r[2] > 10 && +r[3] < 1.5 && r[4] > 500, 'таблица ' + r[0] + '/' + r[1] + ': ΔE обычное ' + r[2] + ', для дальтоника ' + r[3] + ', кружков ' + r[4]));
  // 4. Прохождение теста: «как дейтеран» (не видит красно-зелёных таблиц) → результат и применение фильтра
  await p.evaluate(() => go('test')); await p.screenshot({ path: OUT + '/test-intro.png' }); await p.click('#tStartP');
  await p.screenshot({ path: OUT + '/test-plate.png' });
  for (let i = 0; i < 9; i++) { const pt = await p.evaluate(() => { const x = TEST.plates[TEST.i]; return [x.type, x.str, x.d] }); const see = pt[0] === 'ctrl' || pt[0] === 'tri' || (pt[0] === 'prot' && pt[1] === 2); if (see) await p.click('.tkeys button:text-is("' + pt[2] + '")'); else await p.click('.tno') }
  const tr = await p.textContent('.tres'); ok(/дейтеран/.test(tr) && /сильное/.test(tr), 'тест: ' + tr); await p.screenshot({ path: OUT + '/test-res.png' });
  await p.click('text=Применить'); await p.waitForTimeout(400); ok(await p.evaluate(() => scr === 'dalt' && settings.dzType === 'deu' && settings.dzK === 2), 'тест: фильтр «дейтеран, сильно» применён');
  // 4б. Все цветные таблицы не видны (как при катаракте) → без диагноза, совет — крупные поля
  await p.evaluate(() => { TEST.st = 'intro'; go('test') }); await p.click('#tStartP');
  for (let i = 0; i < 9; i++) { const pt = await p.evaluate(() => { const x = TEST.plates[TEST.i]; return [x.type, x.d] }); if (pt[0] === 'ctrl') await p.click('.tkeys button:text-is("' + pt[1] + '")'); else await p.click('.tno') }
  let tr2 = await p.textContent('.tres'); ok(/ни одной цветной таблицы/.test(tr2) && !/дейтеран-нарушение/.test(tr2) && await p.isVisible('text=Тест крупными полями'), 'таблицы не видны → без диагноза, совет «крупные поля»');
  await p.screenshot({ path: OUT + '/test-allfail.png' });
  // 4в. Контроль не пройден → ничего о цветовосприятии
  await p.evaluate(() => { TEST.st = 'intro'; go('test') }); await p.click('#tStartP'); for (let i = 0; i < 9; i++) await p.click('.tno');
  tr2 = await p.textContent('.tres'); ok(/Контрольное задание/.test(tr2) && !/норме|нарушение \(/.test(tr2), 'контроль не пройден → без выводов');
  // 4г. Крупные поля, «катаракта»: отвечает как дейтеран + видит синее/жёлтое → дейтеран; поля одного цвета, кроме одного
  await p.evaluate(() => { TEST.st = 'intro'; go('test') }); await p.click('#tVis button:nth-child(2)'); await p.screenshot({ path: OUT + '/test-intro-cat.png' });
  ok(await p.evaluate(() => document.querySelector('.scr .go1').id === 'tStartF'), 'при «катаракте» первым предложены крупные поля');
  await p.click('#tStartF'); await p.screenshot({ path: OUT + '/test-fields.png' });
  ok(await p.evaluate(() => { const b = [...document.querySelectorAll('.tf')].map(x => x.style.background); return new Set(b).size === 2 && document.querySelectorAll('.tf').length === 3 }), 'поля: три квадрата, один отличается');
  for (let i = 0; i < 10; i++) { const pt = await p.evaluate(() => { const x = TEST.plates[TEST.i]; return [x.type, x.str, x.odd] }); const see = pt[0] === 'ctrl' || pt[0] === 'tri' || (pt[0] === 'prot' && pt[1] === 2); if (see) await p.click('.tf >> nth=' + pt[2]); else await p.click('.tno') }
  tr2 = await p.textContent('.tres'); ok(/Крупные поля/.test(tr2) && /дейтеран/.test(tr2), 'поля: ' + tr2); await p.screenshot({ path: OUT + '/test-fields-res.png' });
  // 4д. Катаракта + тритан-результат → пояснение про хрусталик
  await p.evaluate(() => { TEST.st = 'intro'; go('test') }); await p.click('#tStartF');
  for (let i = 0; i < 10; i++) { const pt = await p.evaluate(() => { const x = TEST.plates[TEST.i]; return [x.type, x.odd] }); if (pt[0] !== 'tri') await p.click('.tf >> nth=' + pt[1]); else await p.click('.tno') }
  tr2 = await p.textContent('.tres'); ok(/хрусталик/.test(tr2) && /тритан/.test(tr2), 'катаракта + тритан → пояснение про хрусталик');
  // 4е. Масштабирование двумя пальцами: по умолчанию выключено, в ⚙️ можно включить
  ok(await p.evaluate(() => /user-scalable=no/.test(document.querySelector('meta[name=viewport]').content) && document.documentElement.classList.contains('nozoom')), 'масштабирование жестом выключено');
  ok(await p.evaluate(() => { settings.zoom = true; applyZoom(); const on = /user-scalable=yes/.test(document.querySelector('meta[name=viewport]').content) && !document.documentElement.classList.contains('nozoom'); settings.zoom = false; applyZoom(); return on }), 'масштабирование включается настройкой');
  // 5. Настройки и справка — окна, «Назад» закрывает окно
  const scr0 = await p.evaluate(() => scr); await p.click('#setBtn'); ok(await p.isVisible('#sett'), 'настройки открыты (группа экрана)'); await p.screenshot({ path: OUT + '/settings.png' });
  await p.click('#stClose'); ok(await p.isVisible('#sett .st-gr') && /Настройки/.test(await p.textContent('#sett h2')), 'страница → «✕ Закрыть» → список групп');
  await p.click('#sett [data-g=scr]'); await p.click('#sett [data-p=view]'); await p.goBack(); await p.waitForTimeout(200); ok(await p.isVisible('#sett [data-p=view]'), '«Назад» со страницы — в список, группа раскрыта'); await p.screenshot({ path: OUT + '/settings-main.png' });
  await p.goBack(); await p.waitForTimeout(200); ok(!(await p.isVisible('#sett')) && await p.evaluate(s0 => scr === s0, scr0), '«Назад» закрыл настройки, остались на экране');
  await p.click('#helpBtn'); ok(await p.isVisible('#help details[open]'), 'справка экрана открыта'); await p.screenshot({ path: OUT + '/help.png' });
  await p.click('.hall'); await p.screenshot({ path: OUT + '/help-all.png' }); await p.click('#help .x'); await p.waitForTimeout(200);
  ok(!(await p.isVisible('#help')), 'справка закрыта');
  await p.evaluate(() => home()); for (const s of ['find', 'sig', 'mag', 'hist']) { await p.evaluate(s => go(s), s); await p.waitForTimeout(1200); await p.screenshot({ path: OUT + '/' + s + '.png' }) }
  await p.evaluate(() => home()); await p.screenshot({ path: OUT + '/home.png' });
  // 5. Плитки главного экрана: порядок, скрыть, ⭐, размеры, «На весь экран»
  const order = () => p.$$eval('#main .tg .tile, #main .tfit .tile', b => b.map(x => x.className.match(/t-(\w+)/)[1]));
  ok((await order()).join() === 'color,find,dalt,sig,test,mag,hist', 'плитки: порядок по умолчанию');
  await p.click('#tileEdit'); await p.screenshot({ path: OUT + '/tiles-edit.png' });
  await p.click('.tgedit .t-hist .tmp'); await p.click('.tgedit .t-hist .tmp');
  await p.click('.tgedit .t-dalt .tmv'); await p.click('.tgedit .t-sig .tms');
  ok(await p.isDisabled('.tgedit .t-color .tmp'), 'плитки: первую нельзя сдвинуть раньше');
  await p.screenshot({ path: OUT + '/tiles-edit2.png' }); await p.click('.tedone');
  ok((await order()).join() === 'color,sig,find,hist,test,mag', 'плитки: передвинуть, скрыть, ⭐ — ' + (await order()).join());
  ok(await p.$eval('#main .t-sig', b => b.classList.contains('big')), 'плитки: ⭐ во всю ширину');
  await p.reload(); await p.waitForTimeout(300);
  ok((await order()).join() === 'color,sig,find,hist,test,mag', 'плитки: порядок сохраняется после перезапуска');
  for (const sz of ['s', 'l', 'xl']) { await p.evaluate(z => { settings.size = z; saveSettings(); render() }, sz); await p.screenshot({ path: OUT + '/tiles-' + sz + '.png' }) }
  ok(await p.evaluate(() => { const t = [...document.querySelectorAll('#main .tile:not(.big)')]; return t.length > 1 && t.every(x => Math.abs(x.offsetWidth - t[0].offsetWidth) < 2 && x.offsetWidth > innerWidth * 0.8) }), 'плитки: «очень крупные» — по одной в ряд');
  const fit = async (w, hh, nm) => { await p.setViewportSize({ width: w, height: hh }); await p.waitForTimeout(250);
    const r = await p.evaluate(() => { const m = $('#main'), box = $('#tFit'), bb = box.getBoundingClientRect(); let area = 0, over = 0; const tl = [...box.querySelectorAll('.tile')];
      tl.forEach(t => { const q = t.getBoundingClientRect(); area += q.width * q.height; if (q.bottom > bb.bottom + 1 || q.right > bb.right + 1 || t.scrollHeight > t.clientHeight + 2) over++ });
      const gaps = bb.width * bb.height - area; return { n: tl.length, scroll: m.scrollHeight > m.clientHeight + 1 || document.documentElement.scrollHeight > innerHeight + 1, fill: (area / (bb.width * bb.height)).toFixed(2), over, bottom: Math.round(innerHeight - $('#tileEdit').getBoundingClientRect().bottom) } });
    ok(!r.scroll && r.over === 0 && +r.fill > 0.85 && r.bottom >= 0 && r.bottom < 30, 'плитки «На весь экран» ' + nm + ': ' + JSON.stringify(r)); await p.screenshot({ path: OUT + '/tiles-fit-' + nm + '.png' }) };
  await p.evaluate(() => { settings.size = 'fit'; saveSettings(); render() }); await p.waitForTimeout(200);
  await fit(400, 850, 'phone'); await fit(360, 640, 'small'); await fit(850, 400, 'land');
  await p.evaluate(() => { settings.tiles.dalt = 1; settings.star = {}; saveSettings(); render() }); await fit(400, 850, 'all7');
  await p.evaluate(() => { for (const k in settings.tiles) settings.tiles[k] = 0; settings.tiles.color = 1; settings.tiles.find = 1; saveSettings(); render() }); await fit(400, 850, 'two');
  await p.setViewportSize({ width: 400, height: 850 });
  await p.click('#tileEdit'); await p.click('.tgedit .t-find .tmv'); await p.click('.tgedit .t-color .tmv');
  ok(await p.evaluate(() => settings.tiles.color === 1), 'плитки: последнюю нельзя скрыть');
  await p.click('.tereset'); await p.click('#stYes'); await p.waitForTimeout(100); await p.click('.tedone');
  ok((await order()).join() === 'color,find,dalt,sig,test,mag,hist' && await p.evaluate(() => settings.size === 'm'), 'плитки: «Как было» возвращает всё');
  await p.click('#setBtn'); ok(await p.evaluate(() => document.querySelectorAll('#sett .st-gr').length === 6 && !document.querySelector('#sett .st-sub')), 'настройки: с главного экрана — список из шести групп'); await p.evaluate(() => SETT.show('view'));
  // v32: единый стиль (DESIGN.md): «Размер текста», шапка в одну строку, «✕ Закрыть» справа
  { const fs = q => p.evaluate(q => parseFloat(getComputedStyle(document.querySelector(q)).fontSize), q), f0 = await fs('#sett .st-l');
    ok(await p.evaluate(() => settings.txt === 'm' && !document.documentElement.style.getPropertyValue('--ts')), 'размер текста: по умолчанию обычный, ничего не меняется');
    await p.click('#stTxt [data-v=xl]'); ok(Math.abs(await fs('#sett .st-l') - f0 * 1.3) < .1 && await p.evaluate(() => LS.get('set', {}).txt === 'xl') && await p.evaluate(() => { SETT.open('scr'); return /Очень крупный/.test($('#sett [data-p=view] .s').textContent) }), 'размер текста: +30 % сразу, сохранено, видно в сводке');
    ok(await p.evaluate(() => { const x = document.querySelector('#sett .st-h .x').getBoundingClientRect(), t = document.querySelector('#sett .st-h h2').getBoundingClientRect(); return x.left >= t.right && document.querySelector('#sett .st-h .x').textContent === '✕ Закрыть' }), '«✕ Закрыть» справа от заголовка');
    await p.click('#sett .x'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => { const v = [...document.querySelectorAll('header>*')].filter(e => e.getClientRects().length); return v.map(e => e.id).join() === 'ttl,setBtn,helpBtn' && !document.querySelector('#ttl').textContent && document.querySelector('#ttl .logo').alt === t('app') }), 'шапка на главном: логотип без названия, ⚙️, ❓');
    const vp = p.viewportSize(), bad = [];
    for (const [w, h] of [[240, 560], [360, 740]]) { await p.setViewportSize({ width: w, height: h });
      for (const s of ['color', 'find', 'dalt', 'sig', 'test', 'mag', 'hist', 'home']) { await p.evaluate(s => { scr = s; render() }, s); await p.waitForTimeout(120);
        const e = await p.evaluate(() => { const m = document.querySelector('#main'), tt = document.querySelector('#ttl .tt'), sd = document.querySelector('.side'); const r = [];
          if (document.documentElement.scrollWidth > innerWidth || m.scrollWidth > m.clientWidth + 1) r.push('вбок'); if (tt && (tt.scrollWidth > tt.clientWidth + 1 || tt.scrollHeight > tt.clientHeight + 2)) r.push('название');
          if (sd && sd.getBoundingClientRect().bottom - 5 > m.getBoundingClientRect().bottom + 1) r.push('панель'); return r.join('+') }); if (e) bad.push(w + ' ' + s + ' ' + e) } }
    ok(!bad.length, '+30 % при ширине 240 и 360: ничего не уходит за край, название экрана целиком ' + bad.join('; '));
    await p.setViewportSize(vp); await p.evaluate(() => { settings.txt = 'm'; saveSettings(); applyText(); scr = 'home'; render() });
    await p.evaluate(() => tourOffer('home')); ok(await p.evaluate(() => document.querySelector('.tyes').getBoundingClientRect().left < document.querySelector('.tno2').getBoundingClientRect().left), 'вопрос об обучении: «Да, показать» слева'); await p.evaluate(() => tourEnd());
    await p.click('#setBtn'); await p.evaluate(() => SETT.show('home')) }
  await p.click('#sett .st-pick .st-o'); await p.click('#stAsk [data-v=fit]'); await p.click('#stClose'); await p.click('#stClose'); await p.waitForTimeout(300);
  ok(await p.isVisible('#tFit'), 'настройки: размер «На весь экран» применён'); await p.evaluate(() => { settings.size = 'm'; saveSettings(); render() });
  // 5б. Запуск там, где закончили (по умолчанию включено); «Назад» — на главный; выключено — главный
  await p.evaluate(() => go('mag')); await p.reload(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => scr) === 'mag', 'запуск: открылся экран, где закончили (Лупа)');
  await p.goBack(); await p.waitForTimeout(300); ok(await p.evaluate(() => scr) === 'home', 'запуск: «Назад» ведёт на главный');
  await p.reload(); await p.waitForTimeout(300); ok(await p.evaluate(() => scr) === 'home', 'запуск: вышли с главного — открылся главный');
  await p.evaluate(() => go('hist')); await p.evaluate(() => { settOpen('scr'); SETT.show('home') }); await p.click('label:has(#setResume)'); ok(!await p.isChecked('#setResume') && !await p.evaluate(() => $('#setResume').closest('label').classList.contains('on')), 'крупная галочка: нажатие на всю строку'); await p.click('#stClose'); await p.click('#stClose');
  await p.reload(); await p.waitForTimeout(300); ok(await p.evaluate(() => scr) === 'home' && await p.evaluate(() => settings.resume === false), 'запуск: настройка выключена — главный экран');
  await p.evaluate(() => { settings.resume = true; saveSettings() });
  // Автор: ⚙️ → «О приложении» и справка
  ok(await p.evaluate(() => { settOpen(); SETT.show('web'); return !!document.querySelector('.sx [data-p=web]') && !document.querySelector('#webApk') }), 'сайт: «Это версия с сайта»; на компьютере без ссылки на APK'); await p.evaluate(() => SETT.back());
  await p.evaluate(() => { settOpen(); SETT.show('about') }); await p.waitForTimeout(200);
  const au = await p.evaluate(() => [$('#abAuthor') && $('#abAuthor').href, $('#abSrc') && $('#abSrc').href, $('#abAuthor') && $('#abAuthor').textContent]);
  ok(au[0] === 'https://github.com/bispalov' && au[1] === 'https://github.com/bispalov/SeeColor' && /@bispalov/.test(au[2]), 'о приложении: автор и исходный код ' + au.join(' '));
  await p.screenshot({ path: OUT + '/about.png' }); await p.goBack(); await p.waitForTimeout(200);
  await p.evaluate(() => drawHelp(null)); const hl = await p.$$eval('#help details.hi2:first-of-type a', x => x.map(a => a.href));
  ok(hl.includes('https://github.com/bispalov') && hl.includes('https://github.com/bispalov/SeeColor'), 'справка: ссылки на автора и код ' + hl.join(' '));
  await p.$eval('#help details.hi2', d => d.open = true); await p.screenshot({ path: OUT + '/help-about.png' }); await p.goBack(); await p.waitForTimeout(200);
  ok(errs.length === 0, 'нет ошибок JS: ' + errs.join('; ')); await b.close();
  } if (on(2)) {
  // 6. Камера с известным цветом; кнопки не двигаются при смене цвета (короткое и длинное название)
  for (const [hx, lang, expFam] of [['#6B8E23', 'ru', 'green'], ['#C04000', 'uk', 'brown'], ['#1E90FF', 'en', 'lblue']]) {
    b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + y4m(hx)] });
    p = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 2 }); const e2 = []; p.on('pageerror', e => e2.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, lang); await p.goto(URL0 + '?open=color'); await p.waitForTimeout(2500);
    const fam = await p.evaluate(() => COL.cur && FK[DICT[COL.cur.i].f]), txt = await p.textContent('#rFam') + ' / ' + await p.textContent('#rName');
    ok(fam === expFam, 'камера ' + hx + ' → ' + txt);
    await p.screenshot({ path: OUT + '/color-' + lang + '.png' });
    const pos = () => p.evaluate(() => [...document.querySelectorAll('.bg button')].map(b => Math.round(b.getBoundingClientRect().top)).join(','));
    const p0 = await pos(); await p.evaluate(() => { const lin = hex2rgb('#FFFACD').map(v => S2L[v]); const a = analyse(lin); a.i = COLORS.findIndex(c => c[2] === 'Medium violet red'); showRes(a) }); const p1 = await pos();
    ok(p0 === p1, 'кнопки на месте при длинном названии (' + p0.split(',')[0] + ')');
    if (lang === 'ru') {
      await p.click('#bPin'); await p.waitForTimeout(600); const cmp = await p.textContent('#rHex'); ok(/Тот же цвет/.test(cmp), 'сравнение: ' + cmp); ok(p0 === await pos(), 'кнопки на месте при сравнении');
      await p.click('#bTips'); ok(await p.isVisible('#tipsM li'), 'советы открыты'); await p.screenshot({ path: OUT + '/tips.png' }); await p.goBack(); await p.waitForTimeout(300);
      ok(!(await p.isVisible('#tipsM')) && await p.evaluate(() => settings.tipsSeen), 'советы закрыты «Назад», кнопка больше не мигает');
      // «Всё о цвете»: стоп-кадр, картинка с кружком, тон и все языки; касание картинки — другое место; «Назад» — остаёмся на стоп-кадре
      await p.evaluate(() => { COL.pin = null; render() }); await p.waitForFunction(() => document.querySelectorAll('#rChar>div').length === 3, null, { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(1000);
      const fitCells = await p.evaluate(() => [...document.querySelectorAll('#rChar b, #rChar .k')].every(x => x.scrollWidth <= x.clientWidth + 1) && document.querySelectorAll('#rChar>div').length === 3);
      ok(fitCells, 'светлота, насыщенность и тон — три ячейки, текст помещается');
      await p.setViewportSize({ width: 240, height: 560 }); // v32: все слова целиком и на узком экране
      const cut = await p.evaluate(() => { loopStop(); const a = { ...COL.cur }, bad = new Set(); for (let l = 0; l < 5; l++) for (let c = 0; c < 5; c++) for (let n = 0; n < 3; n++) { a.li = l; a.ci = c; a.tone = n; showRes(a); document.querySelectorAll('#rChar b,#rChar .k').forEach(x => { if (x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 2) bad.add(x.textContent) }) } return [...bad].join() });
      ok(!cut, 'ширина 240: слова в ячейках не обрезаны ' + cut); await p.setViewportSize({ width: 400, height: 850 }); await p.evaluate(() => render()); await p.waitForFunction(() => document.querySelectorAll('#rChar>div').length === 3, null, { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(1000);
      await p.click('#bInfo'); await p.waitForTimeout(400);
      const st = await p.evaluate(() => [COL.fr, !!COL.snap, !!$('#ciPic'), scr]); ok(st[0] && st[1] && st[2], 'всё о цвете: сделан стоп-кадр, видно место ' + st);
      const info = await p.textContent('#colInfo'); ok(/Тон/.test(info) && /Українська/.test(info) && /English/.test(info) && /HEX/.test(info), 'всё о цвете: тон, три языка, HEX');
      await p.screenshot({ path: OUT + '/color-info.png' });
      await p.click('#ciPic', { position: { x: 20, y: 20 } }); await p.waitForTimeout(200); ok(await p.evaluate(() => COL.pt[0] < 0.2), 'всё о цвете: касание картинки — другое место');
      await p.goBack(); await p.waitForTimeout(300); ok(!(await p.isVisible('#colInfo')) && await p.evaluate(() => scr === 'color' && COL.fr), '«Назад» закрыл, остался стоп-кадр');
      await p.screenshot({ path: OUT + '/color-after-info.png' }); await p.click('#bFr'); await p.waitForTimeout(500);
      // Увеличение стоп-кадра: кнопки ＋/−, два пальца, сдвиг; касание выбирает правильное место; интерфейс не масштабируется
      await p.click('#bFr'); await p.waitForTimeout(400); ok(await p.isVisible('#zIn'), 'стоп-кадр: кнопки увеличения');
      const ringXY = () => p.evaluate(() => { const r = $('#cR').getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2), Math.round(r.width)] });
      const r0 = await ringXY(); await p.click('#zIn'); await p.click('#zIn'); const r1 = await ringXY(); const z1 = await p.evaluate(() => COL.z);
      ok(Math.abs(z1 - 2.56) < 0.01 && Math.abs(r0[0] - r1[0]) < 3 && Math.abs(r0[1] - r1[1]) < 3 && Math.abs(r0[2] - r1[2]) < 3, '＋ увеличивает вокруг кружка, кружок того же размера: ' + z1 + ' ' + r0 + ' → ' + r1);
      ok(/2\.6×/.test(await p.textContent('#zLvl')), 'показан уровень увеличения');
      const tapChk = await p.evaluate(() => { const el = $('#cV'), b = el.parentNode.getBoundingClientRect(), [sw, sh] = srcSize(el), x = b.left + 30, y = b.top + 40;
        const ev = (t, id, X, Y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: X, clientY: Y, bubbles: true }));
        ev('pointerdown', 1, x, y); ev('pointerup', 1, x, y);
        const f0 = Math.max(b.width / sw, b.height / sh), ex = ((30 - COL.tx) / COL.z - (b.width - sw * f0) / 2) / (sw * f0), ey = ((40 - COL.ty) / COL.z - (b.height - sh * f0) / 2) / (sh * f0);
        const r = $('#cR').getBoundingClientRect(); return [Math.abs(COL.pt[0] - ex) < 0.005 && Math.abs(COL.pt[1] - ey) < 0.005, Math.abs(r.left + r.width / 2 - x) < 2 && Math.abs(r.top + r.height / 2 - y) < 2] });
      ok(tapChk[0] && tapChk[1], 'касание при увеличении: верное место, кружок под пальцем ' + tapChk);
      const pin = await p.evaluate(() => { const el = $('#cV'), b = el.parentNode.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        const ev = (t, id, X, Y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: X, clientY: Y, bubbles: true }));
        zSet(1); ev('pointerdown', 1, cx - 30, cy); ev('pointerdown', 2, cx + 30, cy); ev('pointermove', 1, cx - 90, cy); ev('pointermove', 2, cx + 90, cy); ev('pointerup', 1, cx - 90, cy); ev('pointerup', 2, cx + 90, cy);
        const zp = COL.z, pt = COL.pt.slice(); ev('pointerdown', 3, cx, cy); ev('pointermove', 3, cx + 60, cy); ev('pointerup', 3, cx + 60, cy);
        return [zp, COL.tx, pt.join() === COL.pt.join(), visualViewport.scale] });
      ok(Math.abs(pin[0] - 3) < 0.05 && pin[2] && pin[3] === 1, 'два пальца на картинке: ×3; сдвиг пальцем не выбирает место; страница не масштабирована ' + pin);
      await p.screenshot({ path: OUT + '/color-zoom.png' });
      await p.click('#zLvl'); ok(await p.evaluate(() => COL.z === 1 && $('#cV').style.transform === ''), 'кнопка «1×» — без увеличения');
      await p.click('#bFr'); await p.waitForTimeout(800);
      await p.click('#bFr'); await p.waitForTimeout(300); await p.mouse.click(200, 150); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/color-frozen.png' });
    }
    if (lang === 'ru') { // Лупа: стоп-кадр → «Какой здесь цвет?» → тот же кадр, то же увеличение; «Назад» — в Лупу на стоп-кадр
      await p.evaluate(() => { settings.magZ = 3; settings.magC = 2; saveSettings(); go('mag') }); await p.waitForTimeout(1500);
      ok(!(await p.isVisible('#magCol')), 'лупа: без стоп-кадра кнопки цвета нет');
      await p.click('.magbox .seg button:nth-child(2)'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/mag-frozen.png' });
      await p.click('#magCol'); await p.waitForTimeout(500);
      const mc = await p.evaluate(() => [scr, COL.fr, !!COL.snap, Math.round(COL.z * 10) / 10, COL.cur && FK[DICT[COL.cur.i].f]]);
      ok(mc[0] === 'color' && mc[1] && mc[2] && mc[3] === (await p.evaluate(() => Math.max(1, settings.magZ / MAG.zf))) && mc[4] === 'green', 'лупа → «Какой это цвет?»: стоп-кадр, увеличение, цвет настоящий ' + mc);
      await p.screenshot({ path: OUT + '/mag-to-color.png' });
      await p.goBack(); await p.waitForTimeout(400); ok(await p.evaluate(() => scr === 'mag' && MAG.fr && !!MAG.snap) && await p.isVisible('#magCol'), '«Назад» — снова Лупа на стоп-кадре');
      await p.evaluate(() => { settings.magZ = 2; settings.magC = 0; saveSettings() });
    }
    ok(e2.length === 0, 'нет ошибок JS (' + lang + '): ' + e2.join('; ')); await b.close();
  }
  } if (on(3)) {
  // 8. 📖 Прочитать текст (Лупа): вопрос о загрузке с размером → загрузка → текст крупно; второй раз без вопроса; удаление данных
  { const f = path.join(OUT, 'cam-text.y4m'); execFileSync('python3', [path.join(__dirname, 'make_y4m.py'), f, 'text', 'МОЛОКО|Їжак і ґудзик|Milk 2.5%']);
    b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + f] });
    p = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 2 }); const e3 = []; p.on('pageerror', e => e3.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sc.set')); s.magZ = 1; s.auto = false; localStorage.setItem('sc.set', JSON.stringify(s)) });
    await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(2000); ok(await p.isVisible('#magOcr'), 'лупа: кнопка «Прочитати текст»');
    await p.click('#magOcr'); await p.waitForTimeout(300);
    ok(await p.isVisible('#selBox') && await p.isVisible('#selRead') && await p.evaluate(() => MAG.fr), 'читання: стоп-кадр і рамка для виділення');
    await p.screenshot({ path: OUT + '/ocr-sel.png' });
    await p.goBack(); await p.waitForTimeout(300); ok(await p.evaluate(() => scr === 'mag' && !MAG.selOn && MAG.fr), '«Назад» прибирає рамку, лишається стоп-кадр');
    await p.click('#magOcr'); await p.waitForTimeout(300); await p.click('#selAll'); await p.waitForTimeout(400);
    const ask = await p.textContent('#ocrM'); ok(/один раз/.test(ask) && /МБ/.test(ask) && await p.isVisible('#ocrGo') && await p.evaluate(() => MAG.fr), 'перше читання: питає дозвіл, показує розмір (' + (ask.match(/≈[\d,.]+ МБ/) || [''])[0] + '), стоп-кадр зроблено');
    await p.screenshot({ path: OUT + '/ocr-ask.png' });
    const t0 = Date.now(); await p.click('#ocrGo'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/ocr-load.png' });
    await p.waitForSelector('#ocrTx, .ocrnone, #ocrM .warn', { timeout: 120000 }); const tx = await p.evaluate(() => OCR.text);
    ok(/МОЛОКО/i.test(tx) && /жак/.test(tx) && /Milk/i.test(tx), 'текст розпізнано за ' + Math.round((Date.now() - t0) / 1000) + ' с: ' + JSON.stringify(tx));
    await p.screenshot({ path: OUT + '/ocr-text.png' });
    await p.click('#ocrM button:has-text("A+")'); ok(await p.evaluate(() => settings.ocrFs === 32 && $('#ocrTx').style.fontSize === '32px'), 'шрифт тексту більшає');
    await p.goBack(); await p.waitForTimeout(300); ok(await p.evaluate(() => scr === 'mag' && MAG.fr), '«Назад» — Лупа на стоп-кадрі');
    // Вдруге: виділяємо рамкою лише перший рядок («МОЛОКО») пальцем — читається тільки він, без питання про завантаження
    await p.click('#magOcr'); await p.waitForTimeout(300);
    const pts = await p.evaluate(() => { const ov = $('#selOv').getBoundingClientRect(), c = $('#magV').parentNode.getBoundingClientRect(), W = MAG.snap.width, H = MAG.snap.height, s = Math.max(c.width / W, c.height / H), hh = Math.min(H, c.height / s), y0 = (H - hh) / 2;
      const fy = Y => (Y - y0) / hh; return [ov.left + ov.width * 0.01, ov.top + ov.height * fy(200), ov.left + ov.width * 0.99, ov.top + ov.height * fy(298)] });
    const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 6 }); await p.mouse.up() };
    const cs = await p.evaluate(() => { const b = $('#selBox').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom] });
    await drag(cs[0], cs[1], pts[0], pts[1]); await drag(cs[2], cs[3], pts[2], pts[3]);
    await p.screenshot({ path: OUT + '/ocr-sel2.png' }); await p.click('#selRead'); await p.waitForTimeout(300);
    ok(!(await p.isVisible('#ocrGo')), 'вдруге — без питання');
    await p.waitForSelector('#ocrTx, .ocrnone', { timeout: 60000 }); const t1 = await p.evaluate(() => OCR.text);
    ok(/МОЛОКО/i.test(t1) && !/Milk/i.test(t1) && !/жак/.test(t1), 'прочитано лише виділене: ' + JSON.stringify(t1));
    await p.goBack(); await p.waitForTimeout(200);
    // Мова тексту: «Укр» — розпізнає лише українською; «Читати вголос як» змінює голос
    await p.click('#magOcr'); await p.waitForTimeout(300); await p.click('#olSel button[data-l="uk"]');
    await p.click('#olSel button[data-l="ru"]'); ok(await p.evaluate(() => settings.ocrLang === 'ru' && ocrLangs().join() === 'ru,uk,en'), 'мова тексту: обрано російську — вона основна');
    await p.screenshot({ path: OUT + '/ocr-lang.png' }); await p.click('#selAll'); await p.waitForSelector('#ocrTx', { timeout: 60000 });
    const tU = await p.evaluate(() => [OCR.key, OCR.text, $('#olSay button.on').dataset.l, ocrTextLang(OCR.text)]);
    ok(tU[0] === 'ru+uk+en' && /МОЛОКО/.test(tU[1]) && /Milk/.test(tU[1]) && tU[2] === 'ru' && tU[3] === 'ru', 'розпізнано з російською першою, голос російський: ' + JSON.stringify(tU));
    await p.click('#olSay button[data-l="en"]'); ok(await p.evaluate(() => ocrTextLang(OCR.text) === 'en' && $('#ocrTx').lang === 'en'), '«Читати вголос як: Eng» — англійський голос');
    await p.screenshot({ path: OUT + '/ocr-say.png' }); await p.goBack(); await p.waitForTimeout(200);
    await p.evaluate(() => { settings.ocrLang = 'auto'; saveSettings() });
    await p.evaluate(() => settOpen('mag')); ok(await p.isVisible('#setOcrSel'), 'налаштування Лупи: виділяти область'); await p.uncheck('#setOcrSel'); await p.goBack(); await p.waitForTimeout(200); await p.goBack(); await p.waitForTimeout(200);
    await p.click('#magOcr'); await p.waitForTimeout(300); ok(!(await p.isVisible('#selBox')), 'без виділення — читає одразу'); await p.waitForSelector('#ocrTx', { timeout: 60000 }); await p.goBack(); await p.waitForTimeout(200);
    await p.evaluate(() => settOpen('mag')); const dt = await p.textContent('#sett'); ok(/завантажено/.test(dt) && await p.isVisible('#ocrDel'), 'налаштування: дані читання тексту видно');
    await p.click('#ocrDel'); await p.click('#stYes'); await p.waitForTimeout(500); ok(await p.evaluate(() => !ocrHave().core), 'дані читання тексту видалено');
    ok(e3.length === 0, 'нет ошибок JS (текст): ' + e3.join('; ')); await b.close(); }
  // 8б. Вертикальний кадр (як у телефона): вікно з рамкою того ж розміру, що й до неї; виділена одна строка не по центру — читається саме вона
  { const f = path.join(OUT, 'cam-portrait.y4m'); execFileSync('python3', [path.join(__dirname, 'make_y4m.py'), f, 'text', 'МОЛОКО|Їжак і ґудзик|Milk 2.5%', '#141414', '#F5F2E8', 'portrait']);
    b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + f] });
    p = await b.newPage({ viewport: { width: 390, height: 800 } }); const e5 = []; p.on('pageerror', e => e5.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sc.set')); Object.assign(s, { magZ: 1, auto: false }); localStorage.setItem('sc.set', JSON.stringify(s)); localStorage.setItem('sc.ocr', JSON.stringify({ core: true, l: ['uk', 'ru', 'en'] })) });
    await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(2000);
    const area = () => p.evaluate(() => { const c = $('#magV').parentNode.getBoundingClientRect(); return [Math.round(c.width), Math.round(c.height)] });
    const a0 = await area(); await p.click('#magOcr'); await p.waitForTimeout(300); const a1 = await area();
    ok(Math.abs(a0[1] - a1[1]) <= 2 && a0[0] === a1[0], 'рамка: вікно з кадром не зменшилось ' + a0 + ' → ' + a1);
    for (const [Y0, Y1, re, bad, nm] of [[-50, 35, /гудзик/, /МОЛОКО|Milk/, 'середній рядок'], [40, 125, /Milk/, /МОЛОКО|гудзик/, 'нижній рядок'], [-145, -55, /МОЛОКО/, /гудзик|Milk/, 'верхній рядок']]) {
      if (!(await p.isVisible('#selOv'))) { await p.click('#magOcr'); await p.waitForTimeout(300) }
      const pts = await p.evaluate(([Y0, Y1]) => { const ov = $('#selOv').getBoundingClientRect(), c = $('#magV').parentNode.getBoundingClientRect(), W = MAG.snap.width, H = MAG.snap.height, s = Math.max(c.width / W, c.height / H), hh = Math.min(H, c.height / s), y0 = (H - hh) / 2;
        return [ov.left + 4, ov.top + ov.height * (H / 2 + Y0 - y0) / hh, ov.right - 4, ov.top + ov.height * (H / 2 + Y1 - y0) / hh] }, [Y0, Y1]);
      const cs = await p.evaluate(() => { const b = $('#selBox').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom] });
      const drag = async (x0, y0, x1, y1) => { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 6 }); await p.mouse.up() };
      if (pts[1] < cs[3]) { await drag(cs[0], cs[1], pts[0], pts[1]); await drag(cs[2], cs[3], pts[2], pts[3]) } else { await drag(cs[2], cs[3], pts[2], pts[3]); await drag(cs[0], cs[1], pts[0], pts[1]) }
      await p.click('#selRead'); await p.waitForSelector('#ocrTx, .ocrnone', { timeout: 60000 }); const tx = await p.evaluate(() => OCR.text);
      ok(re.test(tx) && !bad.test(tx), 'вертикальний кадр, ' + nm + ': ' + JSON.stringify(tx)); await p.goBack(); await p.waitForTimeout(300);
    }
    await p.click('#magOcr'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/ocr-portrait-sel.png' });
    ok(e5.length === 0, 'нет ошибок JS (вертикальний кадр): ' + e5.join('; ')); await b.close(); }
  // 8в. Справжнє фото з телефона (білий і бірюзовий текст на фіолетовому, крапки й малюнок навколо): виділене і весь кадр
  } if (on(4)) {
  { b = await chromium.launch(); p = await b.newPage(); const e6 = []; p.on('pageerror', e => e6.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sc.set')); s.ocrLang = 'uk'; localStorage.setItem('sc.set', JSON.stringify(s)) }); await p.reload();
    const res = await p.evaluate(async () => {
      await ocrScript(); const B = ocrBase(); OCR.w = await Tesseract.createWorker(['ukr', 'rus', 'eng'], 1, { workerPath: B + 'worker.min.js', corePath: B + 'core', langPath: B + 'lang', workerBlobURL: false, cacheMethod: 'none' });
      const load = u => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width * 2.5; c.height = i.height * 2.5; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); r(c) }; i.src = u });
      const out = []; for (const f of ['sel', 'frame']) { MAG.snap = await load('tests/img/real-label-' + f + '.png'); OCR.vis = { x: 0, y: 0, w: MAG.snap.width, h: MAG.snap.height }; OCR.rect = f === 'sel' ? { x: 0, y: 0, w: 1, h: 1 } : null; const t0 = performance.now(); out.push((await ocrRecog(ocrCrop())).text + ' [' + ((performance.now() - t0) / 1000).toFixed(1) + ' с]') }
      await OCR.w.terminate(); OCR.w = null; return out });
    ok(/озчи/i.test(res[0]) && /ротов/i.test(res[0]) && /порожнини/i.test(res[0]), 'справжнє фото, виділене: ' + JSON.stringify(res[0]));
    ok(/озчи/i.test(res[1]) && /отов/i.test(res[1]) && /порожнини/i.test(res[1]), 'справжнє фото, весь кадр: ' + JSON.stringify(res[1]));
    ok(e6.length === 0, 'нет ошибок JS (справжнє фото): ' + e6.join('; ')); await b.close(); }
  // 8г. 💾 Зберегти стоп-кадр: вимкнено без стоп-кадру; на стоп-кадрі — JPEG видимої частини (Чітко — сірий)
  { b = await chromium.launch({ args: ARGS }); p = await b.newPage({ viewport: { width: 400, height: 850 }, acceptDownloads: true }); const e7 = []; p.on('pageerror', e => e7.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(1500);
    ok(await p.isDisabled('#magSave'), 'зберегти: без стоп-кадру кнопка вимкнена');
    await p.evaluate(() => { settings.magC = 1; saveSettings() }); await p.evaluate(() => { magFreeze(); render() }); await p.waitForTimeout(300);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#magSave')]); const fp = path.join(OUT, 'saved.jpg'); await dl.saveAs(fp);
    const info = await p.evaluate(async u => { const i = new Image(); await new Promise(r => { i.onload = r; i.src = u }); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let sat = 0; for (let k = 0; k < d.length; k += 400) sat = Math.max(sat, Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2])); return [i.width, i.height, sat] }, 'data:image/jpeg;base64,' + fs.readFileSync(fp).toString('base64'));
    const toast = await p.textContent('.toast').catch(() => '');
    ok(/^SeeColor-lupa-\d{8}-\d{6}\.jpg$/.test(dl.suggestedFilename()) && info[0] > 100 && info[2] < 20 && /Завантаження/.test(toast), 'зберегти: ' + dl.suggestedFilename() + ' ' + info.join('×') + ' «' + toast + '»');
    ok(e7.length === 0, 'нет ошибок JS (зберегти кадр): ' + e7.join('; ')); await b.close(); }
  // «Про застосунок»: інші застосунки автора — заголовок і 4 посилання на їхні сайти (мова меню)
  { b = await chromium.launch(); p = await b.newPage({ viewport: { width: 390, height: 800 } });
    await p.goto(URL0); await p.evaluate(quiet, 'ru'); await p.goto(URL0); await p.waitForTimeout(400); await p.evaluate(() => { settOpen(); SETT.show('about') }); await p.waitForTimeout(300);
    ok(await p.evaluate(() => { const x = $('#sett').textContent; return $('#abAll').href === 'https://bispalov.github.io/ru/' && /Мой день/.test(x) && new RegExp('Версия ' + APP_VERSION).test(x) && /не ставит диагноз/.test(x) && !$('#sett [data-p=upd]') }), 'О приложении: версия, предупреждение, другие приложения; на сайте «Обновления» нет');
    // 💾 копия данных: сохранить → изменить → загрузить; чужой файл не портит данные
    await p.evaluate(() => { LS.set('hist', [{ hex: '#FF0000', i: 0, ts: 1 }]); settings.spot = 2; saveSettings(); SETT.show('copy') });
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#bkSave')]), bf = path.join(OUT, 'bk.json'); await dl.saveAs(bf); const bj = JSON.parse(fs.readFileSync(bf, 'utf8'));
    ok(/^seecolor-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()) && bj.app === 'seecolor' && !('sc.ocr' in bj.data) && /FF0000/.test(bj.data['sc.hist']), 'копия данных: ' + dl.suggestedFilename());
    await p.evaluate(() => { LS.set('hist', []); settings.spot = 0; saveSettings() });
    fs.writeFileSync(path.join(OUT, 'bad.json'), '{"app":"seesay","data":{}}'); await p.click('#bkLoad'); await p.setInputFiles('#bkFile', path.join(OUT, 'bad.json')); await p.waitForTimeout(200); ok(/не копия данных/.test(await p.textContent('.toast')) && !await p.$('#stAsk'), 'чужой файл отклонён');
    await p.click('#bkLoad'); await p.setInputFiles('#bkFile', bf); await p.click('#stNo'); ok(await p.evaluate(() => LS.get('hist').length === 0), '«Оставить как есть» ничего не меняет');
    await p.click('#bkLoad'); await p.setInputFiles('#bkFile', bf); await p.click('#stYes'); await p.waitForTimeout(700); ok(await p.evaluate(() => LS.get('hist').length === 1 && settings.spot === 2 && scr === 'home') && /загружена/.test(await p.textContent('.toast')), 'копия данных загружена');
    // 🔒 вход удержанием: короткое касание — подсказка, 3 секунды — открывается
    await p.evaluate(() => { localStorage.setItem('sc.lock', '1') }); await p.click('#setBtn'); ok(!await p.$('#sett') && /3 секунды/.test(await p.textContent('.toast')), 'удержание: короткое касание ⚙️ не открывает');
    const gb = await (await p.$('#setBtn')).boundingBox(); await p.mouse.move(gb.x + 10, gb.y + 10); await p.mouse.down(); await p.waitForTimeout(3200); await p.mouse.up(); ok(await p.isVisible('#sett'), 'удержание: 3 секунды — настройки открыты');
    // вопрос: «Назад» = «Оставить как есть», окно настроек остаётся
    await p.evaluate(() => SETT.show('hist')); await p.click('#histClear'); await p.goBack(); await p.waitForTimeout(200); ok(!await p.$('#stAsk') && await p.isVisible('#histClear') && await p.evaluate(() => LS.get('hist').length === 1), 'вопрос: «Назад» ничего не удаляет');
    await p.click('#histClear'); await p.click('#stYes'); await p.waitForTimeout(100); ok(await p.evaluate(() => LS.get('hist').length === 0), 'вопрос: «Да» удаляет');
    await b.close(); }
  // 8е. 🖼 Відкрити знімок із галереї → стоп-кадр (поворот за EXIF ігнорується, бо PNG), видно весь, читається текст
  { b = await chromium.launch({ args: ARGS }); p = await b.newPage({ viewport: { width: 360, height: 760 } }); const e9 = []; p.on('pageerror', e => e9.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sc.set')); Object.assign(s, { magZ: 3, ocrSel: false }); localStorage.setItem('sc.set', JSON.stringify(s)); localStorage.setItem('sc.ocr', JSON.stringify({ core: true, l: ['uk', 'ru', 'en'] })) });
    await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(1200);
    const row = await p.evaluate(() => { const z = $('.magz'), r = z.getBoundingClientRect(); return [r.right <= innerWidth + 1, [...z.children].map(c => Math.round(c.getBoundingClientRect().width))] });
    ok(row[0] && row[1].every(x => x >= 30) && row[1].filter(x => x >= 40).length >= 6, 'кнопка 🖼 поміщається в рядок (360 px): ' + JSON.stringify(row));
    for (const W of [320, 280]) { await p.setViewportSize({ width: W, height: 640 }); await p.waitForTimeout(200);
      const rw = await p.evaluate(() => { const z = $('.magz'); return [Math.round(z.lastElementChild.getBoundingClientRect().right), innerWidth, $('.mgzt').getBoundingClientRect().width] });
      ok(rw[0] <= rw[1] && rw[2] >= 20, 'ряд кнопок Лупи не виходить за край (' + W + ' px): ' + JSON.stringify(rw)) }
    await p.setViewportSize({ width: 360, height: 760 }); await p.waitForTimeout(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#magOpen')]); await fc.setFiles(path.join(__dirname, 'img/real-label-frame.png')); await p.waitForTimeout(800);
    const st = await p.evaluate(() => [MAG.fr, MAG.snap && MAG.snap.width, Math.round(ocrVis().w) === MAG.snap.width && Math.round(ocrVis().h) === MAG.snap.height, getComputedStyle($('#magV')).objectFit, !document.querySelector('video')]);
    ok(st[0] && st[1] > 100 && st[2] && st[3] === 'contain' && st[4], 'відкрито знімок як стоп-кадр, видно весь: ' + JSON.stringify(st));
    await p.screenshot({ path: OUT + '/mag-open.png' });
    await p.evaluate(() => { settings.ocrAuto = false; saveSettings(); OCR.speaking = false });
    await p.click('#magOcr'); await p.waitForSelector('#ocrTx, .ocrnone', { timeout: 90000 }); const tx = await p.evaluate(() => OCR.text);
    const sp = await p.evaluate(() => [!!OCR.speaking, $('#ocrSay').textContent]); ok(!sp[0] && /Прочитати/.test(sp[1]), 'без автоозвучування: текст не читається сам ' + JSON.stringify(sp));
    ok(/порожнини/i.test(tx), 'текст зі знімка з галереї: ' + JSON.stringify(tx)); await p.goBack(); await p.waitForTimeout(300);
    // рамка на «вписаному» снимку (є поля): частина за краями обрізається — вирізаємо саме верхні 45 % снимка
    const cr = await p.evaluate(() => { const V = ocrVis(), B = V.win, W = MAG.snap.width, H = MAG.snap.height; OCR.vis = V;
      OCR.rect = { x: (0 - B.x) / B.w - .05, y: (0 - B.y) / B.h - .02, w: W / B.w + .1, h: .45 * H / B.h + .02 }; const c = ocrCrop(); OCR.rect = null; OCR.vis = null; return [c.width / c.height, W / (.45 * H), B.w > W || B.h > H] });
    ok(cr[2] && Math.abs(cr[0] / cr[1] - 1) < .35, 'рамка на знімку з полями: вирізано по знімку ' + JSON.stringify(cr));
    // збільшення + зсув у межах знімка
    await p.evaluate(() => { settings.magZ = MAG.zf + 2; magZoom(); MAG.px = 99999; magZoom() }); const pz = await p.evaluate(() => { const V = ocrVis(); return [MAG.px > 0, Math.round(V.x), Math.round(V.w), MAG.snap.width] });
    ok(pz[0] && pz[1] === 0 && pz[2] < pz[3], 'збільшений знімок зсувається до краю: ' + JSON.stringify(pz));
    ok(e9.length === 0, 'нет ошибок JS (знімок з галереї): ' + e9.join('; ')); await b.close(); }
  // 8ж. Фокус у Лупі: безперервний автофокус; дотик — фокус у точці (кільце); ручний повзунок; вибір задньої камери
  { b = await chromium.launch({ args: ARGS }); p = await b.newPage({ viewport: { width: 390, height: 800 } }); const e10 = []; p.on('pageerror', e => e10.push(e.message));
    await p.addInitScript(() => { window.__ac = []; const P = MediaStreamTrack.prototype;
      P.getCapabilities = function () { return { focusMode: ['continuous', 'single-shot', 'manual'], focusDistance: { min: 0.05, max: 2, step: 0.01 }, width: { max: 1920 } } };
      const ap = P.applyConstraints; P.applyConstraints = function (c) { window.__ac.push(JSON.stringify(c)); return ap.call(this, {}).catch(() => {}) };
      const en = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
      navigator.mediaDevices.enumerateDevices = async () => (await en()).concat([{ kind: 'videoinput', deviceId: 'macro-cam', label: 'camera2 3, facing back' }]) });
    await p.goto(URL0); await p.evaluate(() => { localStorage.setItem('sc.setup', '1'); localStorage.setItem('sc.set', JSON.stringify({ lang: 'uk', tourOffer: false, magTapFr: false })) }); await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(1800);
    const af = await p.evaluate(() => [window.__ac.some(x => /continuous/.test(x)), camTrack() && camTrack().getSettings().width]);
    ok(af[0], 'автофокус увімкнено: ' + JSON.stringify(af));
    const box = await p.evaluate(() => { const r = $('#magV').parentNode.getBoundingClientRect(); return [r.left, r.top, r.width, r.height] });
    await p.evaluate(() => { window.__ac = [] }); await p.mouse.click(box[0] + box[2] * .3, box[1] + box[3] * .7); await p.waitForTimeout(150);
    const tf = await p.evaluate(() => [window.__ac.join(' '), !!document.querySelector('.fring')]);
    ok(/single-shot/.test(tf[0]) && tf[1], 'дотик — фокус у точці, кільце: ' + tf[0]);
    // ручний фокус
    await p.evaluate(() => { settings.magMF = true; saveSettings(); render() }); await p.waitForTimeout(500);
    const has = await p.$('#magFocus input[type=range]'); ok(!!has, 'ручний фокус: повзунок під зображенням');
    await p.evaluate(() => { window.__ac = []; const r = $('#magFocus input'); r.value = 0.1; r.dispatchEvent(new Event('input')) });
    const mf = await p.evaluate(() => window.__ac.join(' ')); ok(/manual/.test(mf) && /0\.1/.test(mf), 'повзунок задає ручний фокус: ' + mf);
    await p.evaluate(() => { window.__ac = []; $('#magFocus button').click() }); ok(/continuous/.test(await p.evaluate(() => window.__ac.join(' '))), '«Авто» повертає автофокус');
    await p.screenshot({ path: OUT + '/mag-focus.png' });
    // вибір камери: у списку задні камери; недоступна камера → запасна основна, без помилки
    await p.evaluate(() => { settOpen(); SETT.show('mag') }); await p.waitForTimeout(400);
    const opts = await p.evaluate(() => [...$('#setMagCam').options].map(o => o.value)); ok(opts.length >= 3 && opts.includes('macro-cam'), 'вибір камери Лупи: ' + JSON.stringify(opts));
    await p.click('#setMagCam + .st-pick button'); await p.click('#stAsk [data-v=macro-cam]'); await p.goBack(); await p.waitForTimeout(200); await p.goBack(); await p.waitForTimeout(1800);
    const cs = await p.evaluate(() => [!!CAM.st, CAM.dev, !!$('video#magV'), CAM.err]); ok(cs[0] && cs[1] === 'macro-cam' && cs[2] && !cs[3], 'вибрана камера недоступна — працює основна: ' + JSON.stringify(cs));
    // дотик → фокус → серія кадрів → найчіткіший стає стоп-кадром
    await p.evaluate(() => { settings.magTapFr = true; settings.magMF = false; saveSettings(); render() }); await p.waitForTimeout(800);
    await p.mouse.click(box[0] + box[2] * .5, box[1] + box[3] * .5); await p.waitForTimeout(300); const mid = await p.evaluate(() => [MAG.burst, !!document.querySelector('.fring.hold'), MAG.fr]);
    await p.waitForTimeout(1800); const fz = await p.evaluate(() => [MAG.fr, !!MAG.snap && MAG.snap.width, MAG.bn, $('#magV').tagName]);
    ok(mid[0] && mid[1] && !mid[2] && fz[0] && fz[1] > 100 && fz[2] >= 5 && fz[3] === 'CANVAS', 'дотик → фокус і стоп-кадр із серії: ' + JSON.stringify([mid, fz]));
    const sh = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 400); g.fillStyle = '#000'; g.font = 'bold 40px sans-serif'; g.fillText('Text 123', 60, 210);
      const bl = document.createElement('canvas'); bl.width = bl.height = 400; const q = bl.getContext('2d'); q.filter = 'blur(3px)'; q.drawImage(c, 0, 0); return [magSharp(c, .5, .5), magSharp(bl, .5, .5)] });
    ok(sh[0] > sh[1] * 3, 'оцінка чіткості: чіткий > розмитий ' + JSON.stringify(sh.map(Math.round)));
    ok(e10.length === 0, 'нет ошибок JS (фокус): ' + e10.join('; ')); await b.close(); }
  // 8д. Стоп-кадр збільшено — тягнемо одним пальцем: кадр їде за пальцем, не далі країв; два пальці не масштабують сторінку;
  //     читання тексту, збереження і «Який тут колір?» беруть зсунуту частину
  { const f = path.join(OUT, 'cam-portrait.y4m');
    b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + f] }); const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, acceptDownloads: true });
    p = await ctx.newPage(); const e8 = []; p.on('pageerror', e => e8.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sc.set')); Object.assign(s, { magZ: 3, auto: false, ocrSel: false }); localStorage.setItem('sc.set', JSON.stringify(s)); localStorage.setItem('sc.ocr', JSON.stringify({ core: true, l: ['uk', 'ru', 'en'] })) });
    await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(2000); await p.evaluate(() => { magFreeze(); render() }); await p.waitForTimeout(300);
    const box = await p.evaluate(() => { const r = $('#magV').parentNode.getBoundingClientRect(); return [r.left, r.top, r.width, r.height] });
    const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;
    const drag = async (dx, dy) => { await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + dx, cy + dy, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(100) };
    await drag(0, -120); const t1 = await p.evaluate(() => [MAG.px, MAG.py, $('#magV').style.transform]);
    ok(t1[0] === 0 && Math.abs(t1[1] + 120) < 2 && /translate\(0px, -12\d/.test(t1[2]), 'зсув пальцем: кадр поїхав за пальцем ' + JSON.stringify(t1));
    await drag(0, -2000); const t2 = await p.evaluate(() => [MAG.py, $('#magV').parentNode.clientHeight]);
    ok(Math.abs(t2[0] + t2[1]) < 2, 'зсув: не далі краю (макс. ' + -t2[1] + '): ' + t2[0]);
    // дві точки дотику через CDP: масштаб сторінки не змінюється, кадр не стрибає
    const cdp = await ctx.newCDPSession(p); const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
    const py0 = await p.evaluate(() => MAG.py);
    await tp('touchStart', [[cx - 30, cy], [cx + 30, cy]]); for (let i = 1; i <= 6; i++) await tp('touchMove', [[cx - 30 - i * 20, cy], [cx + 30 + i * 20, cy]]); await tp('touchEnd', []); await p.waitForTimeout(200);
    const pz = await p.evaluate(() => [visualViewport.scale, MAG.py, settings.magZ]);
    ok(pz[0] === 1 && pz[2] === 3 && Math.abs(pz[1] - py0) < 2, 'два пальці: сторінка не масштабується, кадр на місці ' + JSON.stringify(pz));
    // зсуваємо так, щоб у центрі вікна був нижній рядок «Milk 2.5%» (на 120 px кадру нижче центру) → читається він, а не «МОЛОКО»
    await p.evaluate(() => { const c = $('#magV').parentNode.getBoundingClientRect(), s0 = Math.max(c.width / MAG.snap.width, c.height / MAG.snap.height); MAG.py = -120 * 3 * s0; magZoom() });
    await p.click('#magOcr'); await p.waitForSelector('#ocrTx, .ocrnone', { timeout: 60000 }); const tx = await p.evaluate(() => OCR.text); await p.goBack(); await p.waitForTimeout(300);
    ok(/2\./.test(tx) && !/МОЛОКО/.test(tx), 'читання бере зсунуту частину: ' + JSON.stringify(tx));
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#magSave')]); const fp = path.join(OUT, 'saved-pan.jpg'); await dl.saveAs(fp); ok(fs.statSync(fp).size > 1000, 'збереження після зсуву');
    await p.click('#magCol'); await p.waitForTimeout(600); const cp = await p.evaluate(() => [scr, COL.pt[1], COL.z]);
    ok(cp[0] === 'color' && cp[1] > .55 && cp[2] > 2.5, '«Який тут колір?» — та сама зсунута точка ' + JSON.stringify(cp));
    await p.screenshot({ path: OUT + '/pan-color.png' }); await p.goBack(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => scr === 'mag' && MAG.fr && MAG.py < -100), 'назад у Лупу — кадр зсунутий як був');
    ok(e8.length === 0, 'нет ошибок JS (зсув): ' + e8.join('; ')); await b.close(); }
  // 9. Текст на кольоровому фоні (жовте на помаранчевому, нерівне світло): з підсиленням контрасту читається; без нього — для порівняння
  { const f = path.join(OUT, 'cam-text2.y4m'); execFileSync('python3', [path.join(__dirname, 'make_y4m.py'), f, 'text', 'АКЦІЯ|Знижка 30%|до 31 грудня', '#FFE040', '#E07010']);
    b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + f] });
    p = await b.newPage({ viewport: { width: 400, height: 850 } }); const e4 = []; p.on('pageerror', e => e4.push(e.message));
    await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sc.set')); Object.assign(s, { magZ: 1, auto: false, ocrSel: false }); localStorage.setItem('sc.set', JSON.stringify(s)); localStorage.setItem('sc.ocr', JSON.stringify({ core: true, l: ['uk', 'ru', 'en'] })) });
    await p.goto(URL0 + '?open=mag'); await p.waitForTimeout(2000); await p.screenshot({ path: OUT + '/ocr-color-cam.png' });
    const read = async () => { await p.click('#magOcr'); await p.waitForSelector('#ocrTx, .ocrnone, #ocrM .warn', { timeout: 90000 }); const x = await p.evaluate(() => OCR.text); await p.goBack(); await p.waitForTimeout(300); return x };
    const withPrep = await read(); await p.evaluate(() => { settings.ocrPrep = false; saveSettings() }); const noPrep = await read();
    ok(/АКЦ/.test(withPrep) && /30%/.test(withPrep) && /грудня/.test(withPrep), 'кольоровий фон: з підсиленням ' + JSON.stringify(withPrep) + '; без нього ' + JSON.stringify(noPrep));
    ok(e4.length === 0, 'нет ошибок JS (кольоровий фон): ' + e4.join('; ')); await b.close(); }
  // 7. Сигналы: красный и зелёный свет на тёмном фоне (y4m однотонный — яркий цвет на весь кадр)
  for (const [hx, exp] of [['#FF2A1A', 'red'], ['#20E8A0', 'green'], ['#FFC020', 'yellow'], ['#202020', '']]) {
    b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + y4m(hx)] });
    p = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 2 });
    await p.goto(URL0); await p.evaluate(quiet, 'ru'); await p.goto(URL0 + '?open=sig'); await p.waitForTimeout(2200);
    const got = await p.evaluate(() => SIG.shown); ok(got === exp, 'сигнал ' + hx + ' → «' + (await p.textContent('#sgBig')) + '» ' + (await p.textContent('#sgMean')));
    if (exp === 'red') await p.screenshot({ path: OUT + '/sig-red.png' }); await b.close();
  }
  // v36: три размера круга; вибрация — ритм цвета и отклик при включении
  { b = await chromium.launch({ args: [...ARGS, '--use-file-for-fake-video-capture=' + y4m('#FF2A1A')] }); const eV = [];
    for (const [w, hh, txt, lang] of [[240, 640, 'xl', 'uk'], [240, 640, 'xl', 'ru'], [240, 640, 'xl', 'en'], [360, 640, 'm', 'uk'], [360, 740, 'm', 'ru']]) {
      const c = await b.newContext({ viewport: { width: w, height: hh }, deviceScaleFactor: 2 }); p = await c.newPage(); p.on('pageerror', e => eV.push(e.message));
      await p.addInitScript(() => { window.__v = []; navigator.vibrate = x => { __v.push(x); return true } });
      await p.goto(URL0); await p.evaluate(([l, t]) => { localStorage.setItem('sc.setup', '1'); localStorage.setItem('sc.set', JSON.stringify({ lang: l, tourOffer: false, txt: t, sgSpeak: false })) }, [lang, txt]);
      await p.goto(URL0 + '?open=sig'); await p.waitForTimeout(1800);
      ok(await p.evaluate(() => settings.sgSpot === 2 && JSON.stringify(__v) === '[[700]]'), `сигналы ${w} ${lang}: по умолчанию большой круг, красный — одна длинная вибрация`);
      const d = []; for (const i of [2, 1, 0]) { await p.click(`#sgR button:nth-child(${i + 1})`); await p.waitForTimeout(700); d.push(await p.$eval('#sR', r => parseFloat(r.style.width))); ok(await p.evaluate(() => SIG.shown === 'red'), 'круг ' + i + ': цвет определяется') }
      ok(Math.abs(d[1] / d[0] - 2 / 3) < .01 && Math.abs(d[2] / d[0] - 1 / 3) < .01, 'круг меньше на треть и на две трети: ' + d.map(Math.round));
      ok(await p.evaluate(() => { const o = [...document.querySelectorAll('#sgR button,#sgM button')].filter(x => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1); const one = [...document.querySelectorAll('#sgR button>span:last-child')].every(x => x.getClientRects().length && x.offsetHeight < 1.7 * parseFloat(getComputedStyle(x).fontSize)), sb = document.querySelector('#sgBig'); return !o.length && one && sb.scrollWidth <= sb.clientWidth && document.documentElement.scrollWidth <= innerWidth && document.querySelector('.cw').clientHeight >= 110 }), `сигналы ${w} ${lang} ${txt}: подписи целы, вбок не прокручивается`);
      await p.screenshot({ path: OUT + `/sig-size-${w}-${lang}.png` });
      await p.goto(URL0 + '?open=sig'); await p.waitForTimeout(800); ok(await p.evaluate(() => settings.sgSpot === 0), 'размер круга сохраняется');
      const vb = p.locator('.bg button').nth(1); await vb.click(); await p.waitForTimeout(100); await p.evaluate(() => __v.length = 0); await p.waitForTimeout(700); ok(await p.evaluate(() => !__v.length), 'вибрация выключена — молчит');
      await vb.click(); ok(await p.evaluate(() => JSON.stringify(__v[0]) === '[250]'), 'включили вибрацию — сразу отклик'); await c.close() }
    ok(eV.length === 0, 'нет ошибок JS (сигналы): ' + eV.join('; ')); await b.close(); }
  // Отказ в камере: сообщение на каждом экране, один запрос на вход; разрешили и вернулись в приложение — камера включается
  { b = await chromium.launch({ args: ARGS }); p = await b.newPage({ viewport: { width: 390, height: 800 } }); const eD = []; p.on('pageerror', e => eD.push(e.message));
    await p.addInitScript(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__n = 0; window.__deny = true;
      navigator.mediaDevices.getUserMedia = async c => { window.__n++; await new Promise(r => setTimeout(r, 20)); if (window.__deny) throw new DOMException('x', 'NotAllowedError'); return g(c) } });
    await p.goto(URL0); await p.evaluate(quiet, 'ru'); await p.goto(URL0); await p.waitForTimeout(300);
    for (const s of ['color', 'find', 'dalt', 'sig', 'mag']) { await p.evaluate(s => { window.__n = 0; go(s) }, s); await p.waitForTimeout(500);
      const r = await p.evaluate(() => [window.__n, (document.querySelector('.cwerr') || {}).textContent || '']); ok(r[0] === 1 && /Нет разрешения на камеру/.test(r[1]), 'отказ в камере (' + s + '): сообщение, один запрос ' + JSON.stringify(r)) }
    await p.screenshot({ path: OUT + '/cam-deny.png' });
    await p.evaluate(() => { window.__deny = false; document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(900);
    ok(await p.evaluate(() => !!CAM.st && !CAM.err && !document.querySelector('.cwerr')), 'разрешили и вернулись — камера включилась');
    ok(eD.length === 0, 'нет ошибок JS (отказ в камере): ' + eD.join('; ')); await b.close(); }
  // v34: тема «Как в системе» следует за телефоном сразу; «Тёмная» и «Светлая» от него не зависят; галочки в тёмной теме заметны
  { b = await chromium.launch({ args: ARGS }); const eT = [], th = () => p.evaluate(() => document.documentElement.dataset.theme);
    const open = async (system, set, lang) => { const c = await b.newContext({ viewport: { width: 240, height: 700 }, colorScheme: system }); p = await c.newPage(); p.on('pageerror', e => eT.push(e.message)); await p.goto(URL0); await p.evaluate(quiet, lang || 'ru'); if (set) await p.evaluate(t => { const s = JSON.parse(localStorage.getItem('sc.set')); s.theme = t; localStorage.setItem('sc.set', JSON.stringify(s)) }, set); await p.goto(URL0); await p.waitForTimeout(300) };
    for (const [set, want] of [['', 'dark'], ['dark', 'dark'], ['light', 'light'], ['auto', '']]) for (const system of ['light', 'dark']) { await open(system, set); const other = system === 'light' ? 'dark' : 'light';
      const a1 = await th(); await p.emulateMedia({ colorScheme: other }); await p.waitForTimeout(100); const a2 = await th(); ok(a1 === (want || system) && a2 === (want || other), `тема «${set || 'не выбрана'}», система ${system} → ${other}: ${a1} → ${a2}`); await p.context().close() }
    for (const [lang, name] of [['uk', 'Як у системі'], ['ru', 'Как в системе'], ['en', 'Same as system']]) { await open('light', 'dark', lang); await p.evaluate(() => { settOpen(); SETT.show('view') }); await p.waitForTimeout(250);
      const o = await p.evaluate(() => [...document.querySelectorAll('#stTheme button')].map(o => o.textContent)); ok(o.length === 3 && o[2] === name, 'темы: ' + o.join(', '));
      await p.click('#stTheme [data-v=auto]'); await p.waitForTimeout(200); ok(await th() === 'light' && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang + ': применяется сразу, 240 точек');
      await p.reload(); await p.waitForTimeout(300); await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(100); ok(await th() === 'dark' && await p.evaluate(() => settings.theme) === 'auto', lang + ': выбор сохранён, телефон стал тёмным'); await p.context().close() }
    ok(eT.length === 0, 'нет ошибок JS (тема): ' + eT.join('; ')); await b.close(); }
  // v35: раскрытый раздел настроек — у верха окна под шапкой; короткий последний виден целиком
  { b = await chromium.launch({ args: ARGS }); const eS = [];
    for (const [w, h, ts, anc] of [[360, 640, 1, 1], [360, 640, 1, 0], [240, 480, 1, 0], [360, 640, 1.4, 1]]) { p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => eS.push(e.message));
      await p.goto(URL0); await p.evaluate(quiet, 'uk'); await p.goto(URL0); if (!anc) await p.addStyleTag({ content: '*{overflow-anchor:none!important}' });
      await p.evaluate(ts => { document.documentElement.style.setProperty('--ts', ts); settOpen() }, ts); await p.waitForTimeout(250);
      const gs = await p.evaluate(() => [...document.querySelectorAll('#sett .st-gr[aria-expanded]')].map(x => x.dataset.g)), bad = [];
      for (const g of [...gs.slice(1), ...gs.slice(0, -1).reverse()]) { await p.click(`#sett .st-gr[data-g="${g}"]`); await p.waitForTimeout(120);
        const r = await p.evaluate(g => { const s = document.querySelector('#sett'), r = s.querySelector(`.st-gr[data-g="${g}"][aria-expanded=true]`).getBoundingClientRect(), t = s.querySelector('.st-h').getBoundingClientRect().bottom; return [Math.round(r.top - t), s.scrollTop + s.clientHeight >= s.scrollHeight - 2 && r.top >= t - 1 && r.top < innerHeight - 60] }, g);
        if (!(r[0] >= 0 && r[0] <= 16) && !r[1]) bad.push(g + ':' + r) }
      ok(gs.length === 4 && !bad.length, `настройки ${w}x${h}, текст ${ts}${anc ? '' : ', без подстройки'}: начало раздела у верха окна ${bad.join(' ')}`); await p.close() }
    ok(eS.length === 0, 'нет ошибок JS (настройки): ' + eS.join('; ')); await b.close(); }
  // v37: светлая тема — нейтральный серый фон (не мешает определять цвет) без белого; контраст цветов и текста (DESIGN.md)
  { b = await chromium.launch({ args: ARGS }); const eL = [], audit = require('fs').readFileSync(require('path').join(__dirname, 'audit_light.js'), 'utf8');
    p = await b.newPage({ viewport: { width: 360, height: 740 } }); p.on('pageerror', e => eL.push(e.message)); await p.goto(URL0); await p.evaluate(() => localStorage.setItem('sc.setup', '1')); await p.evaluate(() => localStorage.setItem('sc.set', JSON.stringify({ lang: 'ru', tourOffer: false, theme: 'light' }))); await p.goto(URL0); await p.waitForTimeout(300);
    const q = await p.evaluate(() => { const c = getComputedStyle(document.documentElement), v = k => c.getPropertyValue('--' + k).trim(), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), L = h => rgb(h).map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0), C = (a, b) => { const x = L(v(a)), y = L(v(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }, T = ['ink', 'mute', 'hit', 'ok', 'no'];
      return { gray: ['bg', 'card', 'card2', 'line'].every(k => new Set(rgb(v(k))).size === 1), card: L(v('card')), txt: Math.min(...T.map(k => C(k, 'card'))), txtBg: Math.min(...T.map(k => C(k, 'bg'))), brd: Math.min(C('line', 'card'), C('hi', 'card')) } });
    ok(q.gray && q.card < .78 && q.txt >= 9 && q.txtBg >= 7 && q.brd >= 3, 'светлая тема: серые тона, контраст ' + JSON.stringify(q));
    for (const s of ['home', 'color', 'find', 'dalt', 'sig', 'test', 'mag']) { await p.evaluate(s => s === 'home' ? home() : go(s), s); await p.waitForTimeout(400); const bad = await p.evaluate(audit); ok(!bad.length, 'светлая тема, контраст текста: ' + s + ' ' + JSON.stringify(bad)) }
    await p.evaluate(() => { home(); settOpen('scr') }); for (const s of ['', 'view', 'mag', 'copy', 'about']) { await p.evaluate(s => s && SETT.show(s), s); await p.waitForTimeout(150); const bad = await p.evaluate(audit); ok(!bad.length, 'светлая тема, контраст настроек: ' + (s || 'список') + ' ' + JSON.stringify(bad)) }
    ok(eL.length === 0, 'нет ошибок JS (светлая тема): ' + eL.join('; ')); await b.close(); }
  }
  srv.close(); console.log(fails ? '\nОШИБОК: ' + fails : '\nВсё в порядке'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
