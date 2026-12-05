# Liquid Glass Effect

<p align="left">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-Optical%20Glass-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/SVG-feDisplacementMap-FFB13B?style=flat-square&logo=svg&logoColor=000" alt="SVG Refraction" />
  <img src="https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=flat-square&logo=javascript&logoColor=000" alt="JavaScript" />
  <img src="https://img.shields.io/badge/License-MIT-10B981?style=flat-square" alt="MIT License" />
</p>

An interactive **iOS 26-inspired Real Optical Liquid Glass** lab and CSS generator built with zero external dependencies. Drag the crystal lens over high-contrast typography and light orbs to see real **rounded-bevel optical refraction**, **cursor-tracked Fresnel rim reflections**, **specular surface glints**, and **3D perspective tilt** — then copy clean production CSS in one click.

## Live Preview

<p align="center">
  <img src="./assets/preview.gif" alt="Liquid Glass Effect interactive refraction and specular reflection preview" width="840" />
</p>

---

## Optical Features

- **Real Convex-Bevel Refraction (`<feDisplacementMap>`)** — Procedurally generates a rounded-rectangle Signed Distance Field (SDF) normal map onto an offscreen canvas so the curved glass rim bends background shapes and typography like thick physical glass.
- **Cursor-Tracked Specular & Fresnel Reflections** — Live pointer tracking drives a radial specular hotspot, diagonal glossy reflection streak, curved upper window sheen, and a `conic-gradient` masked 1.5px crystal bevel rim.
- **Subtle 3D Perspective Tilt & Caustics** — Tilts gently toward the pointer with internal bottom caustic bounce light and subtle prismatic edge dispersion.
- **7 Real-Time Optical Sliders** — Frost Blur, Tint Opacity, Corner Radius, Specular Reflection, Lens Refraction, Prism Iridescence, and Caustic Glow.
- **Presets & Glass Tints** — One-click `iOS 26`, `Clean`, and `Intense` presets, 5 glass tints, Dark/Light theme switching, and one-click CSS export.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :---: | :--- |
| `T` | Toggle Dark / Light theme |
| `Alt + R` | Reset controls & recenter the lens to the `iOS 26` preset |
| `Ctrl / Cmd + C` | Copy generated CSS (when interacting with the glass lens) |

---

## Local Usage & Testing

No build step or install required — open `index.html` in Chrome/Edge/Safari, or serve locally:

```powershell
# Quick local preview server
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
├── assets/
│   └── preview.gif            # Animated preview recorded from the live app
├── index.html                 # SVG optical refraction filter + interactive stage
├── style.css                  # Multi-layer Fresnel rim, specular, & caustic styling
├── app.js                     # SDF lens normal-map generator, light physics, CSS export
├── tests/
│   └── liquid-glass.test.mjs  # Unit tests for lens math, lighting, CSS export, & assets
└── LICENSE
```

---

## License

MIT — see [LICENSE](./LICENSE).
