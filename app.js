// Presets data
const PRESETS = {
  "iOS 26": {
    blur: 20,
    transparency: 20,
    borderRadius: 20,
    iridescence: 60,
    glow: 30,
    colorTint: "rgba(255, 255, 255, 0.1)",
    distortion: 40
  },
  "Clean": {
    blur: 10,
    transparency: 40,
    borderRadius: 15,
    iridescence: 20,
    glow: 10,
    colorTint: "rgba(255, 255, 255, 0.1)",
    distortion: 10
  },
  "Intense": {
    blur: 30,
    transparency: 10,
    borderRadius: 25,
    iridescence: 80,
    glow: 50,
    colorTint: "rgba(100, 200, 255, 0.15)",
    distortion: 70
  }
};

// Application state
let currentSettings = { ...PRESETS["iOS 26"] };

// Pure formatting and geometry helpers (shared by UI and tests)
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

function clampDragPosition(x, y, elemWidth, elemHeight, viewportWidth, viewportHeight) {
  const maxX = Math.max(0, viewportWidth - elemWidth);
  const maxY = Math.max(0, viewportHeight - elemHeight);
  return {
    x: Math.max(0, Math.min(maxX, x)),
    y: Math.max(0, Math.min(maxY, y))
  };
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
  const transparency = Number(settings.transparency) / 100;
  const glow = Number(settings.glow) / 100;
  const distortion = Number(settings.distortion) / 100;

  const colorTint = applyTransparencyToTint(settings.colorTint, settings.transparency);
  const glowIntensity = glow * 0.3;
  const glowRadius = glow * 0.5;
  const aberrationX = distortion * 2;
  const aberrationY = distortion * 1;

  return `.liquid-glass {
  position: relative;
  overflow: hidden;
  background: ${colorTint};
  backdrop-filter: blur(${formatCssNumber(settings.blur, 1)}px) saturate(1.5);
  -webkit-backdrop-filter: blur(${formatCssNumber(settings.blur, 1)}px) saturate(1.5);
  border-radius: ${formatCssNumber(settings.borderRadius, 1)}px;
  border: 1px solid rgba(255, 255, 255, 0.2);

  box-shadow:
    0 ${formatCssNumber(8 + glow * 0.4, 2)}px ${formatCssNumber(32 + glow * 0.6, 2)}px rgba(0, 0, 0, ${formatCssNumber(0.1 + glowIntensity, 3)}),
    inset 0 1px 0 rgba(255, 255, 255, ${formatCssNumber(0.2 + glowIntensity, 3)}),
    inset 0 -1px 0 rgba(255, 255, 255, ${formatCssNumber(0.1 + glowIntensity * 0.5, 3)}),
    0 0 0 1px rgba(255, 255, 255, ${formatCssNumber(0.05 + glowIntensity * 0.3, 3)}),
    0 0 ${formatCssNumber(glowRadius * 20, 2)}px ${formatCssNumber(glowRadius * 10, 2)}px rgba(255, 255, 255, ${formatCssNumber(glowIntensity * 0.1, 4)});

  filter:
    drop-shadow(${formatCssNumber(aberrationX, 2)}px 0 0 rgba(255, 0, 0, ${formatCssNumber(distortion * 0.001, 5)}))
    drop-shadow(-${formatCssNumber(aberrationX, 2)}px 0 0 rgba(0, 255, 255, ${formatCssNumber(distortion * 0.001, 5)}))
    drop-shadow(0 ${formatCssNumber(aberrationY, 2)}px 0 rgba(0, 255, 0, ${formatCssNumber(distortion * 0.0005, 5)}));
}

/* Iridescence overlay */
.liquid-glass::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(
    45deg,
    transparent 0%,
    rgba(255, 255, 255, 0.1) 25%,
    transparent 50%,
    rgba(255, 255, 255, 0.05) 75%,
    transparent 100%
  );
  opacity: ${formatCssNumber(Number(settings.iridescence) / 100, 3)};
  mix-blend-mode: overlay;
  animation: liquidDistortion 8s ease-in-out infinite;
}

@keyframes liquidDistortion {
  0%, 100% {
    transform: translate(0, 0) rotate(0deg) scale(1);
    filter: hue-rotate(0deg);
  }
  25% {
    transform: translate(2px, -1px) rotate(0.5deg) scale(1.01);
    filter: hue-rotate(90deg);
  }
  50% {
    transform: translate(-1px, 2px) rotate(-0.5deg) scale(0.99);
    filter: hue-rotate(180deg);
  }
  75% {
    transform: translate(-2px, -1px) rotate(0.3deg) scale(1.01);
    filter: hue-rotate(270deg);
  }
}`;
}

// Browser UI bindings
let glassElement, themeToggle, sliders, valueDisplays, presetButtons, colorButtons, copyCssBtn, resetBtn, toast;
let isDragging = false;
let startX = 0;
let startY = 0;
let initialX = 0;
let initialY = 0;
let toastTimer = null;

function getPointerCoords(event) {
  if (event.touches && event.touches.length > 0) {
    return { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }
  return { x: event.clientX, y: event.clientY };
}

function initializeElements() {
  glassElement = document.getElementById("glassElement");
  themeToggle = document.getElementById("themeToggle");
  copyCssBtn = document.getElementById("copyCssBtn");
  resetBtn = document.getElementById("resetBtn");
  toast = document.getElementById("toast");

  sliders = {
    blur: document.getElementById("blurSlider"),
    transparency: document.getElementById("transparencySlider"),
    borderRadius: document.getElementById("radiusSlider"),
    iridescence: document.getElementById("iridescenceSlider"),
    glow: document.getElementById("glowSlider"),
    distortion: document.getElementById("distortionSlider")
  };

  valueDisplays = {
    blur: document.getElementById("blurValue"),
    transparency: document.getElementById("transparencyValue"),
    borderRadius: document.getElementById("radiusValue"),
    iridescence: document.getElementById("iridescenceValue"),
    glow: document.getElementById("glowValue"),
    distortion: document.getElementById("distortionValue")
  };

  presetButtons = document.querySelectorAll(".preset-btn");
  colorButtons = document.querySelectorAll(".color-btn");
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

  glassElement.addEventListener("click", () => {
    glassElement.style.animation = "none";
    void glassElement.offsetHeight;
    glassElement.style.animation = "";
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
  glassElement.style.transform = "";

  const point = getPointerCoords(e);
  startX = point.x;
  startY = point.y;

  const rect = glassElement.getBoundingClientRect();
  initialX = rect.left;
  initialY = rect.top;

  e.preventDefault();
}

function drag(e) {
  if (!isDragging) return;
  e.preventDefault();

  const point = getPointerCoords(e);
  const newX = initialX + (point.x - startX);
  const newY = initialY + (point.y - startY);

  const rect = glassElement.getBoundingClientRect();
  const clamped = clampDragPosition(
    newX,
    newY,
    rect.width,
    rect.height,
    window.innerWidth,
    window.innerHeight
  );

  glassElement.style.position = "fixed";
  glassElement.style.left = `${clamped.x}px`;
  glassElement.style.top = `${clamped.y}px`;
  glassElement.style.zIndex = "1000";
}

function endDrag() {
  if (!isDragging) return;
  isDragging = false;
  glassElement.classList.remove("dragging");
}

function updateSetting(key, value) {
  currentSettings[key] = parseFloat(value);
  valueDisplays[key].textContent = value;
  applySettings();
  updateActivePreset();
}

function applySettings() {
  const root = document.documentElement;
  root.style.setProperty("--glass-blur", `${currentSettings.blur}px`);
  root.style.setProperty("--glass-transparency", currentSettings.transparency / 100);
  root.style.setProperty("--glass-radius", `${currentSettings.borderRadius}px`);
  root.style.setProperty("--glass-iridescence", `${currentSettings.iridescence}%`);
  root.style.setProperty("--glass-glow", `${currentSettings.glow}%`);
  root.style.setProperty("--glass-distortion", `${currentSettings.distortion}%`);
  root.style.setProperty("--glass-color-tint", currentSettings.colorTint);

  updateGlassElement();
}

function centerGlassElement() {
  const container = document.querySelector(".glass-container");
  if (!container || !glassElement) return;
  glassElement.style.position = "absolute";
  glassElement.style.left = "50%";
  glassElement.style.top = "50%";
  glassElement.style.transform = "translate(-50%, -50%)";
  glassElement.style.zIndex = "";
}

function updateGlassElement() {
  const glow = currentSettings.glow / 100;
  const distortion = currentSettings.distortion / 100;
  const colorTint = applyTransparencyToTint(
    currentSettings.colorTint,
    currentSettings.transparency
  );

  const glowIntensity = glow * 0.3;
  const glowRadius = glow * 0.5;
  const aberrationX = distortion * 2;
  const aberrationY = distortion * 1;

  glassElement.style.background = colorTint;
  glassElement.style.boxShadow = `
    0 ${formatCssNumber(8 + glow * 0.4, 2)}px ${formatCssNumber(32 + glow * 0.6, 2)}px rgba(0, 0, 0, ${formatCssNumber(0.1 + glowIntensity, 3)}),
    inset 0 1px 0 rgba(255, 255, 255, ${formatCssNumber(0.2 + glowIntensity, 3)}),
    inset 0 -1px 0 rgba(255, 255, 255, ${formatCssNumber(0.1 + glowIntensity * 0.5, 3)}),
    0 0 0 1px rgba(255, 255, 255, ${formatCssNumber(0.05 + glowIntensity * 0.3, 3)}),
    0 0 ${formatCssNumber(glowRadius * 20, 2)}px ${formatCssNumber(glowRadius * 10, 2)}px rgba(255, 255, 255, ${formatCssNumber(glowIntensity * 0.1, 4)})
  `;

  glassElement.style.filter = `
    drop-shadow(${formatCssNumber(aberrationX, 2)}px 0 0 rgba(255, 0, 0, ${formatCssNumber(distortion * 0.001, 5)}))
    drop-shadow(-${formatCssNumber(aberrationX, 2)}px 0 0 rgba(0, 255, 255, ${formatCssNumber(distortion * 0.001, 5)}))
    drop-shadow(0 ${formatCssNumber(aberrationY, 2)}px 0 rgba(0, 255, 0, ${formatCssNumber(distortion * 0.0005, 5)}))
  `;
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
      () => showToast("CSS copied to clipboard!"),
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
    showToast("CSS copied to clipboard!");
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
    findMatchingPreset,
    generateCSS
  };
}
