# Android-APK для PWA: как это сделано в «Бачу колір» (SeeColor)

Инструкция для переноса на другие приложения автора: SpeechRehab, Govorim, SeeSay, MyVoice и любые
будущие. Все они — однофайловые PWA (index.html + несколько .js, sw.js, manifest), без сборщиков.
Здесь описано, что сделано в SeeColor, в каком порядке и **на чём мы спотыкались**. Ловушки из раздела 6
проверены на реальном телефоне автора (Xiaomi / HyperOS, Android 15, WebView 159).

Правила автора, общие для всех его репозиториев:
- изменения пушатся прямо в `main`, **без pull request**;
- релизы публикует **сам автор**: GitHub Actions создаёт черновик, автор нажимает «Publish release»;
- пароль подписи (секрет `SIGN_PASSWORD`) знает только автор: его не спрашивать и не трогать;
- веб-версия (сайт и PWA) должна работать как раньше: всё, что нужно только Android, включается только в APK.

---

## 1. Общая схема

```
репозиторий/
  index.html, *.js, sw.js, manifest…   ← сайт (GitHub Pages) — как было
  app/                                  ← Android-обёртка (Capacitor 9)
    package.json, package-lock.json     ← @capacitor/core, /android, /cli (+ плагины)
    capacitor.config.json               ← appId, appName, webDir: "www"
    build-www.js                        ← копирует файлы сайта в app/www + подключает capacitor.js и native.js
    native.js                           ← «переходники»: код сайта вызывает обычные веб-API, в APK их подменяют модули Android
    android/                            ← проект Android (создан `npx cap add android`, дальше правится руками)
      app/src/main/java/…/MainActivity.java      ← свой модуль + кнопка «Назад»
      app/src/main/java/…/<Имя>NativePlugin.java ← сохранение в Галерею, версия, скачивание и установка обновления
      app/build.gradle                  ← versionCode из номера релиза, подпись release.p12 + SIGN_PASSWORD
      release.p12                       ← ключ подписи (создаёт сборка на GitHub при первом релизе, коммитит сама)
  .github/workflows/
    android.yml                         ← push в main: пробная сборка; release published: подписанный APK → в релиз
    android-e2e.yml                     ← (по желанию) тест APK в эмуляторе Android
    release-draft.yml                   ← новая версия в main → черновик релиза vN с текстом из CHANGELOG.md
  CHANGELOG.md                          ← «## vN» — текст релиза (его же показывает окно обновления в приложении)
  tests/native-test.js                  ← тест APK-части в браузере (Capacitor подменён заглушкой)
  apk-qr.png                            ← QR-код постоянной ссылки на APK
```

Код приложения **общий** для сайта и APK. В APK `build-www.js` вставляет сразу после `<head>`
`<script src="capacitor.js"></script><script src="native.js"></script>`. `native.js` работает только при
`Capacitor.isNativePlatform()`, ставит `window.NATIVE = {…}` и подменяет веб-API, которых нет в WebView.
Код сайта проверяет `window.NATIVE` только там, где поведение действительно должно отличаться.

## 2. Что скопировать из SeeColor и что поменять

| Файл SeeColor | Что поменять |
|---|---|
| `app/package.json`, `capacitor.config.json` | имя; `appId` вида `io.github.bispalov.<имя>` (**после первого релиза не менять никогда**); `appName`; плагины — по нуждам приложения |
| `app/build-www.js` | список копируемых файлов и папок приложения; регулярка `APP_VERSION` (если версия хранится иначе) |
| `app/native.js` | префикс ключей localStorage (`sc.` → свой); блок «данные OCR» — только для SeeColor; добавить распознавание речи (раздел 5) |
| `app/android/…/SeeColorNativePlugin.java` | имя класса и пакета; `@CapacitorPlugin(name=…)`; папка в Галерее (`Pictures/SeeColor`); имя файла обновления |
| `app/android/…/MainActivity.java` | пакет; регистрация своего плагина |
| `AndroidManifest.xml` | разрешения: CAMERA — если нужна камера; **RECORD_AUDIO — для микрофона**; REQUEST_INSTALL_PACKAGES и FileProvider — для обновлений |
| `app/android/app/build.gradle` | ничего, кроме `applicationId`, если он задан здесь |
| `.github/workflows/android.yml` | `paths:` (файлы сайта), имя APK (`SeeColor-vN.apk`, `SeeColor.apk`), alias ключа (`seecolor`) |
| `release-draft.yml` | имя релиза («See Color v.N» → своё) |
| `index.html` | блок «Обновление» (`UPD`, `updCheck`, `updOffer`, `updRun`), пункты настроек `#updCheck` и `#setUpdAuto`, строки `upd_*`; адрес API (`repos/bispalov/<Repo>/releases/latest`) |

**Проект Android лучше создавать заново** (`npx cap add android` в `app/`), а потом переносить правки
из SeeColor, а не копировать папку `android/` целиком: в ней имена пакетов и ресурсы, сгенерированные под SeeColor.
Иконки и заставку генерировать из `icon-512.png` приложения (в SeeColor фон заставки `#12181F`).

Capacitor CLI 9 требует **Node ≥ 24**. В облачной сессии Claude Node 24 можно скачать с nodejs.org
(архив linux-x64), в GitHub Actions — `actions/setup-node@v4` с `node-version: '24'`. Java 21 (temurin).

## 3. Подпись, версии, релизы

- Версия APK = номер релиза: `versionCode`/`versionName` берутся из `-PappVersion=N` (тег `vN`) или из `app/version.txt`
  (его пишет `build-www.js` из `APP_VERSION`). Поднимая версию, менять **вместе**: `APP_VERSION` в index.html,
  `V` в sw.js (кэш PWA), строку версии в README, раздел `## vN` в CHANGELOG.md.
- Подпись: при первом **релизе** `android.yml` проверяет секрет `SIGN_PASSWORD`, создаёт `release.p12`
  (keytool, PKCS12, alias = имя приложения) и **сам коммитит его в main**. После этого — `git pull` перед следующими правками.
  Ключ и пароль менять нельзя: иначе Android не установит обновление поверх, придётся удалять приложение.
- Push в main → пробная сборка (APK в Artifacts запуска). Release published → `assembleRelease` → `apksigner verify`
  → `gh release upload` двух файлов: `<Имя>-vN.apk` и копии `<Имя>.apk` (для постоянной ссылки
  `…/releases/latest/download/<Имя>.apk` и QR-кода).
- Черновики: `release-draft.yml` при новой `APP_VERSION` в main создаёт (или обновляет) **черновик** `vN` с текстом из
  CHANGELOG.md. Пользователи его не видят, проверка обновлений в приложении черновики не находит.
  Автор нажимает «Publish release» → `android.yml` собирает и прикладывает APK.
  При обновлении черновика (`PATCH`) обязательно передавать `tag_name`: иначе GitHub меняет тег на `untagged-…` и APK не
  собирается. `android.yml` принимает только теги вида `vN`.
- Токен `gh` в облачной сессии Claude **недействителен**. Без ключа доступно только чтение `api.github.com`
  (запуски, задания, аннотации check-runs), а `git push` работает, включая файлы workflow. Поэтому релизы
  создаёт Actions (`GITHUB_TOKEN`), а результаты сборок и тестов выводятся в **аннотации** (`::notice`), которые
  можно прочитать без ключа: `GET /repos/{r}/check-runs/{job_id}/annotations`. Текст одной аннотации обрезается
  примерно на 4 КБ, поэтому длинный вывод режется на части.

## 4. Обновление из приложения (только APK)

`updCheck` раз в 12 часов (и по кнопке «🔄 Проверить обновления») читает `releases/latest`, сравнивает номер с
`NATIVE.plugin.getInfo().versionCode` и показывает окно «Доступна версия N» с текстом релиза и размером.
Кнопки: «⬇️ Обновить», «Позже», «Пропустить эту версию». Дальше:
`canInstall` → если нельзя: `openInstallSettings` (Android: «Разрешить из этого источника») и повтор при возврате
(`visibilitychange`) → `downloadApk` (с прогрессом, ручные редиректы GitHub → `cache/updates/…apk`) → `install`
(FileProvider + `ACTION_VIEW`) → системное окно Android «Установить». Из `assets` релиза брать файл с номером
версии (`-vN.apk`), а не постоянную копию.

## 5. Веб-API, которых нет в WebView Android, и чем их заменить

| В Chrome есть | В WebView | Решение в APK |
|---|---|---|
| `speechSynthesis` (озвучка) | нет | `@capacitor-community/text-to-speech`; в `native.js` — подмена `speechSynthesis` и `SpeechSynthesisUtterance` с очередью (готово в SeeColor) |
| `SpeechRecognition` / `webkitSpeechRecognition` | **нет** | `@capacitor-community/speech-recognition` (распознавание самого Android, то же, что голосовой ввод Google) + переходник в `native.js` (см. ниже) |
| `<a download>` (скачивание) | не работает | `saveFile` своего плагина: MediaStore → `Pictures/<Имя>` или `Downloads` (подмена `HTMLAnchorElement.prototype.click` для blob:/data:) |
| `getUserMedia` (камера, микрофон) | есть | разрешение в манифесте (CAMERA / RECORD_AUDIO); Capacitor сам спросит пользователя |
| фокус камеры (`focusMode`, `pointsOfInterest`, `focusDistance`) | есть, как в Chrome | ничего нативного не нужно |
| `input type=file` | есть | ничего не нужно |
| Service Worker | не нужен | в APK регистрацию SW пропускать (`if(!window.NATIVE)`) |

**Распознавание речи — план для речевых приложений:**
1. Плагин `@capacitor-community/speech-recognition` + `RECORD_AUDIO` в манифесте.
2. В `native.js` — класс-подмена `window.SpeechRecognition = window.webkitSpeechRecognition = …` с тем же интерфейсом,
   который использует код приложения: `lang`, `continuous`, `interimResults`, `maxAlternatives`, `start()`, `stop()`,
   `abort()`, `onstart`, `onresult` (собрать `event.results[i][0].transcript` и `isFinal`), `onerror`, `onend`.
   Внутри — `requestPermissions`, `start({language, partialResults, popup:false})`, слушатель `partialResults`.
3. Android слушает **одну фразу** и останавливается после паузы. Если приложение работает с `continuous=true`,
   переходник сам перезапускает прослушивание, пока не вызван `stop()`. Для людей с афазией важны **долгие паузы**:
   не обрывать на первой тишине, перезапускать без звуков и мигания.
4. Языки uk/ru зависят от сервиса Google на телефоне; для работы без интернета пакеты скачиваются:
   Настройки → Google → Голосовой ввод.
5. Логика, нужная только APK (перезапуск и т. п.), — **только в переходнике**, общий код не трогать: веб-версия
   должна работать ровно как раньше.

## 6. Ловушки, на которых мы споткнулись (обязательно учесть)

1. **Файлы `.gz` в APK.** Сборка Android снимает `.gz` с имён файлов в assets: `ukr.traineddata.gz` превратился
   в `ukr.traineddata`, движок получил 404 и ждал бесконечно (зависание на 88 %). Решение: `build-www.js`
   распаковывает такие файлы сам, а код в APK читает их без gzip (`gzip:false`). Любые `fetch` к `*.gz` в APK проверить.
2. **Ошибка в Web Worker не доходит до промиса** → вечное ожидание, кнопка «мертва» до перезапуска.
   Нужны «сторож» (отмена через N секунд без прогресса) и отмена по «Назад» (`ocrAbort` в SeeColor).
3. **Кнопка «Назад» Android сворачивала приложение.** Capacitor 9 её не обрабатывает. Решение:
   `OnBackPressedCallback` в `MainActivity` вызывает `evaluateJavascript("appBack()")`. Приложение само решает:
   закрыть окно, рамку или экран (`history.back()`) — или вернуть `false`, и тогда `moveTaskToBack(true)`.
   Вариант `webView.canGoBack()` **не работает** с историей, которую ведёт сам сайт (`pushState`).
4. **`canvas.toBlob()` в WebView очень медленный** (10–15 с на кадр 1–2 Мп, полоса прогресса стоит на 0 %).
   Tesseract.js сам вызывает `toBlob`, если ему дать canvas. Решение: передавать сырые пиксели (PPM: заголовок
   `P6\nW H\n255\n` + RGB). Проверять любые `toBlob` и `toDataURL` на больших картинках.
5. **Значок «▶» на видео до первого кадра камеры** — заставка WebView. Решение: `video.poster` = прозрачный 1×1 GIF.
6. **Экономия батареи Xiaomi/HyperOS** сильно урезает процессор для новых приложений (у Chrome такого ограничения нет).
   В справку: «Настройки Android → Приложения → <имя> → Экономия заряда → Нет ограничений».
7. **Первое тяжёлое вычисление после запуска медленное.** Решение: «прогрев» в фоне заранее (в SeeColor движок
   создаётся и «разминается», как только сделан стоп-кадр).
8. **Ширина экрана в PWA бывает меньше 360 точек** при крупном масштабе или шрифте Android. Ряды кнопок делать
   сжимаемыми: `minmax(0,…)`, `min-width:0`, `clamp()` для шрифта. Проверять при ширине 280–320.
9. В эмуляторе у WebView нет движка TTS (`getSupportedLanguages` падает) — это не ошибка приложения.
10. Playwright `connectOverCDP` к WebView не работает («Browser context management is not supported»).
    Для эмулятора нужен «сырой» CDP: `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>`,
    `/json` → WebSocket → `Runtime.evaluate` (см. `tests/android-e2e.js`).

## 7. Тесты

- `tests/run.js` — веб-версия в Chromium (Playwright; Chromium в облачной сессии уже установлен):
  все экраны, фальшивая камера (`--use-file-for-fake-video-capture`, y4m из `make_y4m.py`), без ошибок JS.
  **Смотреть итоговую строку**: «Всё в порядке» или «ОШИБОК: N». Не отсекать её фильтром `grep`.
- `tests/native-test.js` — APK-часть в браузере: `app/www` (сначала `cd app && node build-www.js`) с заглушкой
  `capacitor.js` (имитация плагинов: TTS, saveFile, getInfo, downloadApk с прогрессом, canInstall и т. д.).
  Для распознавания речи — заглушка плагина speech-recognition с событиями `partialResults`.
- `android-e2e.yml` + `tests/android-e2e.sh/.js` — настоящий APK в эмуляторе (API 35, x86_64, KVM). Запускается
  только при изменении этих файлов; вывод — в аннотациях. Нашёл ошибку 404 с `.gz`, которую браузерные тесты не видели.
  Нажатия «Назад»: `adb shell input keyevent 4`.

## 8. Что делает автор (подсказать ему)

1. Секрет `SIGN_PASSWORD` в репозитории: Settings → Secrets and variables → Actions (до первого релиза).
2. Публикует черновик релиза (Releases → черновик vN → «Publish release»), через 5–10 минут APK в релизе.
3. Первая установка: постоянная ссылка `…/releases/latest/download/<Имя>.apk` или QR-код → открыть файл →
   разрешить установку из браузера. Дальше обновления — из самого приложения.
4. Проверяет на телефоне и веб-версию (сайт/PWA), и APK.

## 9. Порядок работы для нового приложения (чек-лист)

1. Прочитать приложение: какие веб-API оно использует (микрофон, распознавание, озвучка, камера, скачивание файлов,
   `.gz`, Web Worker, `toBlob`); где хранится версия; какие файлы публикуются на сайт.
2. Написать `CLAUDE.md` приложения (назначение, пользователи, языки, правила автора из начала этого файла).
3. `app/` по разделу 2, `native.js` с нужными переходниками, свой плагин (если нужны Галерея и обновления).
4. Блок «Обновление» в index.html и пункты настроек (только при `window.NATIVE`).
5. Workflows: `android.yml`, `release-draft.yml`, по желанию `android-e2e.yml`; `CHANGELOG.md`; QR-код.
6. Тесты: веб-версия (всё как раньше), APK-часть с заглушками, эмулятор.
7. Поднять версию, push в main, проверить пробную сборку → попросить автора добавить секрет и опубликовать черновик.
8. После релиза проверить, что APK приложен (`/releases/latest` → `assets`), и попросить автора проверить на телефоне.
