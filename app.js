// Optical Presets
const PRESETS = {
  "iOS 26": {
    blur: 3,
    transparency: 12,
    borderRadius: 36,
    reflection: 90,
    distortion: 75,
    iridescence: 50,
    glow: 45,
    colorTint: "rgba(255, 255, 255, 0.12)"
  },
  "Clean": {
    blur: 2,
    transparency: 7,
    borderRadius: 26,
    reflection: 75,
    distortion: 48,
    iridescence: 22,
    glow: 24,
    colorTint: "rgba(255, 255, 255, 0.12)"
  },
  "Intense": {
    blur: 7,
    transparency: 16,
    borderRadius: 44,
    reflection: 98,
    distortion: 96,
    iridescence: 78,
    glow: 70,
    colorTint: "rgba(100, 200, 255, 0.15)"
  }
};

// Application state
let currentSettings = { ...PRESETS["iOS 26"] };

// Pure optical & geometry helpers (shared by browser UI and Node tests)
function formatCssNumber(value, decimals = 3) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  return Number(num.toFixed(decimals)).toString();
}

function applyTransparencyToTint(colorTint, transparencyPercent) {
  const alpha = Math.max(0, Math.min(1, Number(transparencyPercent) / 100));
  return String(colorTint).replace(/[\d.]+\)$/, `${formatCssNumber(alpha, 3)})`);
}

function extractRgbPrefix(rgbaString) {
  const match = String(rgbaString).match(/^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/i);
  return match ? match[0].replace(/\s+/g, "") : String(rgbaString);
}

function clampDragPosition(x, y, elemWidth, elemHeight, containerWidth, containerHeight) {
  const maxX = Math.max(0, containerWidth - elemWidth);
  const maxY = Math.max(0, containerHeight - elemHeight);
  return {
    x: Math.max(0, Math.min(maxX, x)),
    y: Math.max(0, Math.min(maxY, y))
  };
}

/**
 * Compute normalized specular light coordinates and subtle 3D tilt angles
 * from a pointer position relative to the glass element's bounding box.
 */
function computeSurfaceLight(pointerX, pointerY, rect) {
  const safeW = Math.max(1, Number(rect.width) || 1);
  const safeH = Math.max(1, Number(rect.height) || 1);
  const nx = Math.max(0, Math.min(1, (pointerX - rect.left) / safeW));
  const ny = Math.max(0, Math.min(1, (pointerY - rect.top) / safeH));

  const dx = nx - 0.5;
  const dy = ny - 0.5;
  const angleDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360;

  return {
    lightX: Number((nx * 100).toFixed(1)),
    lightY: Number((ny * 100).toFixed(1)),
    angleDeg: Number(angleDeg.toFixed(1)),
    tiltX: Number((-dy * 12).toFixed(2)),
    tiltY: Number((dx * 12).toFixed(2))
  };
}

/**
 * Compute convex rounded-bevel lens displacement vector (R, G in [0..255]) at
 * normalized coordinate (u, v) in [0..1] for an SVG <feDisplacementMap> shader.
 * Uses a rounded-rectangle signed distance field so edges & corners bend light
 * smoothly inward like real thick curved crystal glass.
 */
function computeLensDisplacementPixel(u, v, bevelWidth = 0.24, cornerRatio = 0.22) {
  const cx = u - 0.5;
  const cy = v - 0.5;
  const half = 0.5;
  const r = Math.min(0.48, Math.max(0.05, cornerRatio));

  const px = Math.abs(cx) - (half - r);
  const py = Math.abs(cy) - (half - r);
  const qx = Math.max(px, 0);
  const qy = Math.max(py, 0);
  const sdf = Math.hypot(qx, qy) + Math.min(Math.max(px, py), 0) - r;
  const edgeDist = Math.max(0, -sdf) * 2; // 0 at border, 1 at deep center

  if (edgeDist >= bevelWidth) {
    // Gentle convex dome magnification across the flat center
    const rVal = Math.max(0, Math.min(255, Math.round(128 - cx * 16)));
    const gVal = Math.max(0, Math.min(255, Math.round(128 - cy * 16)));
    return { r: rVal, g: gVal };
  }

  // Smooth cubic bevel slope near the rounded glass rim
  const t = Math.max(0, Math.min(1, (bevelWidth - edgeDist) / bevelWidth));
  const curve = t * t * (3 - 2 * t);

  // Outward SDF gradient gives exact perpendicular normal on sides AND rounded corners
  let nx = 0;
  let ny = 0;
  if (qx > 0 || qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    nx = (cx >= 0 ? 1 : -1) * (qx / len);
    ny = (cy >= 0 ? 1 : -1) * (qy / len);
  } else if (px > py) {
    nx = cx >= 0 ? 1 : -1;
  } else {
    ny = cy >= 0 ? 1 : -1;
  }

  const strength = 120 * curve;
  const rVal = Math.max(0, Math.min(255, Math.round(128 - nx * strength)));
  const gVal = Math.max(0, Math.min(255, Math.round(128 - ny * strength)));
  return { r: rVal, g: gVal };
}

function findMatchingPreset(settings, presetsMap = PRESETS) {
  for (const presetName of Object.keys(presetsMap)) {
    const preset = presetsMap[presetName];
    const matches = Object.keys(preset).every((key) => {
      if (typeof preset[key] === "number") {
        return Math.abs(Number(settings[key]) - preset[key]) < 0.5;
      }
      return extractRgbPrefix(settings[key]) === extractRgbPrefix(preset[key]);
    });
    if (matches) return presetName;
  }
  return null;
}

function generateCSS(settings = currentSettings) {
  const reflection = Number(settings.reflection ?? 85) / 100;
  const glow = Number(settings.glow) / 100;
  const distortion = Number(settings.distortion) / 100;
  const iridescence = Number(settings.iridescence) / 100;
  const colorTint = applyTransparencyToTint(settings.colorTint, settings.transparency);
  const displacementScale = formatCssNumber(distortion * 42, 1);

  return `/* Real Optical Liquid Glass (pair with #liquid-glass-refraction SVG filter for edge bending) */
.liquid-glass {
  position: relative;
  overflow: hidden;
  border-radius: ${formatCssNumber(settings.borderRadius, 1)}px;
  background: linear-gradient(
    132deg,
    rgba(255, 255, 255, ${formatCssNumber(0.28 * reflection, 3)}) 0%,
    ${colorTint} 38%,
    rgba(255, 255, 255, 0.03) 68%,
    rgba(255, 255, 255, ${formatCssNumber(0.18 * reflection, 3)}) 100%
  );
  backdrop-filter: url(#liquid-glass-refraction) blur(${formatCssNumber(settings.blur, 1)}px) saturate(185%) contrast(1.06) brightness(1.06);
  -webkit-backdrop-filter: blur(${formatCssNumber(settings.blur, 1)}px) saturate(185%) contrast(1.06) brightness(1.06);
  box-shadow:
    0 24px 54px -10px rgba(0, 0, 0, ${formatCssNumber(0.32 + glow * 0.2, 3)}),
    inset 0 1.5px 1.5px rgba(255, 255, 255, ${formatCssNumber(0.78 * reflection, 3)}),
    inset 0 -2px 4px rgba(255, 255, 255, ${formatCssNumber(0.28 * reflection, 3)}),
    inset 2px 0 3px rgba(255, 255, 255, ${formatCssNumber(0.32 * reflection, 3)}),
    0 0 0 1px rgba(255, 255, 255, 0.24);
}

/* Fresnel bevel edge reflection */
.liquid-glass::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  pointer-events: none;
  background: conic-gradient(
    from 132deg at 28% 20%,
    rgba(255, 255, 255, 0.95) 0deg,
    rgba(186, 230, 253, 0.72) 55deg,
    rgba(255, 255, 255, 0.12) 130deg,
    rgba(244, 114, 182, 0.42) 195deg,
    rgba(255, 255, 255, 0.85) 265deg,
    rgba(255, 255, 255, 0.95) 360deg
  );
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
  opacity: ${formatCssNumber(0.35 + 0.65 * reflection, 3)};
}

/* Specular reflection + prismatic iridescence sheen */
.liquid-glass::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background:
    radial-gradient(260px circle at 28% 20%, rgba(255, 255, 255, ${formatCssNumber(0.62 * reflection, 3)}), transparent 68%),
    linear-gradient(125deg, rgba(125, 211, 252, ${formatCssNumber(0.24 * iridescence, 3)}), transparent 35%, rgba(244, 114, 182, ${formatCssNumber(0.2 * iridescence, 3)}) 65%, transparent);
  mix-blend-mode: screen;
}
/* Suggested SVG <feDisplacementMap scale="${displacementScale}"> for current refraction slider */`;
}

// Browser UI state & DOM references
let glassStage, glassElement, themeToggle, sliders, valueDisplays, presetButtons, colorButtons, copyCssBtn, resetBtn, toast;
let refractionMapImage, refractionDisplacement, refractionBlur;
let isDragging = false;
let isPositionedFree = false;
let startX = 0;
let startY = 0;
let initialLeft = 0;
let initialTop = 0;
let toastTimer = null;

function getPointerCoords(event) {
  if (event.touches && event.touches.length > 0) {
    return { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }
  return { x: event.clientX, y: event.clientY };
}

function buildRefractionDisplacementMap() {
  if (!refractionMapImage || typeof document === "undefined") return;
  const width = 340;
  const height = 215;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;
  const cornerRatio = Math.max(0.08, Math.min(0.45, currentSettings.borderRadius / height));

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const { r, g } = computeLensDisplacementPixel(u, v, 0.28, cornerRatio);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const dataUrl = canvas.toDataURL("image/png");
  refractionMapImage.setAttribute("href", dataUrl);
  refractionMapImage.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
}

function initializeElements() {
  glassStage = document.getElementById("glassStage");
  glassElement = document.getElementById("glassElement");
  themeToggle = document.getElementById("themeToggle");
  copyCssBtn = document.getElementById("copyCssBtn");
  resetBtn = document.getElementById("resetBtn");
  toast = document.getElementById("toast");
  refractionMapImage = document.getElementById("refractionMapImage");
  refractionDisplacement = document.getElementById("refractionDisplacement");
  refractionBlur = document.getElementById("refractionBlur");

  sliders = {
    blur: document.getElementById("blurSlider"),
    transparency: document.getElementById("transparencySlider"),
    borderRadius: document.getElementById("radiusSlider"),
    reflection: document.getElementById("reflectionSlider"),
    distortion: document.getElementById("distortionSlider"),
    iridescence: document.getElementById("iridescenceSlider"),
    glow: document.getElementById("glowSlider")
  };

  valueDisplays = {
    blur: document.getElementById("blurValue"),
    transparency: document.getElementById("transparencyValue"),
    borderRadius: document.getElementById("radiusValue"),
    reflection: document.getElementById("reflectionValue"),
    distortion: document.getElementById("distortionValue"),
    iridescence: document.getElementById("iridescenceValue"),
    glow: document.getElementById("glowValue")
  };

  presetButtons = document.querySelectorAll(".preset-btn");
  colorButtons = document.querySelectorAll(".color-btn");
}

function updateLightFromPointer(clientX, clientY) {
  if (!glassElement) return;
  const rect = glassElement.getBoundingClientRect();
  const light = computeSurfaceLight(clientX, clientY, rect);
  glassElement.style.setProperty("--light-x", `${light.lightX}%`);
  glassElement.style.setProperty("--light-y", `${light.lightY}%`);
  glassElement.style.setProperty("--light-angle", `${light.angleDeg}deg`);
  if (!isDragging) {
    glassElement.style.setProperty("--tilt-x", `${light.tiltX}deg`);
    glassElement.style.setProperty("--tilt-y", `${light.tiltY}deg`);
  }
}

function resetSurfaceTilt() {
  if (!glassElement) return;
  glassElement.style.setProperty("--tilt-x", "0deg");
  glassElement.style.setProperty("--tilt-y", "0deg");
}

function initializeEventListeners() {
  Object.keys(sliders).forEach((key) => {
    sliders[key].addEventListener("input", (e) => updateSetting(key, e.target.value));
  });

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });

  colorButtons.forEach((btn) => {
    btn.addEventListener("click", () => selectColor(btn.dataset.color));
  });

  copyCssBtn.addEventListener("click", copyCSS);
  resetBtn.addEventListener("click", resetSettings);
  themeToggle.addEventListener("click", toggleTheme);

  // Real-time specular reflection & Fresnel rim tracking across the optical stage
  glassStage.addEventListener("mousemove", (e) => {
    updateLightFromPointer(e.clientX, e.clientY);
  });

  glassStage.addEventListener("mouseleave", () => {
    resetSurfaceTilt();
  });
}

function initializeDragFunctionality() {
  glassElement.addEventListener("mousedown", startDrag);
  document.addEventListener("mousemove", drag);
  document.addEventListener("mouseup", endDrag);

  glassElement.addEventListener("touchstart", startDrag, { passive: false });
  document.addEventListener("touchmove", drag, { passive: false });
  document.addEventListener("touchend", endDrag);
}

function startDrag(e) {
  isDragging = true;
  glassElement.classList.add("dragging");

  const stageRect = glassStage.getBoundingClientRect();
  const elemRect = glassElement.getBoundingClientRect();

  initialLeft = elemRect.left - stageRect.left;
  initialTop = elemRect.top - stageRect.top;

  isPositionedFree = true;
  glassElement.style.left = `${initialLeft}px`;
  glassElement.style.top = `${initialTop}px`;
  glassElement.style.transform = "scale(1.03)";

  const point = getPointerCoords(e);
  startX = point.x;
  startY = point.y;
  updateLightFromPointer(point.x, point.y);

  e.preventDefault();
}

function drag(e) {
  if (!isDragging) return;
  e.preventDefault();

  const point = getPointerCoords(e);
  const stageRect = glassStage.getBoundingClientRect();
  const elemRect = glassElement.getBoundingClientRect();

  const clamped = clampDragPosition(
    initialLeft + (point.x - startX),
    initialTop + (point.y - startY),
    elemRect.width,
    elemRect.height,
    stageRect.width,
    stageRect.height
  );

  glassElement.style.left = `${clamped.x}px`;
  glassElement.style.top = `${clamped.y}px`;
  updateLightFromPointer(point.x, point.y);
}

function endDrag() {
  if (!isDragging) return;
  isDragging = false;
  glassElement.classList.remove("dragging");
  if (isPositionedFree) {
    glassElement.style.transform = "rotateX(var(--tilt-x)) rotateY(var(--tilt-y))";
  }
}

function updateSetting(key, value) {
  currentSettings[key] = parseFloat(value);
  valueDisplays[key].textContent = value;
  applySettings();
  updateActivePreset();
}

function applySettings() {
  const root = document.documentElement;
  const tintWithAlpha = applyTransparencyToTint(
    currentSettings.colorTint,
    currentSettings.transparency
  );

  root.style.setProperty("--glass-blur", `${currentSettings.blur}px`);
  root.style.setProperty("--glass-transparency", formatCssNumber(currentSettings.transparency / 100, 3));
  root.style.setProperty("--glass-radius", `${currentSettings.borderRadius}px`);
  root.style.setProperty("--glass-reflection", formatCssNumber(currentSettings.reflection / 100, 3));
  root.style.setProperty("--glass-iridescence", formatCssNumber(currentSettings.iridescence / 100, 3));
  root.style.setProperty("--glass-glow", formatCssNumber(currentSettings.glow / 100, 3));
  root.style.setProperty("--glass-distortion", formatCssNumber(currentSettings.distortion / 100, 3));
  root.style.setProperty("--glass-color-tint", tintWithAlpha);

  if (refractionDisplacement) {
    const scale = (currentSettings.distortion / 100) * 54;
    refractionDisplacement.setAttribute("scale", formatCssNumber(scale, 1));
  }
  if (refractionBlur) {
    const blurStd = Math.max(0, currentSettings.blur * 0.45);
    refractionBlur.setAttribute("stdDeviation", formatCssNumber(blurStd, 2));
  }
}

function centerGlassElement() {
  if (!glassElement) return;
  isPositionedFree = false;
  glassElement.style.left = "50%";
  glassElement.style.top = "50%";
  glassElement.style.transform =
    "translate(-50%, -50%) rotateX(var(--tilt-x)) rotateY(var(--tilt-y))";
  glassElement.style.zIndex = "";
}

function syncColorButtons(colorValue) {
  const targetPrefix = extractRgbPrefix(colorValue);
  colorButtons.forEach((btn) => {
    const isMatch = extractRgbPrefix(btn.dataset.color) === targetPrefix;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-pressed", String(isMatch));
  });
}

function applyPreset(presetName) {
  const preset = PRESETS[presetName];
  if (!preset) return;

  currentSettings = { ...preset };
  Object.keys(sliders).forEach((key) => {
    if (currentSettings[key] !== undefined) {
      sliders[key].value = currentSettings[key];
      valueDisplays[key].textContent = currentSettings[key];
    }
  });

  syncColorButtons(preset.colorTint);
  applySettings();

  presetButtons.forEach((btn) => {
    const isActive = btn.dataset.preset === presetName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  centerGlassElement();
}

function selectColor(colorValue) {
  currentSettings.colorTint = colorValue;
  syncColorButtons(colorValue);
  applySettings();
  updateActivePreset();
}

function updateActivePreset() {
  const matchingPreset = findMatchingPreset(currentSettings, PRESETS);
  presetButtons.forEach((btn) => {
    const isActive = btn.dataset.preset === matchingPreset;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

function resetSettings() {
  applyPreset("iOS 26");
}

function copyCSS() {
  const css = generateCSS(currentSettings);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(css).then(
      () => showToast("Optical CSS copied to clipboard!"),
      () => fallbackCopyCSS(css)
    );
  } else {
    fallbackCopyCSS(css);
  }
}

function fallbackCopyCSS(css) {
  const textArea = document.createElement("textarea");
  textArea.value = css;
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  document.body.appendChild(textArea);
  textArea.select();

  try {
    document.execCommand("copy");
    showToast("Optical CSS copied to clipboard!");
  } catch (err) {
    showToast("Failed to copy CSS");
  }

  document.body.removeChild(textArea);
}

function showToast(message) {
  const toastText = toast.querySelector(".toast-text");
  toastText.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function updateThemeButton(theme) {
  const icon = themeToggle.querySelector(".theme-icon");
  const text = themeToggle.querySelector(".theme-text");
  const isDark = theme === "dark";
  icon.textContent = isDark ? "☀️" : "🌙";
  text.textContent = isDark ? "Light Mode" : "Dark Mode";
  themeToggle.setAttribute("aria-pressed", String(isDark));
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute("data-color-scheme");
  const newTheme = currentTheme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-color-scheme", newTheme);
  updateThemeButton(newTheme);
  localStorage.setItem("theme-preference", newTheme);
}

function initializeTheme() {
  const savedTheme = localStorage.getItem("theme-preference");
  const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const initialTheme = savedTheme || (systemPrefersDark ? "dark" : "light");

  document.documentElement.setAttribute("data-color-scheme", initialTheme);
  updateThemeButton(initialTheme);

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
    if (!localStorage.getItem("theme-preference")) {
      const newTheme = e.matches ? "dark" : "light";
      document.documentElement.setAttribute("data-color-scheme", newTheme);
      updateThemeButton(newTheme);
    }
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    initializeElements();
    buildRefractionDisplacementMap();
    initializeEventListeners();
    initializeDragFunctionality();
    applySettings();
    initializeTheme();
  });

  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest(".glass-element")) {
      e.preventDefault();
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      if (e.target.closest(".glass-element")) {
        e.preventDefault();
        copyCSS();
      }
      return;
    }

    if (e.altKey && e.key.toLowerCase() === "r") {
      e.preventDefault();
      resetSettings();
      return;
    }

    if (e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.target.matches("input, textarea, select")) {
        toggleTheme();
      }
    }
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PRESETS,
    formatCssNumber,
    applyTransparencyToTint,
    extractRgbPrefix,
    clampDragPosition,
    computeSurfaceLight,
    computeLensDisplacementPixel,
    findMatchingPreset,
    generateCSS
  };
}
