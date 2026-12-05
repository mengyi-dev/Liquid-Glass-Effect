import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function loadAppExports() {
  const source = fs.readFileSync(path.join(rootDir, "app.js"), "utf8");
  const sandbox = {
    module: { exports: {} },
    exports: {},
    console
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox, { filename: "app.js" });
  return sandbox.module.exports;
}

const {
  PRESETS,
  formatCssNumber,
  applyTransparencyToTint,
  extractRgbPrefix,
  clampDragPosition,
  findMatchingPreset,
  generateCSS
} = loadAppExports();

test("formatCssNumber trims floating-point noise cleanly", () => {
  assert.equal(formatCssNumber(0.1 + 0.2, 3), "0.3");
  assert.equal(formatCssNumber(20.0, 1), "20");
  assert.equal(formatCssNumber(NaN, 2), "0");
});

test("applyTransparencyToTint replaces alpha and clamps bounds", () => {
  assert.equal(
    applyTransparencyToTint("rgba(255, 255, 255, 0.1)", 25),
    "rgba(255, 255, 255, 0.25)"
  );
  assert.equal(
    applyTransparencyToTint("rgba(100, 200, 255, 0.15)", 150),
    "rgba(100, 200, 255, 1)"
  );
  assert.equal(
    applyTransparencyToTint("rgba(100, 200, 255, 0.15)", -10),
    "rgba(100, 200, 255, 0)"
  );
});

test("clampDragPosition keeps draggable glass inside viewport bounds", () => {
  assert.deepEqual({ ...clampDragPosition(-50, -20, 300, 200, 1280, 720) }, { x: 0, y: 0 });
  assert.deepEqual({ ...clampDragPosition(1200, 700, 300, 200, 1280, 720) }, { x: 980, y: 520 });
  assert.deepEqual({ ...clampDragPosition(0, 0, 300, 200, 1280, 720) }, { x: 0, y: 0 });
});

test("findMatchingPreset detects exact presets and returns null for custom states", () => {
  assert.equal(findMatchingPreset(PRESETS["iOS 26"]), "iOS 26");
  assert.equal(findMatchingPreset(PRESETS["Clean"]), "Clean");
  assert.equal(findMatchingPreset(PRESETS["Intense"]), "Intense");
  assert.equal(
    findMatchingPreset({ ...PRESETS["iOS 26"], blur: 42 }),
    null
  );
  assert.equal(extractRgbPrefix("rgba(100, 200, 255, 0.15)"), "rgba(100,200,255");
});

test("generateCSS outputs self-contained CSS with clean numeric precision", () => {
  const css = generateCSS(PRESETS["iOS 26"]);
  assert.match(css, /\.liquid-glass\s*\{/);
  assert.match(css, /position:\s*relative;/);
  assert.match(css, /overflow:\s*hidden;/);
  assert.match(css, /backdrop-filter:\s*blur\(20px\)\s*saturate\(1\.5\);/);
  assert.match(css, /\.liquid-glass::before\s*\{/);
  assert.match(css, /pointer-events:\s*none;/);
  assert.doesNotMatch(css, /00000000/);
});

test("index.html wires every expected control ID and accessible labels", () => {
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  for (const id of [
    "glassElement",
    "themeToggle",
    "blurSlider",
    "transparencySlider",
    "radiusSlider",
    "iridescenceSlider",
    "glowSlider",
    "distortionSlider",
    "copyCssBtn",
    "resetBtn",
    "toast"
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing element id="${id}"`);
  }
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes('aria-label="Crystal White tint"'));
});
