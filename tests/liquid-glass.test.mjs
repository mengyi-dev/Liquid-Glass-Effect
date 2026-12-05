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
  MATERIAL_PRESETS,
  LENS_NAMES,
  getMaterialName,
  getPresetParams,
  clampOpticalParams,
  generateFragmentShaderCode,
  generateFullHtmlSnippet
} = loadAppExports();

test("getMaterialName classifies IOR ranges accurately", () => {
  assert.equal(getMaterialName(1.0), "Air");
  assert.equal(getMaterialName(1.33), "Water");
  assert.equal(getMaterialName(1.52), "Crown Glass");
  assert.equal(getMaterialName(1.77), "Sapphire");
  assert.equal(getMaterialName(2.42), "Diamond");
});

test("getPresetParams and clampOpticalParams enforce valid optical ranges", () => {
  assert.equal(getPresetParams("water").ior, 1.33);
  assert.equal(getPresetParams("diamond").ior, 2.42);
  assert.equal(getPresetParams("unknown").ior, MATERIAL_PRESETS.glass.ior);

  const clamped = clampOpticalParams({ ior: 5.0, dispersion: -2, radius: 999, lensType: 99 });
  assert.equal(clamped.ior, 2.42);
  assert.equal(clamped.dispersion, 0.0);
  assert.equal(clamped.radius, 260);
  assert.equal(clamped.lensType, 0);
});

test("generateFragmentShaderCode adapts to all 4 lens geometries with Snell GLSL", () => {
  for (const lensType of [0, 1, 2, 3]) {
    const glsl = generateFragmentShaderCode({
      ior: 1.52,
      dispersion: 0.45,
      radius: 145,
      lensType
    });
    assert.ok(glsl.includes(LENS_NAMES[lensType]), `Missing lens label for type ${lensType}`);
    assert.match(glsl, /refract\(incident,\s*normal/);
    assert.match(glsl, /reflect\(incident,\s*normal\)/);
    assert.match(glsl, /gl_FragColor\s*=/);
  }
});

test("generateFullHtmlSnippet outputs valid HTML with syntactically valid JS", () => {
  const html = generateFullHtmlSnippet({
    ior: 2.42,
    dispersion: 0.95,
    radius: 180,
    lensType: 2
  });
  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /u_ior.*2\.42/);
  assert.match(html, /u_dispersion.*0\.95/);

  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0][1], { filename: "exported-snippet.js" }));
});

test("index.html wires WebGL shaders, UI controls, modal, and valid preview GIF exists", () => {
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  for (const id of [
    "glCanvas",
    "vertexShader",
    "fragmentShader",
    "telemetryReadout",
    "iorSlider",
    "dispSlider",
    "radSlider",
    "openSnippetBtn",
    "snippetModal",
    "codePreviewBox",
    "copyCodeActionBtn",
    "toast"
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing element id="${id}"`);
  }
  assert.match(html, /refract\(incident,\s*normal/);

  const gifPath = path.join(rootDir, "assets", "preview.gif");
  assert.ok(fs.existsSync(gifPath), "Missing assets/preview.gif");
  const header = fs.readFileSync(gifPath).subarray(0, 6).toString("ascii");
  assert.match(header, /^GIF8[79]a$/, "assets/preview.gif must have a valid GIF header");
});
