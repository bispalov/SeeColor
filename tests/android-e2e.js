// Перевірка APK у справжньому Android WebView (емулятор у GitHub Actions) через Chrome DevTools Protocol (напряму, без Playwright).
// Результат друкується; workflow перетворює його на анотації запуску.
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
async function cdp() {
  const list = await (await fetch('http://localhost:9222/json')).json(); const t = list.find(x => x.type === 'page' && /localhost/.test(x.url)) || list[0];
  log('target', t.url); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no });
  let id = 0; const wait = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id) }
    else if (m.method === 'Runtime.consoleAPICalled') log('console.' + m.params.type, m.params.args.map(a => a.value !== undefined ? a.value : (a.description || a.type)).join(' ').slice(0, 300));
    else if (m.method === 'Runtime.exceptionThrown') log('PAGEERROR', JSON.stringify(m.params.exceptionDetails).slice(0, 400)) };
  const send = (method, params) => new Promise(ok => { const k = ++id; wait.set(k, ok); ws.send(JSON.stringify({ id: k, method, params })) });
  await send('Runtime.enable', {});
  return { evaluate: async (fn, arg) => { const r = await send('Runtime.evaluate', { expression: '(' + fn.toString() + ')(' + JSON.stringify(arg === undefined ? null : arg) + ')', awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text); return r.result && r.result.result && r.result.result.value } };
}
(async () => {
  const p = await cdp();
  const env = await p.evaluate(() => ({ ua: navigator.userAgent, wasm: typeof WebAssembly, simd: (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])) } catch (e) { return 'err' } })(), mem: performance.memory && Math.round(performance.memory.jsHeapSizeLimit / 1048576), cores: navigator.hardwareConcurrency, native: !!window.NATIVE, ver: typeof APP_VERSION !== 'undefined' && APP_VERSION }));
  log('env', JSON.stringify(env));
  // тестовий «стоп-кадр» з текстом
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#f5f2e8'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#141414'; g.font = 'bold 80px sans-serif'; g.textAlign = 'center';
    ['МОЛОКО', 'Їжак і ґудзик', 'Milk 2.5%'].forEach((s, i) => g.fillText(s, 450, 180 + i * 130)); window.__pic = c });
  // 1) лише рушій: створення worker і одне розпізнавання без нашої обробки
  const step = async (name, fn, ms) => { const t0 = Date.now(); try { const r = await Promise.race([p.evaluate(fn), new Promise((_, no) => setTimeout(() => no(new Error('TIMEOUT ' + ms / 1000 + ' s')), ms))]); log('OK', name, ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(r).slice(0, 400)) } catch (e) { log('FAIL', name, ((Date.now() - t0) / 1000).toFixed(1) + 's', e.message.slice(0, 400)) } };
  // тема «Як у системі»: нічний режим телефона вмикається й вимикається на ходу
  await p.evaluate(() => { settings.theme = 'auto'; applyTheme() });
  for (const [m, want] of [['yes', 'dark'], ['no', 'light'], ['yes', 'dark']]) { require('child_process').execSync('adb shell cmd uimode night ' + m); await new Promise(r => setTimeout(r, 3000));
    const v = await p.evaluate(() => [document.documentElement.dataset.theme, matchMedia('(prefers-color-scheme: dark)').matches]); log(v[0] === want ? 'OK' : 'FAIL', 'theme follows system: night ' + m, JSON.stringify(v)) }
  await step('script', async () => { await ocrScript(); return typeof Tesseract }, 60000);
  await step('createWorker', async () => { const B = ocrBase(); window.__st = []; window.__w = await Tesseract.createWorker(['ukr', 'rus', 'eng'], 1, ocrOpts(m => { __st.push(m.status + ' ' + Math.round(m.progress * 100)) })); return __st.filter((x, i, a) => a.indexOf(x) === i).slice(-12) }, 240000);
  await step('status-after-create', async () => (window.__st || []).slice(-6), 5000);
  await step('recognize-canvas', async () => { const r = await __w.recognize(__pic); return [r.data.text, Math.round(r.data.confidence)] }, 240000);
  await step('status-after-recognize', async () => (window.__st || []).slice(-6), 5000);
  await step('recognize-dataURL', async () => { const r = await __w.recognize(__pic.toDataURL('image/png')); return r.data.text }, 240000);
  await step('setParameters', async () => { await __w.setParameters({ tessedit_pageseg_mode: '3' }); return 'ok' }, 60000);
  await step('recognize-blocks', async () => { const r = await __w.recognize(__pic, {}, { text: true, blocks: true }); return [r.data.text, (r.data.blocks || []).length] }, 240000);
  await step('terminate', async () => { await __w.terminate(); return 'ok' }, 30000);
  // 2) повний шлях застосунку: Лупа → стоп-кадр → ocrRun
  await step('app-ocrRun', async () => { MAG.snap = __pic; MAG.fr = true; MAG.zf = 1; settings.magZ = 1; settings.ocrSel = false; OCR.w = null; OCR.key = ''; OCR.vis = { x: 0, y: 0, w: 900, h: 600 }; OCR.rect = null;
    const t = setInterval(() => console.log('progress', Math.round((OCR.pmax || 0) * 100), 'pi', OCR.pi, '/', OCR.pt), 5000);
    await ocrRun(); clearInterval(t); return [OCR.text, OCR.busy] }, 400000);
  // 3) весь кадр розміром як із камери телефона (1080×1590), текст серед «візерунка» — скільки часу
  await step('app-wholeFrame', async () => { const c = document.createElement('canvas'); c.width = 1080; c.height = 1590; const g = c.getContext('2d'); g.fillStyle = '#4a3a9a'; g.fillRect(0, 0, 1080, 1590);
    for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(255,255,255,' + (Math.random() * .3) + ')'; g.beginPath(); g.arc(Math.random() * 1080, Math.random() * 1590, Math.random() * 6, 0, 7); g.fill() }
    g.strokeStyle = '#ddd'; g.lineWidth = 6; g.beginPath(); g.arc(300, 1200, 250, 0, 5); g.stroke(); g.font = 'bold 110px sans-serif'; g.textAlign = 'center';
    g.fillStyle = '#fff'; g.fillText('Розчин', 540, 600); g.fillStyle = '#7fe0e0'; g.fillText('для ротової', 540, 740); g.fillText('порожнини', 540, 880);
    MAG.snap = c; OCR.vis = { x: 0, y: 0, w: 1080, h: 1590 }; OCR.rect = null; const t0 = performance.now(); await ocrRun(); const t = OCR.text; modalBack(); return [t, ((performance.now() - t0) / 1000).toFixed(1) + ' s', OCR.pt] }, 400000);
  // 4) кнопка «Назад» Android: закриває вікно, а не згортає застосунок
  const adb = k => require('child_process').execSync('adb shell input keyevent ' + k);
  await step('back-closes-modal', async () => { settOpen('main'); await new Promise(r => setTimeout(r, 500)); return [!!document.querySelector('.modal'), history.length, JSON.stringify(history.state)] }, 10000);
  adb(4); await new Promise(r => setTimeout(r, 1500));
  await step('back-result', async () => [!!document.querySelector('.modal'), document.visibilityState, scr], 10000);
  await step('back-during-ocr', async () => { MAG.snap = __pic; OCR.vis = { x: 0, y: 0, w: 900, h: 600 }; OCR.rect = null; OCR.w = { recognize: () => new Promise(() => {}), setParameters: async () => {}, terminate: async () => {} }; OCR.key = ocrLangs().join('+'); ocrRun(); await new Promise(r => setTimeout(r, 500)); return OCR.busy }, 10000);
  adb(4); await new Promise(r => setTimeout(r, 1500));
  await step('back-during-ocr-result', async () => [OCR.busy, !!document.getElementById('ocrM'), document.visibilityState], 10000);
  adb(4); await new Promise(r => setTimeout(r, 1500)); adb(4); await new Promise(r => setTimeout(r, 1500));
  await step('state-before-screen', async () => [scr, !!document.querySelector('.modal'), document.visibilityState], 10000);
  await step('go-color', async () => { go('find'); await new Promise(r => setTimeout(r, 800)); return scr }, 10000);
  adb(4); await new Promise(r => setTimeout(r, 1500));
  await step('back-from-screen', async () => [scr, document.visibilityState], 10000);
  adb(4); await new Promise(r => setTimeout(r, 2000));
  await step('back-at-home', async () => [scr, document.visibilityState], 10000);
  await step('video-poster', async () => { go('mag'); await new Promise(r => setTimeout(r, 1500)); const v = document.querySelector('video'); return v ? [v.poster.slice(0, 22), v.videoWidth] : 'no video' }, 15000);
  // тему телефона змінено, поки застосунок згорнутий: відкрили — тема вже нова
  { const sh = c => require('child_process').execSync('adb shell ' + c), th = () => p.evaluate(() => [document.documentElement.dataset.theme, document.visibilityState]);
    for (const [m, want] of [['no', 'light'], ['yes', 'dark']]) { sh('input keyevent 3'); await new Promise(r => setTimeout(r, 2000)); sh('cmd uimode night ' + m); await new Promise(r => setTimeout(r, 1500));
      sh('am start -n io.github.bispalov.seecolor/.MainActivity'); await new Promise(r => setTimeout(r, 3000)); const v = await th(); log(v[0] === want && v[1] === 'visible' ? 'OK' : 'FAIL', 'theme after return: night ' + m, JSON.stringify(v)) } }
  log('DONE'); process.exit(0);
})().catch(e => { log('FATAL', e.message); process.exit(1) });
