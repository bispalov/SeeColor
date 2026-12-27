/* Мост «Бачу колір» → Android (лише в APK; на сайті цей файл не підключається).
   1) Голос: у WebView Android немає speechSynthesis — підміняємо його системним синтезатором (плагін TextToSpeech),
      тому код застосунку говорить так само, як у Chrome.
   2) Збереження файлів (<a download>): у WebView «завантаження» не працює — кадри йдуть у «Галерею» (альбом SeeColor).
   3) Дані для читання тексту вже всередині APK — нічого не завантажується.
   4) Вібрація — своїм модулем: WebView не вібрує, доки людина не торкнулася екрана, а застосунок може відкритися одразу в «Сигналах».
   5) NATIVE.* — версія APK, перевірка й встановлення оновлень (див. index.html → «Оновлення»). */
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
})();
