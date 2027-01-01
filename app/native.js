/* Мост «Бачу колір» → Android (лише в APK; на сайті цей файл не підключається).
   1) Голос: у WebView Android немає speechSynthesis — підміняємо його системним синтезатором (плагін TextToSpeech),
      тому код застосунку говорить так само, як у Chrome.
   2) Збереження файлів (<a download>): у WebView «завантаження» не працює — кадри йдуть у «Галерею» (альбом SeeColor).
   3) Дані для читання тексту вже всередині APK — нічого не завантажується.
   4) Вібрація — своїм модулем: WebView не вібрує, доки людина не торкнулася екрана, а застосунок може відкритися одразу в «Сигналах».
   5) NATIVE.upd — перевірка й встановлення оновлень (сторінка «Застосунок → Оновлення» у sett.js). */
(function () {
  const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const reg = n => (C.registerPlugin ? C.registerPlugin(n) : C.Plugins[n]);
  const TTS = reg('TextToSpeech'), SC = reg('SeeColorNative');
  window.NATIVE = { plugin: SC, tts: TTS };

  // ---- голос ----
  let queue = [], busy = false, gen = 0;
  const run = async () => {
    if (busy) return; const g = gen; busy = true;
    while (queue.length && g === gen) {
      const u = queue.shift(); try { u.onstart && u.onstart() } catch (_) {}
      try { await TTS.speak({ text: u.text, lang: u.lang || 'uk-UA', rate: u.rate || 1, pitch: u.pitch || 1, volume: 1, category: 'playback' }) } catch (_) {}
      if (g !== gen) break; try { u.onend && u.onend({}) } catch (_) {}
    }
    busy = false; if (g !== gen && queue.length) run();
  };
  class Utt { constructor(t) { this.text = String(t || ''); this.lang = ''; this.rate = 1; this.pitch = 1; this.voice = null; this.onend = null; this.onstart = null; this.onerror = null } }
  let voices = [];
  TTS.getSupportedLanguages().then(r => { voices = (r.languages || []).map(l => ({ lang: l.replace('_', '-'), name: l, localService: true, default: false })) }).catch(() => {});
  const synth = {
    speak(u) { queue.push(u); run() },
    cancel() { gen++; queue = []; busy = false; TTS.stop().catch(() => {}) },
    getVoices() { return voices }, pause() {}, resume() {},
    get speaking() { return busy || queue.length > 0 }, get pending() { return queue.length > 0 }, onvoiceschanged: null,
    addEventListener() {}, removeEventListener() {}
  };
  try { Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true }) } catch (_) { window.speechSynthesis = synth }
  window.SpeechSynthesisUtterance = Utt;

  // ---- вібрація: [вібрує, пауза, вібрує…] у мс, як navigator.vibrate; 0 — зупинити ----
  NATIVE.vibrate = p => { SC.vibrate({ pattern: [].concat(p || []) }).catch(() => {}) };

  // ---- збереження файлів ----
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || !/^blob:|^data:/.test(this.href)) return click.call(this);
    const name = this.download;
    fetch(this.href).then(r => r.blob()).then(b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok({ data: String(f.result).split(',')[1], mime: b.type || 'application/octet-stream' }); f.onerror = no; f.readAsDataURL(b) }))
      .then(x => SC.saveFile({ name, mime: x.mime, data: x.data })).catch(e => { try { toast(String(e && e.message || e)) } catch (_) {} });
  };

  // ---- дані для читання тексту — уже в APK ----
  try { localStorage.setItem('sc.ocr', JSON.stringify({ core: true, l: ['uk', 'ru', 'en'] })) } catch (_) {}

  /* ==== 🔄 Оновлення: цей блок однаковий у SeeColor, SeeSay, Govorim, MyVoice і SpeechRehab ====
     Нова версія = новий реліз vN на GitHub з файлом <Назва>-vN.apk. Сам застосунок нічого не відкриває: значок 🔄 на ⚙️ і рядок у
     «Застосунок → Оновлення» (sett.js). Android мовчки встановлювати не дозволяє; дозвіл «з цього джерела» питає один раз. */
  function updInit(P, repo, lang, auto0) {
    const X = {
      uk: { nw: 'Нова версія {n}', you: 'У вас версія {me}. Розмір ≈{mb} МБ.', news: 'Що нового', keep: 'Ваші налаштування й дані збережуться.', go: '⬇️ Оновити', later: 'Пізніше', skip: 'Пропустити цю версію', skipped: 'Версію {n} пропущено', chk: 'Перевірка', auto: 'Перевіряти під час запуску', autoN: 'Не частіше ніж раз на 12 годин', now: '🔄 Перевірити зараз', checking: 'Перевіряю…', me: 'У вас версія {me}', none: 'У вас найновіша версія ({me}).', building: 'Версія {n} ще збирається. Спробуйте за кілька хвилин.', err: 'Не вдалося перевірити чи завантажити оновлення. Перевірте інтернет.', perm: 'Android просить один раз дозволити встановлення оновлень із цього застосунку. Натисніть кнопку, увімкніть «Дозволити з цього джерела» й поверніться назад.', permGo: '⚙️ Дозволити', dl: 'Завантаження', ready: 'Завантажено. Натисніть «Встановити» у вікні Android.', again: '📦 Встановити' },
      ru: { nw: 'Новая версия {n}', you: 'У вас версия {me}. Размер ≈{mb} МБ.', news: 'Что нового', keep: 'Ваши настройки и данные сохранятся.', go: '⬇️ Обновить', later: 'Позже', skip: 'Пропустить эту версию', skipped: 'Версия {n} пропущена', chk: 'Проверка', auto: 'Проверять при запуске', autoN: 'Не чаще раза в 12 часов', now: '🔄 Проверить сейчас', checking: 'Проверяю…', me: 'У вас версия {me}', none: 'У вас самая новая версия ({me}).', building: 'Версия {n} ещё собирается. Попробуйте через несколько минут.', err: 'Не удалось проверить или загрузить обновление. Проверьте интернет.', perm: 'Android просит один раз разрешить установку обновлений из этого приложения. Нажмите кнопку, включите «Разрешить из этого источника» и вернитесь назад.', permGo: '⚙️ Разрешить', dl: 'Загрузка', ready: 'Загружено. Нажмите «Установить» в окне Android.', again: '📦 Установить' },
      en: { nw: 'New version {n}', you: 'You have version {me}. Size ≈{mb} MB.', news: 'What is new', keep: 'Your settings and data are kept.', go: '⬇️ Update', later: 'Later', skip: 'Skip this version', skipped: 'Version {n} skipped', chk: 'Checking', auto: 'Check at start', autoN: 'At most once in 12 hours', now: '🔄 Check now', checking: 'Checking…', me: 'You have version {me}', none: 'You have the latest version ({me}).', building: 'Version {n} is still being built. Try again in a few minutes.', err: 'Could not check or download the update. Check the internet.', perm: 'Android asks once to allow installing updates from this app. Tap the button, turn on “Allow from this source” and come back.', permGo: '⚙️ Allow', dl: 'Downloading', ready: 'Downloaded. Tap “Install” in the Android window.', again: '📦 Install' }
    };
    const T = (k, o) => { let s = (X[lang()] || X.uk)[k]; for (const q in o || {}) s = s.replace('{' + q + '}', o[q]); return s };
    const ls = { get(k, d) { try { const v = localStorage.getItem('apk.' + k); return v === null ? d : JSON.parse(v) } catch (_) { return d } }, set(k, v) { try { localStorage.setItem('apk.' + k, JSON.stringify(v)) } catch (_) {} } };
    let me = 0, got = ls.get('upd', null), busy = false, msg = '', run = false;
    const is = () => !!(me && got && got.n > me && got.url), found = () => is() && ls.get('updSkip', 0) !== got.n ? got : null;
    const show = () => { try { SETT.badge(); if (SETT.page === 'upd' && !run) SETT.draw(true) } catch (_) {} };
    const auto = () => ls.get('updAuto', auto0 ? auto0() : true);
    const ready = P.getInfo().then(i => { me = i.versionCode | 0; if (found()) show() }).catch(() => {});
    async function check(man) {
      if (busy || run || (!man && Date.now() - ls.get('updAt', 0) < 12 * 3600e3)) return; busy = true; if (man) { msg = T('checking'); show() }
      try {
        await ready; const r = await fetch('https://api.github.com/repos/bispalov/' + repo + '/releases/latest', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(), n = parseInt((String(j.tag_name || '').match(/(\d+)$/) || [])[1]) || 0, a = (j.assets || []).find(x => x.name === repo + '-v' + n + '.apk'); ls.set('updAt', Date.now());
        if (n > me && a) { got = { n, url: a.browser_download_url, size: a.size, notes: String(j.body || '').replace(/\r/g, '').trim().slice(0, 900) }; ls.set('upd', got); if (man) ls.set('updSkip', 0); msg = '' } else msg = man ? (n > me ? T('building', { n }) : T('none', { me })) : '';
      } catch (_) { msg = man ? T('err') : '' }
      busy = false; show();
    }
    function page(m) {
      const E = SETT.el, B = SETT.btn, u = is() ? got : null;
      if (u) {
        m.append(E('p', 'st-t', T('nw', { n: u.n })), E('p', 'st-p st-c', T('you', { me, mb: Math.max(1, Math.round(u.size / 1048576)) })));
        if (u.notes) m.append(E('p', 'st-g', T('news')), E('div', 'st-news', u.notes));
        const st = E('div'), go = B('st-btn go', T('go'), () => load(u, st, go)); go.id = 'updGo'; st.id = 'updSt'; st.setAttribute('role', 'status');
        const lt = B('st-btn q', T('later'), () => SETT.back()), sk = B('st-btn q', T('skip'), () => { ls.set('updSkip', u.n); msg = T('skipped', { n: u.n }); show() }); sk.id = 'updSkip';
        const row = E('div', 'st-row'); row.append(lt, ...(found() ? [sk] : [])); m.append(E('p', 'st-n', T('keep')), st, go, row);
      } else m.append(E('p', 'st-t', T('me', { me: me || '…' })));
      const s = E('p', 'st-p st-c', msg); s.id = 'updMsg'; s.setAttribute('role', 'status'); s.hidden = !msg; const c = B('st-btn', T('now'), () => check(true)); c.id = 'updCheck'; c.disabled = busy;
      m.append(E('p', 'st-g', T('chk')), s, c, SETT.toggle('', T('auto'), T('autoN'), auto, v => ls.set('updAuto', v), 'setUpdAuto'));
    }
    async function load(u, st, go) {
      const say = x => st.replaceChildren(SETT.el('p', 'st-p st-c', x));
      try {
        if (!(await P.canInstall()).allowed) {
          say(T('perm'));
          const g2 = SETT.btn('st-btn go', T('permGo'), () => { P.openInstallSettings(); document.addEventListener('visibilitychange', function f() { if (!document.hidden) { document.removeEventListener('visibilitychange', f); setTimeout(() => { if (g2.isConnected) load(u, st, g2) }, 400) } }) }); g2.id = 'updGo'; go.replaceWith(g2); return;
        }
        run = true; go.disabled = true; const bar = SETT.el('div', 'st-bar'), i = SETT.el('i'), p = SETT.el('p', 'st-p st-c', T('dl') + '…'); bar.append(i); st.replaceChildren(p, bar);
        const h = await P.addListener('progress', e => { const k = Math.round(e.p * 100) + ' %'; i.style.width = k.replace(' ', ''); p.textContent = T('dl') + ' ' + k });
        let r; try { r = await P.downloadApk({ url: u.url }) } finally { try { h.remove() } catch (_) {} }
        i.style.width = '100%'; p.textContent = T('ready'); const inst = () => P.install({ path: r && r.path }).catch(() => say(T('err')));
        const again = SETT.btn('st-btn go', T('again'), inst); again.id = 'updGo'; go.replaceWith(again); run = false; await inst();
      } catch (_) { run = false; say(T('err')); go.disabled = false; go.textContent = T('go') }
    }
    setTimeout(() => { if (auto()) check(false) }, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && auto()) check(false) });
    return { found, page, check };
  }
  /* ==== кінець спільного блоку ==== */
  NATIVE.upd = updInit(SC, 'SeeColor', () => settings.lang, () => { try { return JSON.parse(localStorage.getItem('sc.set') || '{}').updAuto !== false } catch (_) { return true } });
})();
