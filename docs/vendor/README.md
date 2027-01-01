Third-party libraries, copied unmodified from their npm packages so the site works without a build step.

| Folder | Package | Version | License |
| --- | --- | --- | --- |
| `monaco/` | monaco-editor (`min/vs`) | 0.57.0 | MIT |
| `xterm/` | @xterm/xterm, @xterm/addon-fit | 6.0.0, 0.11.0 | MIT (`LICENSE`, `LICENSE-addon-fit`) |
| `pyodide/` | pyodide (core runtime) | 314.0.8 | MPL-2.0 (`LICENSE.md`, source: github.com/pyodide/pyodide) |
| `supabase/` | @supabase/supabase-js (UMD build) | 2.119.0 | MIT |
| `jsqr/` | jsqr (`dist/jsQR.js`), reads coupon QR codes on the ticket machine | 1.4.0 | Apache-2.0 (`LICENSE`) |
| `marked/` | marked (UMD build), Markdown preview | 18.2.0 | MIT |
| `sqljs/` | sql.js (worker build + wasm), SQLite | 1.16.0 | MIT |
| `fengari/` | fengari-web, Lua 5.3 | 0.1.4 | MIT |
| `pdfjs/` | pdfjs-dist (`build/pdf.min.mjs`, `build/pdf.worker.min.mjs`), the in-browser file viewer | 5.4.394 | Apache-2.0 (`LICENSE`) |
| `qrcode/` | qrcode-generator (`qrcode.js`), QR codes on printed documents | 1.4.4 | MIT (`LICENSE`) |
| `blockly/` | blockly (core, blocks, Python generator, English messages, media), block coding | 13.4.0 | Apache-2.0 (`LICENSE`) |
| `tesseract/` | tesseract.js (`dist/tesseract.min.js`, `dist/worker.min.js`), reading card numbers on classcode.net/pokemondex (its OCR engine and English data load from cdn.jsdelivr.net) | 7.0.0 | Apache-2.0 (`LICENSE.md`) |

If you update Pyodide, also update `PYODIDE_VERSION` in `docs/js/py-worker.js`.
