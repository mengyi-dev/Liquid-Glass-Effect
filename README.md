# OPTIX — Liquid Glass & Optical Refraction Studio

<p align="left">
  <img src="https://img.shields.io/badge/WebGL-GLSL%20Snell's%20Law-06B6D4?style=flat-square&logo=webgl&logoColor=white" alt="WebGL GLSL" />
  <img src="https://img.shields.io/badge/Physics-RGB%20Dispersion%20%26%20Fresnel-A855F7?style=flat-square" alt="Optical Physics" />
  <img src="https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=flat-square&logo=javascript&logoColor=000" alt="JavaScript" />
  <img src="https://img.shields.io/badge/License-MIT-10B981?style=flat-square" alt="MIT License" />
</p>

A real-time **WebGL GLSL optical glass studio and code generator** implementing **Snell's Law per-wavelength refraction**, **RGB chromatic dispersion**, **Schlick Fresnel edge reflection**, and **dual studio specular highlights** at 60 FPS — with 4 live lens geometries, 3 high-contrast test scenes, and one-click HTML/GLSL snippet export.

## Live Preview

<p align="center">
  <img src="./assets/preview.gif" alt="OPTIX WebGL real-time optical refraction, chromatic dispersion, and lens studio preview" width="840" />
</p>

---

## Features

| Capability | Details |
| :--- | :--- |
| **Snell's Law GLSL Refraction** | Physically based `refract(incident, normal, 1.0 / ior)` evaluated independently for R, G, and B channels for real chromatic dispersion |
| **Reflections & Fresnel** | Schlick Fresnel rim equation (`f0 + (1 - f0) * (1 - cosTheta)^3.4`), environment sky/floor reflection tint, and dual Blinn-Phong specular glints |
| **4 Optical Lens Geometries** | **Spherical Orb** (with velocity-based liquid stretch), **Liquid Ripple** (animated radial wave), **Crystal Prism** (rotating faceted hexagon SDF), and **Cylinder Bar** |
| **3 High-Contrast Test Scenes** | **Editorial** (Swiss typography + orbs), **Chromatic Grid** (dark obsidian + rainbow spectrum bars), and **Test Chart** (ISO-12233 Siemens star) |
| **Material Presets & Live Sliders** | One-click **Water (`1.33`)**, **Crown Glass (`1.52`)**, and **Diamond (`2.42`)** presets, plus real-time **IOR (`1.00–2.42`)**, **RGB Dispersion (`0.00–1.20`)**, and **Lens Radius (`60–260px`)** controls |
| **Code Snippet Generator** | Export a ready-to-paste **Single-File HTML + GLSL** template or **Fragment Shader Only** matching your exact current lens geometry, IOR, dispersion, and radius |

---

## Quick Start & Testing

Open `index.html` in any WebGL-capable browser, or serve locally:

```powershell
# Start a local static server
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
│   └── preview.gif            # Live WebGL animated preview (all 4 lenses & 3 scenes)
├── index.html                 # WebGL shaders, HUD controls, and code export modal
├── style.css                  # Glassmorphism HUD & range slider styling
├── app.js                     # WebGL pipeline, scene renderer, & GLSL snippet generator
├── tests/
│   └── liquid-glass.test.mjs  # Unit tests for optical helpers, GLSL export, & assets
└── LICENSE
```

---

## License

MIT — see [LICENSE](./LICENSE).
