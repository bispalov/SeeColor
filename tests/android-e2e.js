// Перевірка APK у справжньому Android WebView (емулятор у GitHub Actions) через Chrome DevTools Protocol.
// Результат друкується; workflow перетворює його на анотації запуску.
const { chromium } = require('playwright-core');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
(async () => {
  const br = await chromium.connectOverCDP('http://localhost:9222');
  const ctx = br.contexts()[0]; let p = ctx.pages().find(x => /localhost/.test(x.url())) || ctx.pages()[0];
  log('page', p.url());
  p.on('console', m => log('console.' + m.type(), m.text().slice(0, 300)));
  p.on('pageerror', e => log('PAGEERROR', e.message));
  const env = await p.evaluate(() => ({ ua: navigator.userAgent, wasm: typeof WebAssembly, simd: (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])) } catch (e) { return 'err' } })(), mem: performance.memory && Math.round(performance.memory.jsHeapSizeLimit / 1048576), cores: navigator.hardwareConcurrency, native: !!window.NATIVE, ver: typeof APP_VERSION !== 'undefined' && APP_VERSION }));
  log('env', JSON.stringify(env));
  // тестовий «стоп-кадр» з текстом
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#f5f2e8'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#141414'; g.font = 'bold 80px sans-serif'; g.textAlign = 'center';
    ['МОЛОКО', 'Їжак і ґудзик', 'Milk 2.5%'].forEach((s, i) => g.fillText(s, 450, 180 + i * 130)); window.__pic = c });
  // 1) лише рушій: створення worker і одне розпізнавання без нашої обробки
  const step = async (name, fn, ms) => { const t0 = Date.now(); try { const r = await Promise.race([p.evaluate(fn), new Promise((_, no) => setTimeout(() => no(new Error('TIMEOUT ' + ms / 1000 + ' s')), ms))]); log('OK', name, ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(r).slice(0, 400)) } catch (e) { log('FAIL', name, ((Date.now() - t0) / 1000).toFixed(1) + 's', e.message.slice(0, 400)) } };
  await step('script', async () => { await ocrScript(); return typeof Tesseract }, 60000);
  await step('createWorker', async () => { const B = ocrBase(); window.__st = []; window.__w = await Tesseract.createWorker(['ukr', 'rus', 'eng'], 1, { workerPath: B + 'worker.min.js', corePath: B + 'core', langPath: B + 'lang', workerBlobURL: false, cacheMethod: 'none', logger: m => { __st.push(m.status + ' ' + Math.round(m.progress * 100)) } }); return __st.filter((x, i, a) => a.indexOf(x) === i).slice(-12) }, 240000);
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
  log('DONE'); process.exit(0);
})().catch(e => { log('FATAL', e.message); process.exit(1) });
