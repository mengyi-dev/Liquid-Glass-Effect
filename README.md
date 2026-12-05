# Liquid Glass Effect

<p align="left">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-Glassmorphism-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=flat-square&logo=javascript&logoColor=000" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Zero%20Dependencies-10B981?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/License-MIT-3B82F6?style=flat-square" alt="MIT License" />
</p>

An interactive **iOS 26-inspired Liquid Glass** playground and CSS code generator built with pure HTML, CSS, and vanilla JavaScript. Drag the translucent surface across the viewport, tune optical parameters in real time, switch light/dark themes, and copy self-contained production CSS in one click.

---

## Features

- **Real-Time Optical Controls** — Blur (`0–50px`), Transparency (`5–80%`), Border Radius (`0–50px`), Iridescence (`0–100%`), Glow (`0–100%`), and Chromatic Distortion (`0–100%`).
- **One-Click Presets** — `iOS 26`, `Clean`, and `Intense` starting profiles with automatic active-preset detection.
- **5 Glass Color Tints** — Crystal White, Ocean Blue, Rose Pink, Emerald Mint, and Amber Gold.
- **Draggable Preview Surface** — Supports both mouse and touch dragging with viewport-clamped bounds.
- **Production CSS Export** — Generates clean, self-contained `.liquid-glass` + `::before` iridescence keyframes ready to drop into any stylesheet.
- **Dark / Light Mode** — Respects `prefers-color-scheme` and persists user selection in `localStorage`.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :---: | :--- |
| `T` | Toggle Dark / Light theme |
| `Alt + R` | Reset controls & recenter glass surface to `iOS 26` preset |
| `Ctrl / Cmd + C` | Copy generated CSS (when interacting with the glass element) |

---

## Local Usage & Testing

No build step or npm install required — open `index.html` directly in any modern browser, or serve locally:

```powershell
# Quick local preview server
npx serve .
# or with Python
python -m http.server 8080
```

Run the automated Node.js test suite (Node 18+):

```powershell
node --test
```

---

## Project Structure

```text
Liquid-Glass-Effect/
├── index.html                 # Interactive playground markup & controls
├── style.css                  # Design tokens, dark/light themes, liquid glass styling
├── app.js                     # Optical state, drag physics, CSS generator
├── tests/
│   └── liquid-glass.test.mjs  # Unit tests for CSS output, presets, & clamping
└── LICENSE
```

---

## License

MIT — see [LICENSE](./LICENSE).
