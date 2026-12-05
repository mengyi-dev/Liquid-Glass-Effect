const MATERIAL_PRESETS = {
    water: { ior: 1.33, dispersion: 0.22, label: 'Water' },
    glass: { ior: 1.52, dispersion: 0.45, label: 'Crown Glass' },
    diamond: { ior: 2.42, dispersion: 0.95, label: 'Diamond' }
};

const LENS_NAMES = {
    0: 'Spherical Orb',
    1: 'Liquid Ripple',
    2: 'Crystal Prism',
    3: 'Cylinder Bar'
};

const SCENE_IDS = ['editorial', 'chromatic', 'calibration'];

function getMaterialName(ior) {
    const val = Number(ior);
    if (val < 1.15) return 'Air';
    if (val < 1.40) return 'Water';
    if (val < 1.65) return 'Crown Glass';
    if (val < 2.00) return 'Sapphire';
    return 'Diamond';
}

function getPresetParams(presetKey) {
    return MATERIAL_PRESETS[presetKey] || MATERIAL_PRESETS.glass;
}

function clampOpticalParams(params) {
    return {
        ior: Math.max(1.0, Math.min(2.42, Number(params.ior) || 1.52)),
        dispersion: Math.max(0.0, Math.min(1.2, Number(params.dispersion) || 0.45)),
        radius: Math.max(60, Math.min(260, Math.round(Number(params.radius) || 145))),
        lensType: [0, 1, 2, 3].includes(Number(params.lensType)) ? Number(params.lensType) : 0
    };
}

function generateLensGeometryGlsl(lensType) {
    if (lensType === 1) {
        return `    // 1. Liquid Water Ripple Normal
    float dist = length(delta);
    float maxR = u_radius * 1.35;
    if (dist >= maxR) {
        gl_FragColor = baseColor;
        return;
    }
    float rNorm = dist / maxR;
    float mask = 1.0 - smoothstep(0.85, 1.0, rNorm);
    float wave = sin(rNorm * 18.0 - u_time * 5.5) * exp(-rNorm * 2.4);
    vec2 dir = (dist > 0.0001) ? normalize(delta) : vec2(0.0);
    vec3 normal = normalize(vec3(dir * (rNorm * 0.65 + wave * 0.45), 1.0));
    float thickness = u_radius * 0.42;`;
    }
    if (lensType === 2) {
        return `    // 1. Faceted Crystal Prism Normal
    float s = sin(u_time * 0.35), c = cos(u_time * 0.35);
    vec2 pRot = mat2(c, -s, s, c) * delta;
    const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
    vec2 hp = abs(pRot);
    hp -= 2.0 * min(dot(k.xy, hp), 0.0) * k.xy;
    hp -= vec2(clamp(hp.x, -k.z * (u_radius * 0.85), k.z * (u_radius * 0.85)), u_radius * 0.85);
    float hexD = length(hp) * sign(hp.y);
    if (hexD >= 0.0) {
        gl_FragColor = baseColor;
        return;
    }
    float mask = 1.0 - smoothstep(-6.0, 0.0, hexD);
    float angle = atan(pRot.y, pRot.x);
    float sector = floor((angle + 3.14159265) / 1.04719755);
    float facetAngle = sector * 1.04719755 - 2.61799387;
    vec2 facetDir = mat2(c, s, -s, c) * vec2(cos(facetAngle), sin(facetAngle));
    float edgePush = clamp((-hexD) / (u_radius * 0.85), 0.0, 1.0);
    vec3 normal = normalize(vec3(facetDir * (0.55 + (1.0 - edgePush) * 0.55), 0.82));
    float thickness = u_radius * 0.65;`;
    }
    if (lensType === 3) {
        return `    // 1. Cylindrical Glass Bar Normal
    vec2 boxSize = vec2(u_radius * 1.65, u_radius * 0.58);
    vec2 q = abs(delta) - boxSize + u_radius * 0.58;
    float boxD = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - u_radius * 0.58;
    if (boxD >= 0.0) {
        gl_FragColor = baseColor;
        return;
    }
    float mask = 1.0 - smoothstep(-5.0, 0.0, boxD);
    float ny = clamp(delta.y / boxSize.y, -0.98, 0.98);
    float nz = sqrt(max(0.01, 1.0 - ny * ny));
    vec3 normal = normalize(vec3(delta.x / (boxSize.x * 3.0), ny * 1.15, nz));
    float thickness = u_radius * 0.52;`;
    }
    return `    // 1. Spherical Convex Glass Dome Normal
    float dist = length(delta);
    if (dist >= u_radius) {
        gl_FragColor = baseColor;
        return;
    }
    float rNorm = dist / u_radius;
    float mask = 1.0 - smoothstep(0.95, 1.0, rNorm);
    float z = sqrt(max(0.002, 1.0 - rNorm * rNorm));
    vec2 xy = (dist > 0.0001) ? (delta / u_radius) : vec2(0.0);
    vec3 normal = normalize(vec3(xy * 1.18, z));
    float thickness = u_radius * 0.55;`;
}

function generateFragmentShaderCode(params) {
    const safe = clampOpticalParams(params);
    const lensName = LENS_NAMES[safe.lensType] || LENS_NAMES[0];
    const lensBlock = generateLensGeometryGlsl(safe.lensType);

    return `precision highp float;

uniform sampler2D u_texture;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_radius;     // Lens: ${lensName} (${safe.radius}.0px)
uniform float u_ior;        // Current: ${safe.ior.toFixed(2)} (${getMaterialName(safe.ior)})
uniform float u_dispersion; // Current: ${safe.dispersion.toFixed(2)}
uniform float u_time;
varying vec2 v_uv;

void main() {
    vec2 fragPx = v_uv * u_resolution;
    vec4 baseColor = texture2D(u_texture, v_uv);
    vec2 delta = fragPx - u_mouse;

${lensBlock}

    // 2. Snell's Law Refraction + RGB Chromatic Dispersion
    vec3 incident = vec3(0.0, 0.0, -1.0);
    float spread = u_dispersion * 0.085 * (u_ior - 1.0);

    vec3 refrR = refract(incident, normal, 1.0 / max(1.0, u_ior - spread));
    vec3 refrG = refract(incident, normal, 1.0 / max(1.0, u_ior));
    vec3 refrB = refract(incident, normal, 1.0 / max(1.0, u_ior + spread));

    vec2 uvR = clamp(v_uv + (refrR.xy / max(0.28, abs(refrR.z))) * (thickness / u_resolution), 0.001, 0.999);
    vec2 uvG = clamp(v_uv + (refrG.xy / max(0.28, abs(refrG.z))) * (thickness / u_resolution), 0.001, 0.999);
    vec2 uvB = clamp(v_uv + (refrB.xy / max(0.28, abs(refrB.z))) * (thickness / u_resolution), 0.001, 0.999);

    vec3 refracted = vec3(
        texture2D(u_texture, uvR).r,
        texture2D(u_texture, uvG).g,
        texture2D(u_texture, uvB).b
    );

    // 3. Schlick Fresnel Reflection + Dual Studio Specular Glints
    float cosTheta = clamp(dot(-incident, normal), 0.0, 1.0);
    float f0 = pow((1.0 - u_ior) / (1.0 + u_ior), 2.0);
    float fresnel = f0 + (1.0 - f0) * pow(1.0 - cosTheta, 3.4);

    vec3 keyLight = normalize(vec3(-0.45, -0.65, 0.62));
    float keySpec = pow(max(dot(normal, normalize(keyLight - incident)), 0.0), 72.0) * 0.92;
    vec3 rimLight = normalize(vec3(0.55, 0.58, 0.58));
    float rimSpec = pow(max(dot(normal, normalize(rimLight - incident)), 0.0), 28.0) * 0.22;

    vec3 reflRay = reflect(incident, normal);
    vec3 envReflect = mix(vec3(0.76, 0.91, 1.0), vec3(1.0, 0.97, 0.94), smoothstep(-0.6, 0.6, -reflRay.y));

    vec3 glass = refracted * 0.97 + envReflect * fresnel * 0.58 + vec3(1.0) * (keySpec + rimSpec);
    gl_FragColor = vec4(mix(baseColor.rgb, glass, mask), 1.0);
}`;
}

function generateFullHtmlSnippet(params) {
    const safe = clampOpticalParams(params);
    const fragCode = generateFragmentShaderCode(safe);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Real-Time WebGL Glass Refraction</title>
  <style>
    html, body, canvas { margin: 0; width: 100%; height: 100%; overflow: hidden; display: block; }
  </style>
</head>
<body>
  <canvas id="refraction-canvas"></canvas>

  <script id="vs" type="x-shader/x-vertex">
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  <\/script>

  <script id="fs" type="x-shader/x-fragment">
${fragCode}
  <\/script>

  <script>
    const canvas = document.getElementById('refraction-canvas');
    const gl = canvas.getContext('webgl');
    const src = document.createElement('canvas');
    const ctx = src.getContext('2d');

    function compile(type, id) {
      const s = gl.createShader(type);
      gl.shaderSource(s, document.getElementById(id).textContent);
      gl.compileShader(s);
      return s;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'vs'));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, 'fs'));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    let mx = innerWidth * 0.5, my = innerHeight * 0.5, sx = mx, sy = my;
    addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; });

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = src.width = innerWidth * dpr;
      canvas.height = src.height = innerHeight * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#f4f4f5';
      ctx.fillRect(0, 0, src.width, src.height);
      ctx.fillStyle = '#09090b';
      ctx.font = \`800 \${Math.round(src.width * 0.08)}px sans-serif\`;
      ctx.textAlign = 'center';
      ctx.fillText('GLASS OPTICS', src.width * 0.5, src.height * 0.52);

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    }
    addEventListener('resize', resize);
    resize();

    function render(now) {
      sx += (mx - sx) * 0.16;
      sy += (my - sy) * 0.16;
      const dpr = Math.min(devicePixelRatio || 1, 2);

      gl.uniform2f(gl.getUniformLocation(prog, 'u_resolution'), canvas.width, canvas.height);
      gl.uniform2f(gl.getUniformLocation(prog, 'u_mouse'), sx * dpr, sy * dpr);
      gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), ${safe.radius}.0 * dpr);
      gl.uniform1f(gl.getUniformLocation(prog, 'u_ior'), ${safe.ior.toFixed(2)});
      gl.uniform1f(gl.getUniformLocation(prog, 'u_dispersion'), ${safe.dispersion.toFixed(2)});
      gl.uniform1f(gl.getUniformLocation(prog, 'u_time'), (now || 0) * 0.001);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);
  <\/script>
</body>
</html>`;
}

function initOptixStudio() {
    const canvas = document.getElementById('glCanvas');
    if (!canvas) return;

    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) {
        document.body.innerHTML =
            '<div class="p-8 text-zinc-900 font-semibold">WebGL is not supported in this browser.</div>';
        return;
    }

    const bgCanvas = document.createElement('canvas');
    const ctx = bgCanvas.getContext('2d');

    const state = {
        scene: 'editorial',
        lensType: 0,
        ior: 1.52,
        dispersion: 0.45,
        radius: 145,
        snippetTab: 'html',
        mouse: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.48 },
        smoothMouse: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.48 },
        velocity: { x: 0, y: 0 },
        needsRedraw: true
    };

    function drawBackgroundScene() {
        const w = bgCanvas.width;
        const h = bgCanvas.height;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        ctx.save();
        ctx.scale(dpr, dpr);
        const vw = w / dpr;
        const vh = h / dpr;

        if (state.scene === 'editorial') {
            ctx.fillStyle = '#f4f4f5';
            ctx.fillRect(0, 0, vw, vh);

            ctx.strokeStyle = 'rgba(24, 24, 27, 0.07)';
            ctx.lineWidth = 1;
            const step = 48;
            for (let x = 0; x < vw; x += step) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, vh);
                ctx.stroke();
            }
            for (let y = 0; y < vh; y += step) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(vw, y);
                ctx.stroke();
            }

            const grad1 = ctx.createRadialGradient(
                vw * 0.24, vh * 0.34, 10,
                vw * 0.24, vh * 0.34, Math.min(vw, vh) * 0.25
            );
            grad1.addColorStop(0, '#06b6d4');
            grad1.addColorStop(0.55, '#2563eb');
            grad1.addColorStop(1, 'rgba(37, 99, 235, 0)');
            ctx.fillStyle = grad1;
            ctx.beginPath();
            ctx.arc(vw * 0.24, vh * 0.34, Math.min(vw, vh) * 0.25, 0, Math.PI * 2);
            ctx.fill();

            const grad2 = ctx.createRadialGradient(
                vw * 0.76, vh * 0.62, 10,
                vw * 0.76, vh * 0.62, Math.min(vw, vh) * 0.24
            );
            grad2.addColorStop(0, '#f43f5e');
            grad2.addColorStop(0.6, '#f59e0b');
            grad2.addColorStop(1, 'rgba(245, 158, 11, 0)');
            ctx.fillStyle = grad2;
            ctx.beginPath();
            ctx.arc(vw * 0.76, vh * 0.62, Math.min(vw, vh) * 0.24, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#09090b';
            ctx.textAlign = 'center';
            const heroSize = Math.max(38, Math.min(96, vw * 0.075));
            ctx.font = `800 ${heroSize}px "Inter", sans-serif`;
            ctx.fillText('REFRACTION', vw * 0.5, vh * 0.43);
            ctx.fillText('PHYSICS.', vw * 0.5, vh * 0.43 + heroSize * 1.02);

            ctx.font = '600 13px "JetBrains Mono", monospace';
            ctx.fillStyle = '#3f3f46';
            ctx.fillText(
                'SNELL’S LAW · CHROMATIC DISPERSION · FRESNEL REFLECTION',
                vw * 0.5,
                vh * 0.43 + heroSize * 1.44
            );

            const barW = Math.min(540, vw * 0.8);
            const barX = (vw - barW) * 0.5;
            const barY = vh * 0.43 + heroSize * 1.7;
            ctx.fillStyle = '#09090b';
            ctx.fillRect(barX, barY, barW, 22);
            ctx.fillStyle = '#ffffff';
            for (let sx = barX + 12; sx < barX + barW - 12; sx += 24) {
                ctx.fillRect(sx, barY + 4, 10, 14);
            }
        } else if (state.scene === 'chromatic') {
            ctx.fillStyle = '#09090b';
            ctx.fillRect(0, 0, vw, vh);

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.lineWidth = 1;
            const grid = 40;
            for (let x = 0; x < vw; x += grid) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, vh);
                ctx.stroke();
            }
            for (let y = 0; y < vh; y += grid) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(vw, y);
                ctx.stroke();
            }

            const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'];
            const totalH = colors.length * 22;
            const startY = (vh - totalH) * 0.48;
            colors.forEach((col, i) => {
                ctx.fillStyle = col;
                ctx.fillRect(vw * 0.12, startY + i * 22, vw * 0.76, 16);
            });

            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            const titleSz = Math.max(32, Math.min(76, vw * 0.06));
            ctx.font = `800 ${titleSz}px "Inter", sans-serif`;
            ctx.fillText('CHROMATIC PRISM', vw * 0.5, startY - 26);
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, vw, vh);

            const cx = vw * 0.5;
            const cy = vh * 0.46;
            const maxR = Math.min(vw, vh) * 0.33;

            const spokes = 36;
            for (let i = 0; i < spokes; i++) {
                if (i % 2 === 0) {
                    const a0 = (i / spokes) * Math.PI * 2;
                    const a1 = ((i + 1) / spokes) * Math.PI * 2;
                    ctx.fillStyle = '#09090b';
                    ctx.beginPath();
                    ctx.moveTo(cx, cy);
                    ctx.arc(cx, cy, maxR, a0, a1);
                    ctx.closePath();
                    ctx.fill();
                }
            }

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, maxR * 0.14, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, maxR * 1.04, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = '#09090b';
            ctx.font = '700 12px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText('OPTICAL RESOLUTION & DISPERSION TARGET // ISO-12233', cx, cy + maxR + 28);
        }

        ctx.restore();
        state.needsRedraw = false;
    }

    function compileShader(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(shader));
            return null;
        }
        return shader;
    }

    const vs = compileShader(gl.VERTEX_SHADER, document.getElementById('vertexShader').textContent);
    const fs = compileShader(gl.FRAGMENT_SHADER, document.getElementById('fragmentShader').textContent);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return;
    }
    gl.useProgram(program);

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {
        texture: gl.getUniformLocation(program, 'u_texture'),
        resolution: gl.getUniformLocation(program, 'u_resolution'),
        mouse: gl.getUniformLocation(program, 'u_mouse'),
        velocity: gl.getUniformLocation(program, 'u_velocity'),
        radius: gl.getUniformLocation(program, 'u_radius'),
        ior: gl.getUniformLocation(program, 'u_ior'),
        dispersion: gl.getUniformLocation(program, 'u_dispersion'),
        time: gl.getUniformLocation(program, 'u_time'),
        lensType: gl.getUniformLocation(program, 'u_lensType')
    };

    const sceneTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    function handleResize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.floor(window.innerWidth * dpr);
        const h = Math.floor(window.innerHeight * dpr);
        canvas.width = w;
        canvas.height = h;
        bgCanvas.width = w;
        bgCanvas.height = h;
        gl.viewport(0, 0, w, h);
        state.needsRedraw = true;
    }

    window.addEventListener('resize', handleResize);

    function refreshCodeModalPreview() {
        const box = document.getElementById('codePreviewBox');
        box.textContent = state.snippetTab === 'html'
            ? generateFullHtmlSnippet(state)
            : generateFragmentShaderCode(state);
    }

    function updateTelemetry() {
        const materialName = getMaterialName(state.ior);
        document.getElementById('telemetryReadout').textContent =
            `IOR ${state.ior.toFixed(2)} (${materialName}) · RGB Split ${state.dispersion.toFixed(2)}`;
        document.getElementById('iorValue').textContent = state.ior.toFixed(2);
        document.getElementById('dispValue').textContent = state.dispersion.toFixed(2);
        document.getElementById('radValue').textContent = `${state.radius}px`;
    }

    const iorSlider = document.getElementById('iorSlider');
    const dispSlider = document.getElementById('dispSlider');
    const radSlider = document.getElementById('radSlider');

    iorSlider.addEventListener('input', (e) => {
        state.ior = parseFloat(e.target.value);
        updateTelemetry();
    });

    dispSlider.addEventListener('input', (e) => {
        state.dispersion = parseFloat(e.target.value);
        updateTelemetry();
    });

    radSlider.addEventListener('input', (e) => {
        state.radius = parseInt(e.target.value, 10);
        updateTelemetry();
    });

    document.querySelectorAll('.lens-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.lens-btn').forEach((b) => {
                b.classList.remove('active', 'bg-cyan-500', 'text-zinc-950');
                b.classList.add('bg-white/10', 'text-zinc-300');
                b.setAttribute('aria-pressed', 'false');
            });
            btn.classList.add('active', 'bg-cyan-500', 'text-zinc-950');
            btn.classList.remove('bg-white/10', 'text-zinc-300');
            btn.setAttribute('aria-pressed', 'true');
            state.lensType = parseInt(btn.dataset.lens, 10);
        });
    });

    document.querySelectorAll('.preset-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const preset = getPresetParams(btn.dataset.preset);
            state.ior = preset.ior;
            state.dispersion = preset.dispersion;
            iorSlider.value = state.ior;
            dispSlider.value = state.dispersion;
            updateTelemetry();
        });
    });

    document.querySelectorAll('.scene-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.scene-btn').forEach((b) => {
                b.classList.remove('active', 'bg-white', 'text-zinc-950');
                b.classList.add('text-zinc-300');
                b.setAttribute('aria-pressed', 'false');
            });
            btn.classList.add('active', 'bg-white', 'text-zinc-950');
            btn.classList.remove('text-zinc-300');
            btn.setAttribute('aria-pressed', 'true');
            state.scene = btn.dataset.scene;
            state.needsRedraw = true;
        });
    });

    const snippetModal = document.getElementById('snippetModal');
    function closeSnippetModal() {
        snippetModal.classList.add('hidden');
        snippetModal.classList.remove('flex');
    }

    document.getElementById('openSnippetBtn').addEventListener('click', () => {
        refreshCodeModalPreview();
        snippetModal.classList.remove('hidden');
        snippetModal.classList.add('flex');
    });

    document.getElementById('closeSnippetBtn').addEventListener('click', closeSnippetModal);
    snippetModal.addEventListener('click', (e) => {
        if (e.target === snippetModal) closeSnippetModal();
    });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !snippetModal.classList.contains('hidden')) {
            closeSnippetModal();
        }
    });

    document.querySelectorAll('.snippet-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.snippet-tab').forEach((t) => {
                t.classList.remove('active', 'bg-white', 'text-zinc-950');
                t.classList.add('text-zinc-300');
            });
            tab.classList.add('active', 'bg-white', 'text-zinc-950');
            tab.classList.remove('text-zinc-300');
            state.snippetTab = tab.dataset.tab;
            refreshCodeModalPreview();
        });
    });

    let toastTimer = null;
    function showCopiedFeedback() {
        const toast = document.getElementById('toast');
        const lbl = document.getElementById('copyBtnLabel');
        toast.classList.remove('opacity-0', '-translate-y-2');
        toast.classList.add('opacity-100', 'translate-y-0');
        lbl.textContent = 'Copied!';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('opacity-100', 'translate-y-0');
            toast.classList.add('opacity-0', '-translate-y-2');
            lbl.textContent = 'Copy Snippet';
        }, 2000);
    }

    document.getElementById('copyCodeActionBtn').addEventListener('click', () => {
        const codeText = document.getElementById('codePreviewBox').textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(codeText).then(showCopiedFeedback).catch(() => {
                fallbackCopy(codeText);
            });
        } else {
            fallbackCopy(codeText);
        }
    });

    function fallbackCopy(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            showCopiedFeedback();
        } catch (_) {}
        document.body.removeChild(ta);
    }

    window.addEventListener('mousemove', (e) => {
        state.mouse.x = e.clientX;
        state.mouse.y = e.clientY;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length > 0) {
            state.mouse.x = e.touches[0].clientX;
            state.mouse.y = e.touches[0].clientY;
        }
    }, { passive: true });

    window.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length > 0) {
            state.mouse.x = e.touches[0].clientX;
            state.mouse.y = e.touches[0].clientY;
        }
    }, { passive: true });

    function animate(now) {
        const timeSec = (now || 0) * 0.001;
        const prevX = state.smoothMouse.x;
        const prevY = state.smoothMouse.y;

        state.smoothMouse.x += (state.mouse.x - state.smoothMouse.x) * 0.16;
        state.smoothMouse.y += (state.mouse.y - state.smoothMouse.y) * 0.16;

        state.velocity.x = state.smoothMouse.x - prevX;
        state.velocity.y = state.smoothMouse.y - prevY;

        if (state.needsRedraw) {
            drawBackgroundScene();
            gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        gl.uniform1i(uniforms.texture, 0);
        gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
        gl.uniform2f(uniforms.mouse, state.smoothMouse.x * dpr, state.smoothMouse.y * dpr);
        gl.uniform2f(uniforms.velocity, state.velocity.x * dpr, state.velocity.y * dpr);
        gl.uniform1f(uniforms.radius, state.radius * dpr);
        gl.uniform1f(uniforms.ior, state.ior);
        gl.uniform1f(uniforms.dispersion, state.dispersion);
        gl.uniform1f(uniforms.time, timeSec);
        gl.uniform1i(uniforms.lensType, state.lensType);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        requestAnimationFrame(animate);
    }

    handleResize();
    updateTelemetry();
    requestAnimationFrame(animate);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('load', initOptixStudio);
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        MATERIAL_PRESETS,
        LENS_NAMES,
        SCENE_IDS,
        getMaterialName,
        getPresetParams,
        clampOpticalParams,
        generateFragmentShaderCode,
        generateFullHtmlSnippet
    };
}
