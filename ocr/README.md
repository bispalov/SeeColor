# ocr/ — «📖 Прочитати текст»

Файли завантажуються телефоном лише при першому використанні (після дозволу користувача) і далі зберігаються в окремому кеші (`sw.js`).

| Файл | Джерело | Ліцензія |
|---|---|---|
| `tesseract.min.js`, `worker.min.js` | [tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 | Apache 2.0 (`LICENSE-tesseract.js.md`) |
| `core/*.wasm.js` | [tesseract.js-core](https://github.com/naptha/tesseract.js-core) 7.0.0 — телефон завантажує лише один варіант | Apache 2.0 (`core/LICENSE`) |
| `lang/*.traineddata.gz` | [@tesseract.js-data](https://www.npmjs.com/org/tesseract.js-data) 1.0.0, `4.0.0_best_int` (з [tessdata_best](https://github.com/tesseract-ocr/tessdata_best)) | Apache 2.0 |
