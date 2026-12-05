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
  computeSurfaceLight,
  computeLensDisplacementPixel,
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
    applyTransparencyToTint("rgba(255, 255, 255, 0.14)", 25),
    "rgba(255, 255, 255, 0.25)"
  );
  assert.equal(
    applyTransparencyToTint("rgba(100, 200, 255, 0.16)", 150),
    "rgba(100, 200, 255, 1)"
  );
  assert.equal(
    applyTransparencyToTint("rgba(100, 200, 255, 0.16)", -10),
    "rgba(100, 200, 255, 0)"
  );
});

test("clampDragPosition keeps draggable glass inside stage bounds", () => {
  assert.deepEqual({ ...clampDragPosition(-50, -20, 340, 215, 900, 540) }, { x: 0, y: 0 });
  assert.deepEqual({ ...clampDragPosition(900, 540, 340, 215, 900, 540) }, { x: 560, y: 325 });
  assert.deepEqual({ ...clampDragPosition(0, 0, 340, 215, 900, 540) }, { x: 0, y: 0 });
});

test("computeSurfaceLight maps pointer position to specular coords and 3D tilt", () => {
  const rect = { left: 100, top: 100, width: 200, height: 100 };
  const center = computeSurfaceLight(200, 150, rect);
  assert.equal(center.lightX, 50);
  assert.equal(center.lightY, 50);
  assert.equal(center.tiltX, 0);
  assert.equal(center.tiltY, 0);

  const topLeft = computeSurfaceLight(100, 100, rect);
  assert.equal(topLeft.lightX, 0);
  assert.equal(topLeft.lightY, 0);
  assert.ok(topLeft.tiltX > 0);
  assert.ok(topLeft.tiltY < 0);
});

test("computeLensDisplacementPixel bends edges strongly and keeps center neutral", () => {
  const center = computeLensDisplacementPixel(0.5, 0.5);
  assert.ok(Math.abs(center.r - 128) <= 2);
  assert.ok(Math.abs(center.g - 128) <= 2);

  const leftEdge = computeLensDisplacementPixel(0.02, 0.5);
  const rightEdge = computeLensDisplacementPixel(0.98, 0.5);
  assert.ok(leftEdge.r > 180, `Expected strong positive R displacement at left bevel, got ${leftEdge.r}`);
  assert.ok(rightEdge.r < 76, `Expected strong negative R displacement at right bevel, got ${rightEdge.r}`);
});

test("findMatchingPreset detects exact presets and returns null for custom states", () => {
  assert.equal(findMatchingPreset(PRESETS["iOS 26"]), "iOS 26");
  assert.equal(findMatchingPreset(PRESETS["Clean"]), "Clean");
  assert.equal(findMatchingPreset(PRESETS["Intense"]), "Intense");
  assert.equal(findMatchingPreset({ ...PRESETS["iOS 26"], blur: 32 }), null);
  assert.equal(extractRgbPrefix("rgba(100, 200, 255, 0.16)"), "rgba(100,200,255");
});

test("generateCSS outputs real optical refraction & Fresnel reflection CSS", () => {
  const css = generateCSS(PRESETS["iOS 26"]);
  assert.match(css, /\.liquid-glass\s*\{/);
  assert.match(css, /position:\s*relative;/);
  assert.match(css, /overflow:\s*hidden;/);
  assert.match(css, /backdrop-filter:\s*url\(#liquid-glass-refraction\)/);
  assert.match(css, /\.liquid-glass::before\s*\{/);
  assert.match(css, /conic-gradient/);
  assert.match(css, /\.liquid-glass::after\s*\{/);
  assert.doesNotMatch(css, /00000000/);
});

test("index.html wires optical SVG filter, reflection slider, and preview asset exists", () => {
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  for (const id of [
    "liquid-glass-refraction",
    "refractionMapImage",
    "refractionDisplacement",
    "glassStage",
    "glassElement",
    "themeToggle",
    "blurSlider",
    "transparencySlider",
    "radiusSlider",
    "reflectionSlider",
    "distortionSlider",
    "iridescenceSlider",
    "glowSlider",
    "copyCssBtn",
    "resetBtn",
    "toast"
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing element id="${id}"`);
  }
  const gifPath = path.join(rootDir, "assets", "preview.gif");
  assert.ok(fs.existsSync(gifPath), "Missing assets/preview.gif");
  const header = fs.readFileSync(gifPath).subarray(0, 6).toString("ascii");
  assert.match(header, /^GIF8[79]a$/, "assets/preview.gif must have a valid GIF header");
});
