const SC_ROAD_W = 8;
const SC_MAX_CROWD = 280;
const SC_GLOBAL_COLORS = ['ink', 'paper', 'crowd', 'crowd-deep', 'crowd-cheek', 'foe', 'foe-deep', 'foe-horn', 'foe-eye', 'eye', 'crown',
  'castle', 'castle-deep', 'castle-door', 'gate-good', 'gate-good-deep', 'gate-bad', 'gate-bad-deep', 'gate-frame', 'outline',
  'warn', 'warn-dark', 'steel', 'steel-dark', 'spark', 'glass', 'shadow', 'coin', 'font-num'];
const SC_THEME_COLORS = ['sky-top', 'sky-horizon', 'sky-glow', 'fog', 'ground', 'rail', 'lane', 'lane-edge', 'prop-a', 'prop-b', 'prop-c', 'prop-d',
  'key', 'sun', 'cloud', 'far', 'curb-a', 'curb-b', 'mark'];
const SC_GOOD_OPS = { '+': true, '*': true };
const SC_FIGURE = 0.62;
const SC_GATE_FADE_S = 0.32;
const SC_SHATTER_S = 0.24;
const SC_PANEL_W = 3.7, SC_PANEL_H = 2.5;
const SC_PAD_Z = 3.4;
const SC_CASTLE_Z = 9.5;
const SC_HIP = [0.1, 0.3];
const SC_SHOULDER = [0.2, 0.62];
// Light rig per theme: hemisphere, key and ambient intensities (kept near 1 in total so the orange crowd does not wash out), key direction, fog range, sun [yaw, elevation, size].
const SC_LIGHT = {
  city: { hemi: 0.42, key: 0.62, amb: 0.08, dir: [-4, 9, 7], fog: [40, 125], sun: [-24, 26, 16] },
  desert: { hemi: 0.4, key: 0.64, amb: 0.06, dir: [5, 6, 7], fog: [40, 125], sun: [20, 9, 30] },
  snow: { hemi: 0.4, key: 0.56, amb: 0.06, dir: [-4, 9, 6], fog: [34, 110], sun: [-30, 30, 14], snow: true },
  forest: { hemi: 0.42, key: 0.6, amb: 0.06, dir: [4, 9, 6], fog: [38, 120], sun: [28, 32, 15] },
  sea: { hemi: 0.42, key: 0.6, amb: 0.06, dir: [-5, 8, 7], fog: [44, 135], sun: [-18, 22, 17] },
};
// Dark mode: the same rig at dusk, a little dimmer, with the sun low over the horizon.
const SC_duskLight = l => ({ ...l, hemi: l.hemi * 0.9, key: l.key * 0.92, dir: [l.dir[0], l.dir[1] * 0.6, l.dir[2]], sun: [l.sun[0], Math.min(l.sun[1], 16), l.sun[2]] });
const SC_motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

let SC_support = null;
function SC_canUse3D() {
  if (SC_support !== null) return SC_support;
  SC_support = false;
  if (typeof THREE === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    SC_support = !!gl;
    if (gl && gl.getExtension('WEBGL_lose_context')) gl.getExtension('WEBGL_lose_context').loseContext();
  } catch (e) {
    SC_support = false;
  }
  return SC_support;
}

function SC_readColors() {
  const css = getComputedStyle(document.documentElement);
  const get = n => css.getPropertyValue('--' + n).trim();
  const colors = Object.fromEntries(SC_GLOBAL_COLORS.map(n => [n, get(n)]));
  colors.themes = Object.fromEntries(GateStage.THEMES.map(t => [t, Object.fromEntries(SC_THEME_COLORS.map(n => [n, get(t + '-' + n)]))]));
  colors.dusk = document.documentElement.getAttribute('data-theme') === 'dark';
  return colors;
}

function SC_canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function SC_rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SC_mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getStyle();
const SC_clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const SC_ease = t => t * t * (3 - 2 * t);
const SC_backOut = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

// Merges [geometry, colour] pairs into one indexed geometry with position, normal, uv and vertex colour.
function SC_merge(list) {
  let nv = 0, ni = 0;
  for (const [g] of list) {
    const n = g.attributes.position.count;
    nv += n;
    ni += g.index ? g.index.count : n;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  const c = new THREE.Color();
  let v = 0, k = 0;
  for (const [g, color, shade] of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, v * 3);
    nor.set(g.attributes.normal.array, v * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, v * 2);
    c.set(color);
    for (let i = 0; i < n; i++) {
      const s = shade ? shade(g.attributes.position.array[i * 3 + 1]) : 1;
      col[(v + i) * 3] = c.r * s;
      col[(v + i) * 3 + 1] = c.g * s;
      col[(v + i) * 3 + 2] = c.b * s;
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + v;
    else for (let i = 0; i < n; i++) idx[k++] = v + i;
    v += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// A tiny low-poly runner, feet at y = 0, facing -z: round head, short capsule body. Limbs are a separate instanced part.
function SC_runnerCore(colors, kind) {
  const foe = kind !== 'crowd';
  const body = foe ? colors.foe : colors.crowd;
  const eye = foe ? colors['foe-eye'] : colors.eye;
  const parts = [
    [new THREE.CapsuleGeometry(0.15, 0.2, 1, 5).translate(0, 0.46, 0), body],
    [new THREE.SphereGeometry(0.25, 8, 6).translate(0, 0.86, 0), body],
    [new THREE.OctahedronGeometry(0.045).scale(1, 1.3, 0.6).translate(-0.09, 0.89, -0.23), eye],
    [new THREE.OctahedronGeometry(0.045).scale(1, 1.3, 0.6).translate(0.09, 0.89, -0.23), eye],
  ];
  if (!foe) parts.push([new THREE.OctahedronGeometry(0.11).scale(1.6, 0.45, 1.6).translate(0, 1.1, 0.02), colors['crowd-deep']], [new THREE.BoxGeometry(0.17, 0.15, 0.03).translate(0, 0.47, 0.15), colors.glass]);
  else {
    parts.push(
      [new THREE.ConeGeometry(0.06, 0.24, 4).rotateZ(0.8).translate(-0.24, 1.03, 0), colors['foe-horn']],
      [new THREE.ConeGeometry(0.06, 0.24, 4).rotateZ(-0.8).translate(0.24, 1.03, 0), colors['foe-horn']],
      [new THREE.BoxGeometry(0.12, 0.03, 0.03).rotateZ(-0.5).translate(-0.09, 0.97, -0.22), colors.outline],
      [new THREE.BoxGeometry(0.12, 0.03, 0.03).rotateZ(0.5).translate(0.09, 0.97, -0.22), colors.outline],
    );
    if (kind === 'king') {
      const crown = [];
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2;
        crown.push([new THREE.ConeGeometry(0.06, 0.16, 4).translate(Math.sin(a) * 0.15, 1.2, Math.cos(a) * 0.15), colors.crown]);
      }
      parts.push([new THREE.CylinderGeometry(0.19, 0.17, 0.1, 10, 1, true).translate(0, 1.1, 0), colors.crown], ...crown,
        [new THREE.CylinderGeometry(0.3, 0.42, 0.55, 10, 1, true, -1.3, 2.6).translate(0, 0.42, 0.03), colors.crown]);
    }
  }
  return SC_merge(parts);
}

function SC_limb(colors) {
  const g = new THREE.CapsuleGeometry(0.06, 0.2, 1, 3).translate(0, -0.16, 0);
  return SC_merge([[g, colors.glass, y => (y < -0.22 ? 0.62 : 1)]]);
}

function SC_formation() {
  const ox = new Float32Array(SC_MAX_CROWD), oz = new Float32Array(SC_MAX_CROWD), rr = new Float32Array(SC_MAX_CROWD);
  for (let i = 0; i < SC_MAX_CROWD; i++) {
    const r = Math.sqrt(i + 0.5), a = i * 2.39996;
    ox[i] = r * Math.cos(a);
    oz[i] = r * Math.sin(a);
    rr[i] = r;
  }
  return { ox, oz, rr };
}

function SC_drawLabel(canvas, label, op, colors) {
  const x = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const good = SC_GOOD_OPS[op];
  const tint = good ? colors['gate-good'] : colors['gate-bad'];
  const deep = good ? colors['gate-good-deep'] : colors['gate-bad-deep'];
  x.clearRect(0, 0, W, H);
  x.lineCap = 'round';
  x.lineJoin = 'round';
  const cx = W / 2;
  for (let k = 0; k < 2; k++) {
    const y = good ? 74 - k * 26 : 48 + k * 26;
    const d = good ? 16 : -16;
    x.beginPath();
    x.moveTo(cx - 40, y + d);
    x.lineTo(cx, y - d);
    x.lineTo(cx + 40, y + d);
    x.lineWidth = 24;
    x.strokeStyle = colors.outline;
    x.stroke();
    x.lineWidth = 12;
    x.strokeStyle = colors.glass;
    x.stroke();
  }
  let size = 176;
  const font = s => `800 ${s}px ${colors['font-num']}`;
  x.font = font(size);
  while (x.measureText(label).width > W - 70 && size > 60) x.font = font(size -= 6);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const ty = 214;
  x.lineWidth = size * 0.22;
  x.strokeStyle = colors.outline;
  x.strokeText(label, cx, ty + 9);
  x.fillStyle = deep;
  x.fillText(label, cx, ty + 9);
  x.lineWidth = size * 0.17;
  x.strokeText(label, cx, ty);
  const grad = x.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0, colors.glass);
  grad.addColorStop(0.55, colors.glass);
  grad.addColorStop(1, SC_mix(colors.glass, tint, 0.35));
  x.fillStyle = grad;
  x.fillText(label, cx, ty);
}

const SC_PANEL_VERT = `
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SC_PANEL_FRAG = `
uniform sampler2D map;
uniform vec3 tint;
uniform vec3 glass;
uniform vec3 dark;
uniform float opacity;
uniform float uTime;
uniform float dissolve;
uniform float bad;
uniform float aspect;
varying vec2 vUv;
#include <fog_pars_fragment>
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  float d = box(p, vec2(aspect * 0.5, 0.5), 0.16);
  if (d > 0.0) discard;
  float e = -d;
  float glow = exp(-e * 10.0);
  float rim = smoothstep(0.03, 0.0, abs(e - 0.05));
  float band = fract((vUv.x * aspect + vUv.y * 0.7) * 0.42 - uTime * 0.3);
  float shimmer = smoothstep(0.09, 0.0, abs(band - 0.5));
  vec3 col = tint * (0.78 + 0.32 * vUv.y) + glass * (glow * 0.35 + rim * 0.8 + shimmer * 0.3);
  float a = mix(0.82, 0.66, vUv.y) + rim * 0.2;
  if (bad > 0.5 && vUv.y < 0.12 && e > 0.02) {
    float s = step(0.5, fract((vUv.x * aspect + vUv.y) * 5.0));
    col = mix(dark, glass, s * 0.9);
    a = 0.92;
  }
  vec4 L = texture2D(map, vUv);
  col = mix(col, L.rgb, L.a);
  a = max(a, L.a);
  if (dissolve > 0.0) {
    float n = hash(floor(vUv * vec2(40.0, 26.0)));
    if (n < dissolve) discard;
    col += glass * smoothstep(dissolve + 0.15, dissolve, n);
  }
  gl_FragColor = vec4(col, a * opacity);
  #include <fog_fragment>
}`;

const SC_POINT_VERT = `
attribute vec3 pcol;
attribute float psize;
attribute float palpha;
uniform float scale;
varying vec3 vCol;
varying float vAlpha;
void main() {
  vCol = pcol;
  vAlpha = palpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = psize * scale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const SC_POINT_FRAG = `
varying vec3 vCol;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.18, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol * (1.0 + 0.3 * (1.0 - d * 2.0)), a);
}`;

// Procedural textures, painted once per theme.
function SC_noise(ctx, w, h, amount, seed) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data, r = SC_rng(seed);
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function SC_roadCanvas(theme, t) {
  const W = 256, H = 512, c = SC_canvas(W, H), x = c.getContext('2d'), r = SC_rng(theme.length * 31 + 7);
  x.fillStyle = t.lane;
  x.fillRect(0, 0, W, H);
  if (theme === 'desert') {
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) {
      x.fillStyle = SC_mix(t.lane, r() < 0.5 ? t['lane-edge'] : t['prop-b'], 0.08 + r() * 0.12);
      x.fillRect(col * 64 + 2 + (row % 2) * 32, row * 64 + 2, 60, 60);
    }
  } else if (theme === 'sea') {
    for (let row = 0; row < 16; row++) {
      x.fillStyle = SC_mix(t.lane, t['prop-c'], 0.08 + r() * 0.18);
      x.fillRect(0, row * 32 + 2, W, 28);
      x.fillStyle = SC_mix(t.lane, t['prop-c'], 0.45);
      x.fillRect(22, row * 32 + 13, 5, 5);
      x.fillRect(W - 27, row * 32 + 13, 5, 5);
    }
  } else if (theme === 'forest') {
    for (let k = 0; k < 260; k++) {
      x.fillStyle = SC_mix(t.lane, r() < 0.5 ? t['lane-edge'] : t['prop-c'], 0.1 + r() * 0.18);
      x.beginPath();
      x.arc(r() * W, r() * H, 8 + r() * 10, 0, Math.PI * 2);
      x.fill();
    }
  } else {
    for (let k = 0; k < 18; k++) {
      x.fillStyle = SC_mix(t.lane, t['lane-edge'], 0.15 + r() * 0.2);
      x.fillRect(r() * W, r() * H, 20 + r() * 60, 3 + r() * 6);
    }
  }
  SC_noise(x, W, H, 14, 3);
  x.fillStyle = t.mark;
  x.fillRect(10, 0, 8, H);
  x.fillRect(W - 18, 0, 8, H);
  if (x.roundRect) { x.beginPath(); x.roundRect(W / 2 - 6, 40, 12, H / 2 - 80, 6); x.fill(); x.beginPath(); x.roundRect(W / 2 - 6, H / 2 + 40, 12, H / 2 - 80, 6); x.fill(); }
  else { x.fillRect(W / 2 - 6, 40, 12, H / 2 - 80); x.fillRect(W / 2 - 6, H / 2 + 40, 12, H / 2 - 80); }
  if (theme === 'snow') {
    for (const [x0, dir] of [[0, 1], [W, -1]]) {
      const g = x.createLinearGradient(x0, 0, x0 + dir * 40, 0);
      g.addColorStop(0, t['prop-b']);
      g.addColorStop(1, 'transparent');
      x.fillStyle = g;
      x.fillRect(Math.min(x0, x0 + dir * 40), 0, 40, H);
    }
  }
  return c;
}

function SC_groundCanvas(theme, t) {
  const W = 256, c = SC_canvas(W, W), x = c.getContext('2d'), r = SC_rng(theme.length * 17 + 3);
  x.fillStyle = t.ground;
  x.fillRect(0, 0, W, W);
  if (theme === 'desert') {
    x.lineWidth = 3;
    for (let k = 0; k < 14; k++) {
      x.strokeStyle = SC_mix(t.ground, k % 2 ? t['lane-edge'] : t['prop-b'], 0.18);
      x.beginPath();
      for (let i = 0; i <= 32; i++) { const px = i * 8, py = k * 18 + Math.sin(i * 0.4 + k) * 5; i ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke();
    }
  } else if (theme === 'city') {
    x.fillStyle = SC_mix(t.ground, t['prop-a'], 0.06);
    for (let k = 0; k < 40; k++) x.fillRect(r() * W, r() * W, 6, 6);
    x.fillStyle = SC_mix(t.ground, t.fog, 0.25);
    for (let k = 0; k < 90; k++) x.fillRect(r() * W, r() * W, 2, 5);
  } else {
    const tuft = theme === 'snow' ? SC_mix(t.ground, t['sky-horizon'], 0.25) : SC_mix(t.ground, t['prop-a'], 0.35);
    x.fillStyle = tuft;
    for (let k = 0; k < 160; k++) x.fillRect(r() * W, r() * W, 2, 4 + r() * 4);
    if (theme === 'forest') {
      x.fillStyle = t['prop-d'];
      for (let k = 0; k < 14; k++) x.fillRect(r() * W, r() * W, 4, 4);
    }
  }
  SC_noise(x, W, W, 12, 9);
  return c;
}

function SC_skyCanvas(t) {
  const c = SC_canvas(4, 256), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, t['sky-top']);
  g.addColorStop(0.3, t['sky-top']);
  g.addColorStop(0.46, t['sky-horizon']);
  g.addColorStop(0.5, t['sky-glow']);
  g.addColorStop(0.53, t.fog);
  g.addColorStop(1, t.fog);
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 256);
  return c;
}

// Far silhouettes around the horizon; both ends match so the strip wraps.
function SC_backdropCanvas(theme, t) {
  const W = 2048, H = 256, c = SC_canvas(W, H), x = c.getContext('2d'), r = SC_rng(theme.length * 5 + 1);
  const horizon = H * 0.7;
  const far = SC_mix(t.far, t.fog, 0.55), near = SC_mix(t.far, t.fog, 0.15);
  const ridge = (color, base, amps) => {
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(0, H);
    for (let i = 0; i <= 256; i++) {
      const a = i / 256 * Math.PI * 2;
      let y = base;
      amps.forEach(([amp, f, ph]) => { y -= amp * Math.sin(a * f + ph); });
      x.lineTo(i / 256 * W, y);
    }
    x.lineTo(W, H);
    x.fill();
  };
  if (theme === 'city') {
    for (const [color, hmax, wmin, top] of [[far, 120, 40, 0], [near, 80, 30, 1]]) {
      let px = 0;
      while (px < W) {
        const w = wmin + r() * 60, h = 25 + r() * hmax;
        x.fillStyle = color;
        x.fillRect(px, horizon - h, w, h + 2);
        if (top) {
          x.fillStyle = SC_mix(color, t['prop-d'], 0.4);
          for (let wy = horizon - h + 8; wy < horizon - 6; wy += 12) for (let wx = px + 6; wx < px + w - 8; wx += 12) if (r() < 0.5) x.fillRect(wx, wy, 5, 6);
        }
        px += w + 4 + r() * 10;
      }
    }
  } else if (theme === 'desert') {
    ridge(far, horizon - 10, [[10, 3, 0.4], [6, 7, 1.2]]);
    x.fillStyle = near;
    for (let k = 0; k < 6; k++) {
      const cx = (k + 0.3 + r() * 0.4) / 6 * W, w = 120 + r() * 140, h = 40 + r() * 50;
      x.beginPath();
      x.moveTo(cx - w / 2 - 30, horizon);
      x.lineTo(cx - w / 2, horizon - h);
      x.lineTo(cx + w / 2, horizon - h);
      x.lineTo(cx + w / 2 + 30, horizon);
      x.fill();
    }
  } else if (theme === 'snow' || theme === 'forest') {
    const peaks = theme === 'snow' ? 11 : 0;
    if (peaks) for (const [color, hmax] of [[far, 140], [near, 95]]) {
      for (let k = 0; k < peaks; k++) {
        const cx = (k + r()) / peaks * W, h = 50 + r() * hmax, w = h * (1.4 + r() * 0.6);
        x.fillStyle = color;
        x.beginPath();
        x.moveTo(cx - w, horizon + 2);
        x.lineTo(cx, horizon - h);
        x.lineTo(cx + w, horizon + 2);
        x.fill();
        x.fillStyle = SC_mix(t['prop-b'], t.fog, color === far ? 0.4 : 0.05);
        x.beginPath();
        x.moveTo(cx - w * 0.3, horizon - h * 0.7);
        x.lineTo(cx, horizon - h);
        x.lineTo(cx + w * 0.3, horizon - h * 0.7);
        x.lineTo(cx + w * 0.1, horizon - h * 0.62);
        x.lineTo(cx - w * 0.12, horizon - h * 0.68);
        x.fill();
      }
    } else {
      ridge(far, horizon - 30, [[26, 2, 0.2], [14, 5, 1.1]]);
      ridge(near, horizon - 8, [[16, 3, 2.0], [9, 7, 0.4]]);
      x.fillStyle = near;
      for (let k = 0; k < 220; k++) {
        const px = r() * W, a = px / W * Math.PI * 2, y = horizon - 8 - 16 * Math.sin(a * 3 + 2) - 9 * Math.sin(a * 7 + 0.4);
        x.beginPath();
        x.arc(px, y, 6 + r() * 9, 0, Math.PI * 2);
        x.fill();
      }
    }
  } else {
    x.fillStyle = near;
    for (let k = 0; k < 5; k++) {
      const cx = (k + r()) / 5 * W, w = 60 + r() * 120, h = 10 + r() * 22;
      x.beginPath();
      x.ellipse(cx, horizon, w, h, 0, Math.PI, 0);
      x.fill();
    }
  }
  const g = x.createLinearGradient(0, horizon - 4, 0, H);
  g.addColorStop(0, t.fog);
  g.addColorStop(1, t.fog);
  x.fillStyle = g;
  x.fillRect(0, horizon, W, H - horizon);
  return c;
}

function SC_cloudCanvas() {
  const c = SC_canvas(256, 128), x = c.getContext('2d'), r = SC_rng(11);
  for (let k = 0; k < 9; k++) {
    const cx = 40 + r() * 176, cy = 64 + (r() - 0.3) * 30, rad = 22 + r() * 30;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, rad, 0, Math.PI * 2);
    x.fill();
  }
  return c;
}

function SC_glowCanvas() {
  const c = SC_canvas(128, 128), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,1)');
  g.addColorStop(0.26, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return c;
}

function SC_blobCanvas() {
  const c = SC_canvas(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
}

function SC_stripCanvas(colors) {
  const W = 128, H = 128, c = SC_canvas(W, H), x = c.getContext('2d');
  x.fillStyle = colors['warn-dark'];
  x.fillRect(0, 0, W, H);
  x.save();
  x.beginPath();
  x.rect(0, 0, 14, H);
  x.rect(W - 14, 0, 14, H);
  x.clip();
  x.fillStyle = colors.warn;
  for (let k = -4; k < 12; k++) {
    x.beginPath();
    x.moveTo(0, k * 20);
    x.lineTo(W, k * 20 + W);
    x.lineTo(W, k * 20 + W + 10);
    x.lineTo(0, k * 20 + 10);
    x.fill();
  }
  x.restore();
  x.fillStyle = SC_mix(colors['warn-dark'], colors.outline, 0.6);
  x.fillRect(16, 58, W - 32, 12);
  SC_noise(x, W, H, 10, 5);
  return c;
}

function SC_checkerCanvas(colors) {
  const c = SC_canvas(256, 32), x = c.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
    x.fillStyle = (i + j) % 2 ? colors.outline : colors.glass;
    x.fillRect(i * 16, j * 16, 16, 16);
  }
  return c;
}

function SC_saw(colors) {
  const sh = new THREE.Shape(), T = 12;
  for (let k = 0; k < T; k++) {
    const a0 = k / T * Math.PI * 2, a1 = (k + 0.55) / T * Math.PI * 2;
    const p = [[0.42, a0], [0.58, a0 + 0.06], [0.44, a1]];
    p.forEach(([rad, a], i) => (k === 0 && i === 0 ? sh.moveTo : sh.lineTo).call(sh, Math.cos(a) * rad, Math.sin(a) * rad));
  }
  const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.03);
  return SC_merge([
    [blade, colors.steel],
    [new THREE.CylinderGeometry(0.3, 0.3, 0.09, 14).rotateX(Math.PI / 2), colors['steel-dark']],
    [new THREE.CylinderGeometry(0.12, 0.12, 0.14, 8).rotateX(Math.PI / 2), colors['gate-bad']],
  ]);
}

function SC_castle(colors) {
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const parts = [
    [box(9.6, 2.9, 1.2, 0, 1.45, 0), colors.castle, y => (y < 0.6 ? 0.85 : 1)],
    [box(2.6, 2.1, 0.3, 0, 1.05, -0.5), colors['castle-door']],
    [new THREE.CylinderGeometry(1.3, 1.3, 0.3, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, 2.1, -0.5), colors['castle-door']],
  ];
  for (let k = 0; k < 9; k++) parts.push([box(0.55, 0.5, 1.25, -4.4 + k * 1.1, 3.15, 0), colors.castle]);
  for (const s of [-1, 1]) {
    parts.push(
      [new THREE.CylinderGeometry(1.15, 1.25, 4.6, 12).translate(s * 5.3, 2.3, 0), colors.castle, y => (y < 0.6 ? 0.85 : 1)],
      [new THREE.ConeGeometry(1.45, 2.0, 12).translate(s * 5.3, 5.6, 0), colors.foe],
      [new THREE.CylinderGeometry(0.04, 0.04, 1.1, 4).translate(s * 5.3, 7.1, 0), colors['steel-dark']],
      [box(0.7, 0.42, 0.04, s * 5.3 + 0.36, 7.4, 0), colors['foe-eye']],
    );
    for (let k = 0; k < 3; k++) parts.push([box(0.32, 0.5, 0.06, s * 5.3 + (k - 1) * 0.5, 3.3, -1.2), colors['castle-door']]);
    parts.push([box(12, 2.3, 1.0, s * 12.4, 1.15, 0.2), colors['castle-deep']]);
    for (let k = 0; k < 9; k++) parts.push([box(0.6, 0.45, 1.05, s * (7 + k * 1.3), 2.5, 0.2), colors['castle-deep']]);
    parts.push([new THREE.CylinderGeometry(0.9, 1.0, 3.4, 10).translate(s * 18.6, 1.7, 0.2), colors.castle],
      [new THREE.ConeGeometry(1.15, 1.6, 10).translate(s * 18.6, 4.2, 0.2), colors.foe]);
  }
  return SC_merge(parts);
}

// Roadside kinds per theme: each repeats every `gap` units on both sides, recycled around the camera.
function SC_themeKinds(theme, t, tex) {
  const lam = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const cap = (r, l, y, c, s) => [new THREE.CapsuleGeometry(r, l, 1, 6).translate(0, y, 0), c, s];
  const ico = (r, x, y, z, c, d = 1) => [new THREE.IcosahedronGeometry(r, d).translate(x, y, z), c];
  const curbGeo = SC_merge([[new THREE.CapsuleGeometry(0.2, 1.5, 1, 6).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, 0.12, 0), t.mark]]);
  const postGeo = SC_merge([[new THREE.CylinderGeometry(0.07, 0.07, 0.8, 5).translate(0, 0.4, 0), t.rail], [new THREE.SphereGeometry(0.11, 5, 3).translate(0, 0.84, 0), t.rail]]);
  const kinds = [
    { parts: [{ geo: curbGeo, mat: lam() }], gap: 2, slots: 74, fixed: SC_ROAD_W / 2 + 0.12, alt: [t['curb-a'], t['curb-b']], jitter: 0 },
    { parts: [{ geo: postGeo, mat: lam() }], gap: 3, slots: 50, fixed: SC_ROAD_W / 2 + 0.42, jitter: 0 },
  ];
  if (theme === 'city') {
    kinds.push({
      parts: [
        { geo: SC_merge([[new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), t.mark]]), mat: new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.windows }) },
        { geo: SC_merge([[new THREE.BoxGeometry(1.06, 0.05, 1.06).translate(0, 1.0, 0), t['lane-edge']]]), mat: lam() },
      ],
      gap: 8, slots: 18, x: [8, 26], size: [3.5, 6], tall: [3, 9], palette: [t['prop-a'], t['prop-b'], t['prop-c'], t['lane-edge']],
    }, {
      parts: [{ geo: SC_merge([ico(0.8, 0, 1.15, 0, SC_mix(t.ground, t['sky-top'], 0.12)), [new THREE.CylinderGeometry(0.6, 0.5, 0.55, 10).translate(0, 0.27, 0), t['lane-edge']]]), mat: lam({ flatShading: true }) }],
      gap: 6, slots: 24, x: [2.2, 5], size: [0.8, 1.2], vary: 0.2,
    });
  } else if (theme === 'desert') {
    const a = t['prop-a'];
    kinds.push({
      parts: [{ geo: SC_merge([
        cap(0.26, 1.9, 1.2, a),
        [new THREE.CapsuleGeometry(0.14, 0.4, 1, 6).rotateZ(Math.PI / 2).translate(0.4, 1.05, 0), a],
        [new THREE.CapsuleGeometry(0.14, 0.5, 1, 6).translate(0.62, 1.42, 0), a],
        [new THREE.CapsuleGeometry(0.13, 0.32, 1, 6).rotateZ(Math.PI / 2).translate(-0.36, 1.4, 0), a],
        [new THREE.CapsuleGeometry(0.12, 0.42, 1, 6).translate(-0.53, 1.72, 0), a],
        [new THREE.SphereGeometry(0.11, 6, 4).translate(0, 2.42, 0), t['prop-d']],
      ]), mat: lam() }],
      gap: 7, slots: 20, x: [3, 22], size: [0.9, 1.7], vary: 0.15,
    }, {
      parts: [{ geo: SC_merge([
        [new THREE.DodecahedronGeometry(1, 0).scale(1.2, 0.7, 0.9).translate(0, 0.35, 0), t['prop-b']],
        [new THREE.DodecahedronGeometry(0.6, 0).scale(1, 0.8, 1).translate(0.5, 1.0, 0.1), SC_mix(t['prop-b'], t['lane-edge'], 0.3)],
      ]), mat: lam({ flatShading: true }) }],
      gap: 10, slots: 15, x: [4, 28], size: [0.6, 2.4], vary: 0.2,
    }, {
      parts: [{ geo: SC_merge([[new THREE.IcosahedronGeometry(0.5, 0).scale(1.2, 0.6, 1.2).translate(0, 0.25, 0), t['prop-c']]]), mat: lam({ flatShading: true }) }],
      gap: 4, slots: 36, x: [1.4, 14], size: [0.6, 1.2], vary: 0.25,
    });
  } else if (theme === 'snow') {
    const a = t['prop-a'], w = t['prop-b'];
    const cone = (r, h, y, c) => [new THREE.ConeGeometry(r, h, 8).translate(0, y, 0), c];
    kinds.push({
      parts: [{ geo: SC_merge([
        [new THREE.CylinderGeometry(0.12, 0.16, 0.6, 6).translate(0, 0.3, 0), t['prop-c']],
        cone(1.0, 1.3, 1.15, a), cone(0.55, 0.62, 1.52, w),
        cone(0.78, 1.1, 1.85, a), cone(0.43, 0.52, 2.15, w),
        cone(0.55, 0.95, 2.5, a), cone(0.33, 0.5, 2.75, w),
      ]), mat: lam({ flatShading: true }) }],
      gap: 4, slots: 36, x: [2.5, 26], size: [1.0, 2.2], vary: 0.15,
    }, {
      parts: [{ geo: SC_merge([[new THREE.SphereGeometry(1, 9, 5).scale(1.5, 0.4, 1).translate(0, 0, 0), w]]), mat: lam() }],
      gap: 7, slots: 20, x: [1.6, 18], size: [0.7, 1.6],
    });
  } else if (theme === 'forest') {
    const a = t['prop-a'], b = t['prop-b'], c = t['prop-c'];
    kinds.push({
      parts: [{ geo: SC_merge([cap(0.15, 1.0, 0.62, c), ico(0.95, 0, 2.0, 0, a), ico(0.65, 0.55, 1.65, 0.2, b), ico(0.6, -0.45, 2.45, -0.1, a)]), mat: lam({ flatShading: true }) }],
      gap: 5, slots: 28, x: [3, 24], size: [1, 2.0], vary: 0.18,
    }, {
      parts: [{ geo: SC_merge([ico(0.6, 0, 0.3, 0, b), ico(0.45, 0.5, 0.25, 0.1, a), [new THREE.SphereGeometry(0.09, 5, 3).translate(0.2, 0.75, -0.3), t['prop-d']], [new THREE.SphereGeometry(0.09, 5, 3).translate(-0.3, 0.6, -0.4), t['lane-edge']]]), mat: lam({ flatShading: true }) }],
      gap: 3.5, slots: 40, x: [1.2, 12], size: [0.6, 1.1], vary: 0.2,
    }, {
      parts: [{ geo: SC_merge([[new THREE.CylinderGeometry(0.07, 0.09, 0.3, 6).translate(0, 0.15, 0), t['lane-edge']], [new THREE.SphereGeometry(0.22, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.28, 0), t['prop-d']]]), mat: lam() }],
      gap: 4.5, slots: 30, x: [1.0, 6], size: [0.8, 1.4],
    });
  } else {
    const red = t['prop-a'], white = t['prop-b'];
    kinds.push({
      parts: [{ geo: SC_merge([
        [new THREE.CylinderGeometry(0.34, 0.44, 0.5, 10).translate(0, 0.05, 0), red],
        [new THREE.CylinderGeometry(0.2, 0.3, 0.5, 10).translate(0, 0.55, 0), white],
        [new THREE.SphereGeometry(0.16, 8, 5).translate(0, 0.9, 0), red],
      ]), mat: lam() }],
      gap: 7, slots: 20, x: [3, 14], size: [0.9, 1.2], bob: 0.14,
    }, {
      parts: [{ geo: SC_merge([
        [new THREE.BoxGeometry(1.1, 0.45, 3).translate(0, 0.15, 0), t['prop-c']],
        [new THREE.CylinderGeometry(0.05, 0.05, 2.7, 5).translate(0, 1.6, 0), t['prop-c']],
        [new THREE.ConeGeometry(0.9, 2.3, 3).scale(0.12, 1, 1).translate(0, 1.75, -0.4), white],
      ]), mat: lam({ flatShading: true }) }],
      gap: 14, slots: 10, x: [12, 40], size: [1.2, 2], bob: 0.2,
    }, {
      parts: [{ geo: SC_merge([[new THREE.CapsuleGeometry(0.45, 3.2, 2, 8).translate(0, -1.9, 0), t['lane-edge'], y => (y < -2.6 ? 0.8 : 1)]]), mat: lam() }],
      gap: 14, slots: 10, fixed: SC_ROAD_W / 2 + 0.3, jitter: 0,
    }, {
      parts: [{ geo: SC_merge([
        [new THREE.CapsuleGeometry(0.32, 9, 2, 8).translate(0, 3.6, 0), white],
        [new THREE.BoxGeometry(0.9, 0.35, 0.9).translate(0, 7.4, 0), red],
        [new THREE.CylinderGeometry(0.03, 0.03, 7.9, 4).rotateX(0.95).translate(0, 4.3, -3.2), white],
        [new THREE.CylinderGeometry(0.03, 0.03, 7.9, 4).rotateX(-0.95).translate(0, 4.3, 3.2), white],
      ]), mat: lam() }],
      gap: 46, slots: 4, fixed: SC_ROAD_W / 2 + 0.85, jitter: 0,
    });
  }
  return kinds;
}

function SC_windowsCanvas(t) {
  const c = SC_canvas(64, 128), x = c.getContext('2d'), r = SC_rng(21);
  x.fillStyle = t['lane-edge'];
  x.fillRect(0, 0, 64, 128);
  for (let row = 0; row < 10; row++) for (let col = 0; col < 4; col++) {
    x.fillStyle = r() < 0.75 ? SC_mix(t['prop-d'], t['sky-top'], 0.35 + r() * 0.2) : SC_mix(t['prop-d'], t['sky-glow'], 0.5);
    x.fillRect(5 + col * 15, 6 + row * 12, 9, 8);
  }
  return c;
}

function SC_createWorld(canvas, overlay, colors, opts = {}) {
  const hero = opts.hero || null;
  const C = v => new THREE.Color(v);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 230);
  let view = SC_viewFor(0.5);
  const owned = [];
  const own = x => { owned.push(x); return x; };
  const rnd = SC_rng(77);
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const limbObj = new THREE.Object3D();
  limbObj.rotation.order = 'ZXY';
  const out = new THREE.Matrix4();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const v3 = new THREE.Vector3();
  const tmpC = new THREE.Color();
  const WHITE = C(colors.glass);
  let quality = 'high';
  let width = 1, height = 1, time = 0;

  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(160, 24, 16)), own(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false })));
  sky.renderOrder = -3;
  scene.add(sky);
  scene.fog = new THREE.Fog(0, 40, 120);
  const hemi = new THREE.HemisphereLight(WHITE, WHITE, 0.4);
  const ambient = new THREE.AmbientLight(WHITE, 0.06);
  const keyLight = new THREE.DirectionalLight(WHITE, 0.6);
  scene.add(hemi, ambient, keyLight);

  const glowTex = own(new THREE.CanvasTexture(SC_glowCanvas()));
  const sun = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1)), own(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));
  sun.renderOrder = -2;
  scene.add(sun);
  const CLOUDS = 12;
  const cloudTex = own(new THREE.CanvasTexture(SC_cloudCanvas()));
  const clouds = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1)), own(new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.92 })), CLOUDS);
  clouds.renderOrder = -2;
  clouds.frustumCulled = false;
  scene.add(clouds);
  const cloudAt = Array.from({ length: CLOUDS }, (_, k) => ({ a: (k / CLOUDS - 0.5) * 2.6 + (rnd() - 0.5) * 0.2, h: 16 + rnd() * 26, d: 110 + rnd() * 30, s: 22 + rnd() * 20, drift: 0.004 + rnd() * 0.004 }));
  const backdrop = new THREE.Mesh(own(new THREE.CylinderGeometry(140, 140, 46, 64, 1, true).translate(0, 16, 0)), own(new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false })));
  backdrop.renderOrder = -2;
  scene.add(backdrop);

  const groundMat = own(new THREE.MeshLambertMaterial());
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(420, 420)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  scene.add(ground);

  // Runners: one InstancedMesh for the body (head, eyes, details in vertex colours) and one for the four limbs, per group.
  const limbGeo = own(SC_limb(colors));
  const limbMat = own(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true }));
  const blobTex = own(new THREE.CanvasTexture(SC_blobCanvas()));
  const shadowMesh = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    own(new THREE.MeshBasicMaterial({ map: blobTex, color: C(colors.shadow), transparent: true, opacity: 0.34, depthWrite: false })), SC_MAX_CROWD * 2 + 1);
  shadowMesh.renderOrder = 1;
  shadowMesh.frustumCulled = false;
  shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < SC_MAX_CROWD * 2 + 1; i++) shadowMesh.setMatrixAt(i, ZERO);
  scene.add(shadowMesh);
  const form = SC_formation();

  const makeGroup = (kind, n, shadowBase) => {
    const core = new THREE.InstancedMesh(own(SC_runnerCore(colors, kind)), own(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: kind === 'king' ? THREE.DoubleSide : THREE.FrontSide })), n);
    const limbs = new THREE.InstancedMesh(limbGeo, limbMat, n * 4);
    const foe = kind !== 'crowd';
    const body = C(foe ? colors.foe : colors.crowd), deep = C(foe ? colors['foe-deep'] : colors['crowd-deep']);
    for (let i = 0; i < n; i++) {
      core.setColorAt(i, WHITE);
      core.setMatrixAt(i, ZERO);
      for (let k = 0; k < 4; k++) { limbs.setColorAt(i * 4 + k, k < 2 ? body : deep); limbs.setMatrixAt(i * 4 + k, ZERO); }
    }
    for (const m of [core, limbs]) {
      m.renderOrder = 2;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      scene.add(m);
    }
    const r = SC_rng(foe ? 99 : 5);
    const g = {
      core, limbs, foe, n, shadowBase, spacing: 0.4, ready: false, top: 0,
      alive: new Uint8Array(n), born: new Float32Array(n), dieAt: new Float32Array(n).fill(-1),
      px: new Float32Array(n), pz: new Float32Array(n), py: new Float32Array(n), fx: new Float32Array(n), fz: new Float32Array(n),
      phase: new Float32Array(n), stride: new Float32Array(n), size: new Float32Array(n),
      rippleAt: -9, hitAt: -9, puffColor: foe ? C(colors.foe) : C(colors.crowd),
    };
    for (let i = 0; i < n; i++) { g.phase[i] = r() * Math.PI * 2; g.stride[i] = 0.9 + r() * 0.2; g.size[i] = 0.93 + r() * 0.14; }
    return g;
  };
  const crowd = makeGroup('crowd', SC_MAX_CROWD, 0);
  const foe = makeGroup('foe', SC_MAX_CROWD, SC_MAX_CROWD);
  const king = makeGroup('king', 1, SC_MAX_CROWD * 2);

  // Particle pools: flat bits (glass shards, confetti) as one InstancedMesh, soft puffs and sparks as one Points.
  const BITS = 300, PUFFS = 420;
  const bitsMesh = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1)), own(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), BITS);
  for (let i = 0; i < BITS; i++) bitsMesh.setColorAt(i, WHITE);
  bitsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bitsMesh.frustumCulled = false;
  bitsMesh.count = 0;
  bitsMesh.renderOrder = 3;
  scene.add(bitsMesh);
  const F = n => new Float32Array(n);
  const B = { n: 0, cap: BITS, px: F(BITS), py: F(BITS), pz: F(BITS), vx: F(BITS), vy: F(BITS), vz: F(BITS), rx: F(BITS), ry: F(BITS), sx: F(BITS), sy: F(BITS), w: F(BITS), h: F(BITS), life: F(BITS), max: F(BITS), grav: F(BITS), col: F(BITS * 3) };
  const P = { n: 0, cap: PUFFS, vx: F(PUFFS), vy: F(PUFFS), vz: F(PUFFS), life: F(PUFFS), max: F(PUFFS), s0: F(PUFFS), s1: F(PUFFS), grav: F(PUFFS), a0: F(PUFFS) };
  const puffGeo = own(new THREE.BufferGeometry());
  const pPos = F(PUFFS * 3), pCol = F(PUFFS * 3), pSize = F(PUFFS), pAlpha = F(PUFFS);
  puffGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  puffGeo.setAttribute('pcol', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  puffGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
  puffGeo.setAttribute('palpha', new THREE.BufferAttribute(pAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  puffGeo.setDrawRange(0, 0);
  const puffMat = own(new THREE.ShaderMaterial({ uniforms: { scale: { value: 400 } }, vertexShader: SC_POINT_VERT, fragmentShader: SC_POINT_FRAG, transparent: true, depthWrite: false }));
  const puffs = new THREE.Points(puffGeo, puffMat);
  puffs.frustumCulled = false;
  puffs.renderOrder = 4;
  scene.add(puffs);

  function emitBit(x, y, z, vx, vy, vz, w, h, life, grav, color) {
    if (B.n >= B.cap) return;
    const i = B.n++;
    B.px[i] = x; B.py[i] = y; B.pz[i] = z; B.vx[i] = vx; B.vy[i] = vy; B.vz[i] = vz;
    B.rx[i] = rnd() * 6; B.ry[i] = rnd() * 6; B.sx[i] = (rnd() - 0.5) * 16; B.sy[i] = (rnd() - 0.5) * 16;
    B.w[i] = w; B.h[i] = h; B.life[i] = 0; B.max[i] = life; B.grav[i] = grav;
    B.col[i * 3] = color.r; B.col[i * 3 + 1] = color.g; B.col[i * 3 + 2] = color.b;
  }
  function emitPuff(x, y, z, vx, vy, vz, s0, s1, life, grav, a0, color) {
    if (P.n >= P.cap) return;
    const i = P.n++;
    pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
    P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.life[i] = 0; P.max[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.grav[i] = grav; P.a0[i] = a0;
    pCol[i * 3] = color.r; pCol[i * 3 + 1] = color.g; pCol[i * 3 + 2] = color.b;
  }
  const puffAt = (x, y, z, color, n, spread, size) => {
    for (let k = 0; k < n; k++) emitPuff(x + (rnd() - 0.5) * spread, y + rnd() * 0.25, z + (rnd() - 0.5) * spread,
      (rnd() - 0.5) * 1.4, 0.5 + rnd() * 1.0, (rnd() - 0.5) * 1.4, size * (0.6 + rnd() * 0.5), size * 2.0, 0.4 + rnd() * 0.25, -0.5, 0.75, color);
  };
  const SPARK = C(colors.spark), WARN = C(colors.warn);
  const sparksAt = (x, y, z, n) => {
    for (let k = 0; k < n; k++) emitPuff(x + (rnd() - 0.5) * 0.4, y, z + (rnd() - 0.5) * 0.4,
      (rnd() - 0.5) * 6, 2 + rnd() * 4, (rnd() - 0.5) * 6, 0.16, 0.02, 0.3 + rnd() * 0.2, 12, 1, k % 3 ? SPARK : WARN);
  };
  const CONFETTI = ['crowd', 'gate-good', 'gate-bad', 'coin', 'foe', 'glass'].map(n => C(colors[n]));
  const confettiAt = (x, y, z, n, spread) => {
    for (let k = 0; k < n; k++) emitBit(x + (rnd() - 0.5) * spread, y, z + (rnd() - 0.5) * spread * 0.6, (rnd() - 0.5) * 4, 5 + rnd() * 5, (rnd() - 0.5) * 3,
      0.24, 0.14, 1.4 + rnd() * 0.6, 7, CONFETTI[k % CONFETTI.length]);
  };

  function updateParticles(dt) {
    let i = 0;
    while (i < B.n) {
      B.life[i] += dt;
      if (B.life[i] >= B.max[i]) {
        const j = --B.n;
        for (const k of ['px', 'py', 'pz', 'vx', 'vy', 'vz', 'rx', 'ry', 'sx', 'sy', 'w', 'h', 'life', 'max', 'grav']) B[k][i] = B[k][j];
        B.col[i * 3] = B.col[j * 3]; B.col[i * 3 + 1] = B.col[j * 3 + 1]; B.col[i * 3 + 2] = B.col[j * 3 + 2];
        continue;
      }
      B.vy[i] -= B.grav[i] * dt;
      const drag = Math.max(0, 1 - dt * 1.2);
      B.vx[i] *= drag; B.vz[i] *= drag;
      B.px[i] += B.vx[i] * dt; B.py[i] += B.vy[i] * dt; B.pz[i] += B.vz[i] * dt;
      if (B.py[i] < 0.02) { B.py[i] = 0.02; B.vy[i] = 0; B.vx[i] *= 0.8; B.vz[i] *= 0.8; }
      B.rx[i] += B.sx[i] * dt; B.ry[i] += B.sy[i] * dt;
      const fade = Math.min(1, (B.max[i] - B.life[i]) * 4);
      dummy.position.set(B.px[i], B.py[i], B.pz[i]);
      dummy.rotation.set(B.rx[i], B.ry[i], 0);
      dummy.scale.set(B.w[i] * fade, B.h[i] * fade, 1);
      dummy.updateMatrix();
      bitsMesh.setMatrixAt(i, dummy.matrix);
      bitsMesh.instanceColor.array[i * 3] = B.col[i * 3];
      bitsMesh.instanceColor.array[i * 3 + 1] = B.col[i * 3 + 1];
      bitsMesh.instanceColor.array[i * 3 + 2] = B.col[i * 3 + 2];
      i++;
    }
    bitsMesh.count = B.n;
    bitsMesh.instanceMatrix.needsUpdate = true;
    bitsMesh.instanceColor.needsUpdate = true;
    i = 0;
    while (i < P.n) {
      P.life[i] += dt;
      if (P.life[i] >= P.max[i]) {
        const j = --P.n;
        for (const k of ['vx', 'vy', 'vz', 'life', 'max', 's0', 's1', 'grav', 'a0']) P[k][i] = P[k][j];
        for (let c = 0; c < 3; c++) { pPos[i * 3 + c] = pPos[j * 3 + c]; pCol[i * 3 + c] = pCol[j * 3 + c]; }
        continue;
      }
      P.vy[i] -= P.grav[i] * dt;
      const drag = Math.max(0, 1 - dt * 2);
      P.vx[i] *= drag; P.vz[i] *= drag;
      pPos[i * 3] += P.vx[i] * dt; pPos[i * 3 + 1] += P.vy[i] * dt; pPos[i * 3 + 2] += P.vz[i] * dt;
      const t = P.life[i] / P.max[i];
      pSize[i] = P.s0[i] + (P.s1[i] - P.s0[i]) * t;
      pAlpha[i] = P.a0[i] * (1 - t) * (1 - t);
      i++;
    }
    puffGeo.setDrawRange(0, P.n);
    for (const k of ['position', 'pcol', 'psize', 'palpha']) puffGeo.attributes[k].needsUpdate = true;
  }

  // Gate and hazard parts shared by every stage.
  const postGeo = own(new THREE.CapsuleGeometry(0.2, 2.9, 1, 7).translate(0, 1.65, 0));
  const footGeo = own(new THREE.CylinderGeometry(0.36, 0.46, 0.26, 8).translate(0, 0.13, 0));
  const headerGeo = own(new THREE.CapsuleGeometry(0.26, SC_ROAD_W / 2 - 0.5, 2, 8).rotateZ(Math.PI / 2));
  const capGeo = own(new THREE.SphereGeometry(0.3, 8, 6));
  const panelGeo = own(new THREE.PlaneGeometry(SC_PANEL_W, SC_PANEL_H));
  const frameMat = own(new THREE.MeshLambertMaterial({ color: C(colors['gate-frame']) }));
  const glowMat = own(new THREE.MeshBasicMaterial({ color: WHITE }));
  const sawGeo = own(SC_saw(colors));
  const sawMat = own(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  const spikeGeo = own(new THREE.ConeGeometry(0.13, 0.42, 6).translate(0, 0.21, 0));
  const spikeMat = own(new THREE.MeshLambertMaterial({ color: C(colors.steel), flatShading: true }));
  const stripTex = own(new THREE.CanvasTexture(SC_stripCanvas(colors)));
  stripTex.wrapS = stripTex.wrapT = THREE.RepeatWrapping;
  stripTex.anisotropy = maxAniso;
  const stripMat = own(new THREE.MeshLambertMaterial({ map: stripTex }));
  const uTime = { value: 0 };
  const shared = new Set([postGeo, footGeo, headerGeo, capGeo, panelGeo, frameMat, glowMat, sawGeo, sawMat, spikeGeo, spikeMat, stripMat]);

  // Start and finish arches, the arena pad and the castle with its banners.
  const checkerTex = own(new THREE.CanvasTexture(SC_checkerCanvas(colors)));
  checkerTex.wrapS = THREE.RepeatWrapping;
  checkerTex.repeat.set(2, 1);
  const arches = new THREE.InstancedMesh(own(new THREE.CapsuleGeometry(0.34, 4.4, 3, 10).translate(0, 2.55, 0)), frameMat, 2);
  const archBeams = new THREE.InstancedMesh(own(new THREE.BoxGeometry(SC_ROAD_W + 2.2, 0.9, 0.5)), own(new THREE.MeshLambertMaterial({ map: checkerTex })), 1);
  arches.frustumCulled = archBeams.frustumCulled = false;
  scene.add(arches, archBeams);
  const padTopCanvas = SC_canvas(256, 256);
  {
    const x = padTopCanvas.getContext('2d');
    for (let k = 6; k > 0; k--) {
      x.fillStyle = k % 2 ? colors.castle : colors['castle-deep'];
      x.beginPath();
      x.arc(128, 128, k * 21, 0, Math.PI * 2);
      x.fill();
    }
  }
  const padMatSide = own(new THREE.MeshLambertMaterial({ color: C(colors['castle-deep']) }));
  const padMatTop = own(new THREE.MeshLambertMaterial({ map: own(new THREE.CanvasTexture(padTopCanvas)) }));
  const pad = new THREE.Mesh(own(new THREE.CylinderGeometry(3.9, 4.1, 0.16, 40).translate(0, 0.08, 0)), [padMatSide, padMatTop, padMatSide]);
  const ring = new THREE.Mesh(own(new THREE.TorusGeometry(3.95, 0.08, 6, 48).rotateX(Math.PI / 2).translate(0, 0.17, 0)), own(new THREE.MeshBasicMaterial({ color: C(colors.foe) })));
  const castle = new THREE.Mesh(own(SC_castle(colors)), own(new THREE.MeshLambertMaterial({ vertexColors: true })));
  const POLES = 6;
  const poles = new THREE.InstancedMesh(own(new THREE.CapsuleGeometry(0.06, 2.6, 2, 5).translate(0, 1.4, 0)), frameMat, POLES);
  const flags = new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1.0, 0.6).translate(0.5, 0, 0)), own(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, color: C(colors.foe) })), POLES);
  poles.frustumCulled = flags.frustumCulled = false;
  scene.add(pad, ring, castle, poles, flags);
  const flagColors = [colors.foe, colors['foe-eye'], colors['gate-bad']];
  for (let k = 0; k < POLES; k++) flags.setColorAt(k, C(flagColors[k % 3]));

  const labels = new Map();
  const labelTexture = (label, op) => {
    if (labels.has(label)) return labels.get(label);
    const c = SC_canvas(512, 320);
    SC_drawLabel(c, label, op, colors);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = maxAniso;
    labels.set(label, { tex, op });
    return labels.get(label);
  };
  const redrawLabels = () => labels.forEach(({ tex, op }, label) => { SC_drawLabel(tex.image, label, op, colors); tex.needsUpdate = true; });
  const panelMat = (tex, op) => {
    const good = SC_GOOD_OPS[op];
    return new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        map: { value: tex }, tint: { value: C(colors[good ? 'gate-good' : 'gate-bad']) }, glass: { value: WHITE }, dark: { value: C(colors.outline) },
        opacity: { value: 1 }, dissolve: { value: 0 }, bad: { value: good ? 0 : 1 }, aspect: { value: SC_PANEL_W / SC_PANEL_H }, uTime,
      },
      vertexShader: SC_PANEL_VERT, fragmentShader: SC_PANEL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    });
  };

  const mkLabel = cls => {
    if (!overlay) return null;
    const el = document.createElement('div');
    el.setAttribute('data-scene-label', cls);
    const crowdSide = cls === 'crowd';
    Object.assign(el.style, { position: 'absolute', left: 0, top: 0, pointerEvents: 'none', willChange: 'transform', display: 'none' });
    el.innerHTML = '<div style="display:flex;align-items:center;gap:6px;padding:2px 12px 2px 4px;border-radius:999px;box-shadow:0 3px 0 var(--outline);border:2px solid var(--outline);background:' +
      (crowdSide ? 'var(--crowd)' : 'var(--foe)') + '"><span style="width:26px;height:26px;border-radius:50%;background:var(--glass);display:flex;align-items:center;justify-content:center;color:' +
      (crowdSide ? 'var(--crowd-deep)' : 'var(--foe-deep)') + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      (crowdSide ? '<circle cx="8" cy="7" r="3.2"/><circle cx="16" cy="7" r="3.2"/><path d="M2.5 20c0-4 2.5-7 5.5-7s5.5 3 5.5 7z"/><path d="M10.5 20c0-4 2.5-7 5.5-7s5.5 3 5.5 7z"/>'
        : '<path d="M3 19h18l-1.5-10-4.5 4-3-7-3 7-4.5-4z"/>') +
      '</svg></span><span data-num style="display:inline-block;font-family:var(--font-num);font-weight:800;font-size:' + (crowdSide ? '26px' : '22px') +
      ';line-height:1.15;color:var(--glass);font-variant-numeric:tabular-nums;text-shadow:0 2px 0 var(--outline)"></span></div>';
    overlay.appendChild(el);
    return { el, num: el.querySelector('[data-num]'), value: NaN, x: NaN, y: NaN, below: null, shown: false, px: 0, py: 0 };
  };
  const crowdLabel = mkLabel('crowd');
  const enemyLabel = mkLabel('enemy');

  // Theme resources: sky, light, fog, ground, road texture, backdrop, roadside kinds, water, snow.
  let themeName = null, themeRes = null, light = SC_LIGHT.city, atmo = [];
  function disposeTheme() {
    if (!themeRes) return;
    for (const k of themeRes.kinds) for (const { mesh } of k.meshes) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); }
    for (const t of themeRes.textures) t.dispose();
    for (const m of themeRes.extra) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    themeRes = null;
  }
  // Sky, backdrop, fog and light: the part of a theme that follows the light/dark mode.
  function applyAtmosphere(name) {
    atmo.forEach(x => x.dispose());
    const t = colors.themes[name];
    light = colors.dusk ? SC_duskLight(SC_LIGHT[name]) : SC_LIGHT[name];
    const tex = c => { const x = new THREE.CanvasTexture(c); x.anisotropy = maxAniso; return x; };
    atmo = [tex(SC_skyCanvas(t)), tex(SC_backdropCanvas(name, t))];
    sky.material.map = atmo[0];
    sky.material.needsUpdate = true;
    scene.background = C(t['sky-top']);
    scene.fog.color.set(t.fog);
    scene.fog.near = light.fog[0];
    scene.fog.far = light.fog[1];
    hemi.color.set(t['sky-horizon']).lerp(WHITE, 0.4);
    hemi.groundColor.set(t.ground).lerp(WHITE, 0.3);
    hemi.intensity = light.hemi;
    keyLight.color.set(t.key);
    keyLight.intensity = light.key;
    keyLight.position.set(light.dir[0], light.dir[1], hero ? -light.dir[2] : light.dir[2]);
    ambient.intensity = light.amb;
    sun.material.color.set(t.sun);
    clouds.material.color.set(t.cloud);
    backdrop.material.map = atmo[1];
    backdrop.material.map.wrapS = THREE.RepeatWrapping;
    backdrop.material.map.repeat.set(2, 1);
    backdrop.material.needsUpdate = true;
    if (themeRes && themeRes.water) themeRes.water.mesh.material.specular.set(t['sky-glow']).multiplyScalar(0.35);
  }
  function retheme(next) {
    colors = next;
    if (themeName) applyAtmosphere(themeName);
  }
  function applyTheme(name) {
    disposeTheme();
    const t = colors.themes[name];
    applyAtmosphere(name);
    const textures = [];
    const tex = c => { const x = new THREE.CanvasTexture(c); x.anisotropy = maxAniso; textures.push(x); return x; };
    const groundTex = tex(SC_groundCanvas(name, t));
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(42, 42);
    groundMat.map = groundTex;
    groundMat.needsUpdate = true;
    ground.visible = name !== 'sea';
    const roadTex = tex(SC_roadCanvas(name, t));
    roadTex.wrapT = THREE.RepeatWrapping;
    const windows = name === 'city' ? tex(SC_windowsCanvas(t)) : null;

    const kinds = SC_themeKinds(name, t, { windows }).map(k => {
      const count = k.slots * 2;
      const meshes = k.parts.map(({ geo, mat }) => {
        const mesh = new THREE.InstancedMesh(geo, mat, count);
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < count; i++) mesh.setColorAt(i, WHITE);
        scene.add(mesh);
        return { mesh };
      });
      return { ...k, meshes, k0: NaN, pal: (k.palette || []).map(C), altC: (k.alt || []).map(C) };
    });
    const extra = [];
    let water = null;
    if (name === 'sea') {
      const geo = new THREE.PlaneGeometry(260, 260, 52, 52).rotateX(-Math.PI / 2);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 70, specular: C(t['sky-glow']).multiplyScalar(0.35) }));
      scene.add(mesh);
      extra.push(mesh);
      water = { mesh, base: Float32Array.from(geo.attributes.position.array), deep: C(t.ground), foam: C(t['prop-d']) };
    }
    let snow = null;
    if (light.snow) {
      const N = 320, pos = new Float32Array(N * 3), r = SC_rng(3);
      for (let i = 0; i < N; i++) { pos[i * 3] = (r() - 0.5) * 40; pos[i * 3 + 1] = r() * 16; pos[i * 3 + 2] = -r() * 60; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.Points(geo, new THREE.PointsMaterial({ color: WHITE, size: 0.16, map: blobTex, transparent: true, depthWrite: false, opacity: 0.9 }));
      mesh.frustumCulled = false;
      scene.add(mesh);
      extra.push(mesh);
      snow = { mesh, pos, N };
    }
    themeRes = { kinds, textures, extra, roadTex, water, snow, t };
    themeName = name;
  }

  const hash = k => { const x = Math.sin(k * 127.1) * 43758.5453; return x - Math.floor(x); };
  function placeKinds(cz) {
    for (const k of themeRes.kinds) {
      const k0 = Math.floor((-cz - 16) / k.gap);
      if (k0 === k.k0 && !k.bob) continue;
      k.k0 = k0;
      const sparse = quality === 'low' && !k.fixed;
      for (let j = 0; j < k.slots; j++) {
        const n = k0 + j;
        for (let side = 0; side < 2; side++) {
          const idx = j * 2 + side;
          const beyond = k.fixed !== undefined && stageObj && n * k.gap > stageObj.length + SC_CASTLE_Z - 1;
          if ((sparse && n % 2) || beyond) { for (const { mesh } of k.meshes) mesh.setMatrixAt(idx, ZERO); continue; }
          const h1 = hash(n * 2 + side + k.gap * 31), h2 = hash(n * 5 + side * 3 + k.gap), h3 = hash(n * 11 + side * 7);
          const s = k.size ? k.size[0] + h2 * (k.size[1] - k.size[0]) : 1;
          const ax = k.fixed !== undefined ? k.fixed : SC_ROAD_W / 2 + view.side * (k.x[0] > 6 ? 1 : 0.15) + k.x[0] + h1 * (k.x[1] - k.x[0]);
          const jitter = k.jitter === undefined ? 0.8 : k.jitter;
          dummy.position.set((side ? 1 : -1) * ax, k.bob ? Math.sin(time * 1.6 + n) * k.bob : 0, -n * k.gap - h3 * k.gap * jitter);
          dummy.rotation.set(0, k.fixed !== undefined || k.tall ? (side ? Math.PI : 0) : h3 * Math.PI * 2, 0);
          if (k.tall) dummy.scale.set(s, k.tall[0] + h3 * (k.tall[1] - k.tall[0]), s * (0.7 + h1 * 0.5));
          else dummy.scale.setScalar(s);
          dummy.updateMatrix();
          if (k.altC.length) tmpC.copy(k.altC[((n % 2) + 2) % 2]);
          else if (k.pal.length) tmpC.copy(k.pal[Math.floor(h2 * k.pal.length) % k.pal.length]);
          else tmpC.copy(WHITE).multiplyScalar(1 - (k.vary || 0) * h1);
          for (const { mesh } of k.meshes) { mesh.setMatrixAt(idx, dummy.matrix); mesh.setColorAt(idx, k.pal.length && mesh !== k.meshes[0].mesh ? WHITE : tmpC); }
        }
      }
      for (const { mesh } of k.meshes) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    }
  }

  function updateWater(cx, cz) {
    const w = themeRes.water;
    if (!w) return;
    const sx = Math.round(cx / 5) * 5, sz = Math.round(cz / 5) * 5;
    w.mesh.position.set(sx, -1.3, sz);
    const pos = w.mesh.geometry.attributes.position.array, col = w.mesh.geometry.attributes.color.array, b = w.base;
    for (let i = 0; i < pos.length; i += 3) {
      const wx = b[i] + sx, wz = b[i + 2] + sz;
      const y = 0.28 * Math.sin(0.33 * wx + time * 1.3) + 0.2 * Math.sin(0.41 * wz - time * 1.1) + 0.1 * Math.sin(0.8 * (wx + wz) + time * 2.1);
      pos[i + 1] = y;
      const f = SC_clamp((y - 0.25) * 2.2, 0, 1);
      col[i] = w.deep.r + (w.foam.r - w.deep.r) * f;
      col[i + 1] = w.deep.g + (w.foam.g - w.deep.g) * f;
      col[i + 2] = w.deep.b + (w.foam.b - w.deep.b) * f;
    }
    w.mesh.geometry.attributes.position.needsUpdate = true;
    w.mesh.geometry.attributes.color.needsUpdate = true;
  }

  function updateSnow(dt, cx, cz) {
    const s = themeRes.snow;
    if (!s) return;
    for (let i = 0; i < s.N; i++) {
      const k = i * 3;
      s.pos[k + 1] -= dt * (1.2 + (i % 5) * 0.2);
      s.pos[k] += Math.sin(time + i) * dt * 0.4;
      if (s.pos[k + 1] < 0) s.pos[k + 1] += 16;
      if (s.pos[k + 2] > cz + 8) s.pos[k + 2] -= 60;
      if (s.pos[k + 2] < cz - 52) s.pos[k + 2] += 60;
      if (s.pos[k] > cx + 20) s.pos[k] -= 40;
      if (s.pos[k] < cx - 20) s.pos[k] += 40;
    }
    s.mesh.geometry.attributes.position.needsUpdate = true;
  }

  let stageObj = null, stageGroup = null, gateRows = [], gateFrame = null, passedRows = [], seenPassed = 0, hazards = null;
  let prevCount = -1, camX = 0, lastX = 0, roll = 0, kick = 0, shake = 0, cheerAt = -1, confettiNext = 0;

  function disposeStage() {
    if (!stageGroup) return;
    scene.remove(stageGroup);
    stageGroup.traverse(o => {
      if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
      if (o.material && !shared.has(o.material)) o.material.dispose();
      if (o.isInstancedMesh && o.dispose) o.dispose();
    });
    stageGroup = null;
  }

  const inst = (geo, mat, n, color) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.frustumCulled = false;
    m.count = n;
    if (color) for (let i = 0; i < n; i++) m.setColorAt(i, color);
    return m;
  };

  function buildStage(st) {
    disposeStage();
    const want = GateStage.theme(st.n);
    if (want !== themeName) applyTheme(want);
    const g = new THREE.Group();
    const L = st.length + 24 + SC_CASTLE_Z + 1;
    const zMid = 24 - L / 2;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(SC_ROAD_W, L), new THREE.MeshLambertMaterial({ map: themeRes.roadTex }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, zMid);
    themeRes.roadTex.repeat.set(1, L / 8);
    g.add(road);
    const t = themeRes.t;
    if (want === 'sea') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(SC_ROAD_W + 1.4, 1.0, L), new THREE.MeshLambertMaterial({ color: C(t['lane-edge']) }));
      deck.position.set(0, -0.52, zMid);
      g.add(deck);
    }
    const rail = side => new THREE.CylinderGeometry(0.08, 0.08, L, 6).rotateX(Math.PI / 2).translate(side * (SC_ROAD_W / 2 + 0.42), 0.86, zMid);
    g.add(new THREE.Mesh(SC_merge([[rail(-1), t.rail], [rail(1), t.rail]]), new THREE.MeshLambertMaterial({ vertexColors: true })));

    const nG = st.gates.length;
    const goodC = C(colors['gate-good']), badC = C(colors['gate-bad']);
    gateFrame = {
      posts: inst(postGeo, frameMat, nG * 3), feet: inst(footGeo, frameMat, nG * 3),
      headers: inst(headerGeo, glowMat, nG * 2, WHITE), caps: inst(capGeo, glowMat, nG * 3, WHITE), shown: st.gates.map(() => -1),
    };
    gateRows = st.gates.map((gate, i) => {
      const row = { z: -gate.y, colors: {} };
      for (const side of ['left', 'right']) {
        const op = gate[side].op;
        const mat = panelMat(labelTexture(RC_label(gate[side]), op).tex, op);
        const panel = new THREE.Mesh(panelGeo, mat);
        panel.position.set((side === 'left' ? -1 : 1) * SC_ROAD_W / 4, 0.5 + SC_PANEL_H / 2, row.z);
        g.add(panel);
        row[side] = panel;
        row.colors[side] = SC_GOOD_OPS[op] ? goodC : badC;
      }
      gateFrame.headers.setColorAt(i * 2, row.colors.left);
      gateFrame.headers.setColorAt(i * 2 + 1, row.colors.right);
      gateFrame.caps.setColorAt(i * 3, row.colors.left);
      gateFrame.caps.setColorAt(i * 3 + 2, row.colors.right);
      return row;
    });
    for (let i = 0; i < nG; i++) setGateFrame(i, 1);
    g.add(gateFrame.posts, gateFrame.feet, gateFrame.headers, gateFrame.caps);

    const strips = [], saws = [], spikes = [];
    for (const h of st.hazards) {
      const x0 = h.side === 'left' ? -SC_ROAD_W / 2 : 0;
      const geo = new THREE.PlaneGeometry(SC_ROAD_W / 2 - 0.1, h.length).rotateX(-Math.PI / 2).translate(x0 + SC_ROAD_W / 4, 0.015, -(h.y + h.length / 2));
      const uv = geo.attributes.uv.array;
      for (let k = 1; k < uv.length; k += 2) uv[k] *= h.length / 1.6;
      strips.push([geo, colors.glass]);
      const rows = Math.max(1, Math.round(h.length / 1.6));
      for (let r = 0; r < rows; r++) saws.push({ x0, z: -(h.y + (r + 0.5) * h.length / rows), ph: r * 1.7 + h.y });
      for (const z of [-h.y, -(h.y + h.length)]) for (let c = 0; c < 7; c++) spikes.push({ x: x0 + 0.35 + c * 0.55, z, ph: c * 0.6 + h.y });
    }
    if (strips.length) g.add(new THREE.Mesh(SC_merge(strips), stripMat));
    hazards = { saws, spikes, sawMesh: inst(sawGeo, sawMat, saws.length), spikeMesh: inst(spikeGeo, spikeMat, spikes.length) };
    hazards.sawMesh.count = saws.length;
    hazards.spikeMesh.count = spikes.length;
    g.add(hazards.sawMesh, hazards.spikeMesh);

    const zEnd = -st.length;
    [[2.0, 0]].forEach(([z, k]) => {
      for (const s of [-1, 1]) { dummy.position.set(s * (SC_ROAD_W / 2 + 0.9), 0, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); arches.setMatrixAt(k * 2 + (s > 0 ? 1 : 0), dummy.matrix); }
      dummy.position.set(0, 5.05, z);
      dummy.updateMatrix();
      archBeams.setMatrixAt(k, dummy.matrix);
    });
    arches.instanceMatrix.needsUpdate = archBeams.instanceMatrix.needsUpdate = true;
    pad.position.set(0, 0, zEnd - SC_PAD_Z);
    ring.position.copy(pad.position);
    castle.position.set(0, 0, zEnd - SC_CASTLE_Z);
    scene.add(g);
    stageGroup = g;
    stageObj = st;
    passedRows = st.gates.map(() => null);
    seenPassed = 0;
    prevCount = -1;
    cheerAt = -1;
    themeRes.kinds.forEach(k => { k.k0 = NaN; });
    for (const grp of [crowd, foe, king]) { grp.ready = false; grp.alive.fill(0); grp.dieAt.fill(-1); }
  }

  // k = 1 stands the frame up; it sinks into the road as k falls to 0.
  function setGateFrame(i, k) {
    const z = gateRows[i].z, drop = (1 - k) * 3.9;
    const sc = k > 0 ? 1 : 0;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sc, sc, sc);
    for (let j = 0; j < 3; j++) {
      dummy.position.set((j - 1) * (SC_ROAD_W / 2 + 0.05), -drop, z);
      dummy.updateMatrix();
      gateFrame.posts.setMatrixAt(i * 3 + j, dummy.matrix);
      dummy.position.y = 0;
      dummy.scale.set(sc * k, sc, sc * k);
      dummy.updateMatrix();
      gateFrame.feet.setMatrixAt(i * 3 + j, dummy.matrix);
      dummy.scale.set(sc, sc, sc);
      dummy.position.y = 3.35 - drop;
      dummy.updateMatrix();
      gateFrame.caps.setMatrixAt(i * 3 + j, dummy.matrix);
    }
    for (let j = 0; j < 2; j++) {
      dummy.position.set((j ? 1 : -1) * SC_ROAD_W / 4, 3.35 - drop, z);
      dummy.updateMatrix();
      gateFrame.headers.setMatrixAt(i * 2 + j, dummy.matrix);
    }
    gateFrame.posts.instanceMatrix.needsUpdate = gateFrame.feet.instanceMatrix.needsUpdate = true;
    gateFrame.caps.instanceMatrix.needsUpdate = gateFrame.headers.instanceMatrix.needsUpdate = true;
  }

  function onGatePass(i, side, op, cx) {
    const row = gateRows[i];
    const color = row.colors[side];
    const x = (side === 'left' ? -1 : 1) * SC_ROAD_W / 4;
    const n = quality === 'low' ? 24 : 48;
    for (let k = 0; k < n; k++) {
      const px = x + (rnd() - 0.5) * SC_PANEL_W, py = 0.5 + rnd() * SC_PANEL_H;
      tmpC.copy(color).lerp(WHITE, 0.25 + rnd() * 0.6);
      emitBit(px, py, row.z, (px - x) * 1.6 + (rnd() - 0.5), 1 + rnd() * 3.5, -stageObj.speed * 0.7 - rnd() * 2.5, 0.07 + rnd() * 0.12, 0.05 + rnd() * 0.14, 0.6 + rnd() * 0.35, 9, tmpC);
    }
    puffAt(x, 1.6, row.z, color, quality === 'low' ? 6 : 12, SC_PANEL_W * 0.8, 0.9);
    if (SC_GOOD_OPS[op]) {
      crowd.rippleAt = time;
      if (!(SC_motion && SC_motion.matches)) kick += op === '*' ? 6 : 3.5;
    }
  }

  // Places one group; returns its centre x and radius. mode: run, rush, stand, cheer, slump, fall.
  function placeGroup(g, n, cx, cz, yBase, mode, dt, yaw, meetZ) {
    const N = g.n, shown = Math.min(n, N);
    const wantSp = g === king ? 0 : Math.min(0.5, (g.foe ? 2.6 : 1.9) / Math.sqrt(Math.max(shown, 1)));
    g.spacing += (wantSp - g.spacing) * Math.min(1, dt * 5);
    const sp = g.spacing, reach = sp * Math.sqrt(Math.max(shown, 1));
    const x = g.foe || hero ? cx : SC_clamp(cx, -SC_ROAD_W / 2 + reach + 0.15, SC_ROAD_W / 2 - reach - 0.15);
    const figBase = g === king ? 2.2 : SC_FIGURE * (shown > 30 ? Math.max(0.78, 1 - (shown - 30) / 600) : 1);
    let top = 0, puffs = 0;
    const rip = time - g.rippleAt, hit = time - g.hitAt;
    const coreCol = g.core.instanceColor.array;
    for (let i = 0; i < N; i++) {
      const want = i < shown;
      const fx0 = x + form.ox[i] * sp, fz0 = cz + form.oz[i] * sp * 0.85;
      if (want && !g.alive[i]) {
        g.alive[i] = 1;
        g.born[i] = g.ready ? time + (g === crowd ? form.rr[i] * 0.012 : 0) : time - 1;
        g.dieAt[i] = -1;
        if (g.ready && puffs < 8 && rnd() < 0.5) { puffs++; puffAt(fx0, yBase + 0.3, fz0, g.puffColor, 2, 0.3, 0.45); }
      } else if (!want && g.alive[i]) {
        g.alive[i] = 0;
        g.dieAt[i] = time;
        const a = rnd() * Math.PI * 2;
        g.fx[i] = Math.cos(a);
        g.fz[i] = Math.abs(Math.sin(a)) * (g.foe ? -0.6 : 0.6);
        g.py[i] = yBase;
      }
      let s, ox, oy = yBase, oz, rx = 0, ry = yaw, rz = 0, sq = 0, legA = 0, armA = 0, armS = 0.35, bright = 1;
      if (g.alive[i]) {
        const t = (time - g.born[i]) / 0.32;
        s = t >= 1 ? 1 : t <= 0 ? 0 : SC_backOut(t);
        ox = fx0;
        oz = fz0;
        g.px[i] = ox;
        g.pz[i] = oz;
      } else if (g.dieAt[i] >= 0) {
        const t = (time - g.dieAt[i]) / (meetZ !== null ? 0.3 : 0.5);
        if (t >= 1 || !g.ready) {
          g.dieAt[i] = -1;
          if (g.ready && puffs < 10) { puffs++; puffAt(g.px[i], g.py[i] + 0.3, meetZ !== null ? meetZ : g.pz[i], g.puffColor, meetZ !== null ? 3 : 2, 0.4, 0.55); }
          g.core.setMatrixAt(i, ZERO);
          for (let k = 0; k < 4; k++) g.limbs.setMatrixAt(i * 4 + k, ZERO);
          shadowMesh.setMatrixAt(g.shadowBase + i, ZERO);
          continue;
        }
        if (meetZ !== null) {
          ox = g.px[i];
          oz = g.pz[i] + (meetZ - g.pz[i]) * SC_ease(t);
          oy += Math.sin(t * Math.PI) * 0.35;
          s = 1;
          rx = -0.4;
        } else {
          ox = g.px[i] + g.fx[i] * t * 1.5;
          oz = g.pz[i] + g.fz[i] * t * 1.5;
          oy += 1.4 * t - 1.7 * t * t;
          rx = t * 7 * (i % 2 ? 1 : -1);
          rz = t * 3;
          s = 1 - t * t * 0.8;
        }
        g.py[i] = oy;
      } else {
        continue;
      }
      top = i + 1;
      const ph = time * (mode === 'rush' ? 15 : 12) * g.stride[i] + g.phase[i];
      if (mode === 'run' || mode === 'rush') {
        const sw = Math.sin(ph), b = Math.abs(Math.cos(ph));
        oy += b * 0.1;
        sq = (b - 0.5) * 0.16;
        rx += mode === 'rush' ? -0.35 : -0.16;
        ry += sw * 0.14;
        legA = sw * 0.95;
        armA = -sw * 1.05;
      } else if (mode === 'cheer') {
        const c = Math.sin(time * 9 + g.phase[i]), h = Math.max(0, c);
        oy += h * 0.45;
        sq = h > 0.1 ? -0.08 * h : 0.1;
        armA = -2.7 + Math.sin(time * 13 + g.phase[i]) * 0.3;
        armS = 0.5;
        legA = h * 0.4;
      } else if (mode === 'slump') {
        const sw = Math.sin(time * 1.4 + g.phase[i]);
        rx += 0.45;
        ry += sw * 0.1;
        armA = 0.2;
        armS = 0.1;
        sq = -0.05;
      } else if (mode === 'fall') {
        const t = SC_clamp((time - cheerAt) / 0.7, 0, 1);
        rx += t * t * 1.6;
        oy -= t * t * 3;
        oz -= t * 1.4;
        armA = -2.4 * t;
        armS = 0.9 * t;
        legA = 0.6 * t;
      } else {
        const sw = Math.sin(time * 2.6 * g.stride[i] + g.phase[i]);
        ry += sw * 0.12;
        sq = sw * 0.03;
        armA = g.foe ? -0.7 + sw * 0.6 : sw * 0.25;
        armS = g.foe ? 0.6 : 0.35;
      }
      if (rip > 0 && rip < 1.4) {
        const l = rip - form.rr[i] / Math.sqrt(Math.max(shown, 1)) * 0.45;
        if (l > 0 && l < 0.34) {
          const h = Math.sin(l / 0.34 * Math.PI);
          oy += h * 0.4;
          sq -= h * 0.1;
          bright = 1 + h * 0.35;
          armA = armA * (1 - h) - 2.4 * h;
        }
      }
      const sym = mode === 'cheer' || mode === 'fall' || mode === 'slump' || bright > 1 || (mode === 'stand' && g.foe);
      let rC = bright, gC = bright, bC = bright;
      if (hit > 0 && hit < 0.3) { const h = 1 - hit / 0.3; rC = 1 + 0.3 * h; gC = bC = 1 - 0.45 * h; }
      coreCol[i * 3] = rC; coreCol[i * 3 + 1] = gC; coreCol[i * 3 + 2] = bC;
      const sc = s * figBase * g.size[i];
      const sy = 1 + sq, sxz = 1 - sq * 0.5;
      dummy.position.set(ox, oy, oz);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.set(sc * sxz, sc * sy, sc * sxz);
      dummy.updateMatrix();
      g.core.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < 4; k++) {
        const arm = k < 2, sideS = k % 2 ? 1 : -1;
        limbObj.position.set(sideS * (arm ? SC_SHOULDER[0] : SC_HIP[0]), arm ? SC_SHOULDER[1] : SC_HIP[1], 0);
        limbObj.rotation.set(arm ? (sym ? armA : -sideS * armA) : -sideS * legA, 0, arm ? sideS * armS : 0);
        limbObj.scale.setScalar(arm ? 0.85 : 1);
        limbObj.updateMatrix();
        out.multiplyMatrices(dummy.matrix, limbObj.matrix);
        g.limbs.setMatrixAt(i * 4 + k, out);
      }
      const lift = Math.max(0, oy - yBase);
      const s2 = sc * 0.95 * (1 - Math.min(0.55, lift * 1.1));
      dummy.position.set(ox, yBase + 0.02, oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s2, 1, s2 * 0.8);
      dummy.updateMatrix();
      shadowMesh.setMatrixAt(g.shadowBase + i, dummy.matrix);
    }
    g.top = top;
    g.core.count = top;
    g.limbs.count = top * 4;
    g.core.instanceMatrix.needsUpdate = g.limbs.instanceMatrix.needsUpdate = true;
    g.core.instanceColor.needsUpdate = true;
    g.ready = true;
    return { x, reach };
  }

  function setLabel(label, value) {
    if (!label || value === label.value) return;
    const before = label.value;
    label.value = value;
    label.num.textContent = String(value);
    if (Number.isFinite(before) && label.num.animate && !(SC_motion && SC_motion.matches)) {
      label.el.firstChild.animate([
        { transform: 'scale(1.3)', background: value > before ? 'var(--gate-good)' : 'var(--gate-bad)' },
        { transform: 'scale(1)' },
      ], { duration: 320, easing: 'ease-out' });
    }
  }

  // Projects a world point into label.px/py; pin keeps the label inside the screen while the point is ahead of the camera.
  function project(label, wx, wy, wz, pin) {
    v3.set(wx, wy, wz).project(camera);
    let on = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
    let px = (v3.x + 1) / 2 * width, py = (1 - v3.y) / 2 * height;
    if (pin && v3.z < 1) { on = true; px = SC_clamp(px, 50, width - 50); py = SC_clamp(py, 44, height - 12); }
    if (on !== label.shown) { label.el.style.display = on ? 'block' : 'none'; label.shown = on; }
    label.px = Math.round(px);
    label.py = Math.round(py);
    return on;
  }

  function moveLabel(label, below) {
    if (label.px !== label.x || label.py !== label.y || below !== label.below) {
      label.el.style.transform = `translate(${label.px}px, ${label.py}px) translate(-50%, ${below ? '0' : '-100%'})`;
      label.x = label.px;
      label.y = label.py;
      label.below = below;
    }
  }

  function frame(run, fx, dt, paused) {
    const step = paused ? 0 : dt;
    time += step;
    uTime.value = time;
    const st = run.stage;
    if (st !== stageObj) buildStage(st);
    const reduced = !!(SC_motion && SC_motion.matches);
    const now = performance.now();

    let count = run.count, enemy = st.enemy, fight = -1;
    if (fx && fx.clashStart !== null) {
      fight = Math.min(1, (now - fx.clashStart) / fx.clashMs);
      const k = Math.floor(SC_ease(fight) * Math.min(count, enemy));
      count -= k;
      enemy -= k;
    }

    while (seenPassed < run.passed) {
      const i = seenPassed++;
      const side = run.x < 0.5 ? 'left' : 'right';
      passedRows[i] = { at: time, side };
      onGatePass(i, side, st.gates[i][side].op);
    }
    const rowsOn = Math.min(gateRows.length, run.passed + 8);
    if (gateFrame && gateFrame.on !== rowsOn) {
      gateFrame.on = rowsOn;
      gateFrame.posts.count = gateFrame.feet.count = gateFrame.caps.count = rowsOn * 3;
      gateFrame.headers.count = rowsOn * 2;
    }
    for (let i = 0; i < gateRows.length; i++) {
      const row = gateRows[i], f = passedRows[i];
      const dist = -row.z - run.y;
      const near = dist > -14 && dist < light.fog[1] + 12;
      if (!f) {
        row.left.visible = row.right.visible = near;
        if (gateFrame.shown[i] !== 1) { gateFrame.shown[i] = 1; setGateFrame(i, 1); }
        continue;
      }
      const t = (time - f.at) / SC_GATE_FADE_S;
      const alpha = Math.max(0, 1 - t);
      const chosen = row[f.side], other = row[f.side === 'left' ? 'right' : 'left'];
      chosen.material.uniforms.dissolve.value = Math.min(1.01, (time - f.at) / SC_SHATTER_S);
      chosen.visible = time - f.at < SC_SHATTER_S && near;
      other.material.uniforms.dissolve.value = Math.min(1.01, (time - f.at) / SC_GATE_FADE_S);
      other.visible = alpha > 0 && near;
      const shownK = Math.round(alpha * 20) / 20;
      if (shownK !== gateFrame.shown[i]) { gateFrame.shown[i] = shownK; setGateFrame(i, shownK); }
      const flash = SC_clamp(1 - (time - f.at) / 0.35, 0, 1);
      if (flash > 0 || f.flashing) {
        f.flashing = flash > 0;
        const k = f.side === 'left' ? 0 : 1;
        tmpC.copy(row.colors[f.side]).lerp(WHITE, flash);
        gateFrame.headers.setColorAt(i * 2 + k, tmpC);
        gateFrame.headers.instanceColor.needsUpdate = true;
      }
    }

    if (hazards) {
      for (let j = 0; j < hazards.saws.length; j++) {
        const s = hazards.saws[j];
        const sl = Math.sin(time * 2.2 + s.ph);
        dummy.position.set(s.x0 + SC_ROAD_W / 4 + sl * 1.3, 0.2, s.z);
        dummy.rotation.set(0, 0, -time * 10 * (Math.cos(time * 2.2 + s.ph) > 0 ? 1 : -1));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hazards.sawMesh.setMatrixAt(j, dummy.matrix);
      }
      for (let j = 0; j < hazards.spikes.length; j++) {
        const s = hazards.spikes[j];
        dummy.position.set(s.x, -0.3 + 0.32 * Math.max(0, Math.sin(time * 6 + s.ph)), s.z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        hazards.spikeMesh.setMatrixAt(j, dummy.matrix);
      }
      hazards.sawMesh.instanceMatrix.needsUpdate = hazards.spikeMesh.instanceMatrix.needsUpdate = true;
    }

    const zEnd = -st.length;
    let cz = -run.y, ez = zEnd - SC_PAD_Z, myMode = hero ? hero : 'run', foeMode = 'stand', kingMode = 'stand', meet = null;
    if (run.status !== 'running' && fight < 0 && !hero) myMode = 'stand';
    if (fight >= 0) {
      const e = SC_ease(Math.min(1, fight * 2.5));
      meet = zEnd - SC_PAD_Z + 1.6;
      cz = zEnd - (SC_PAD_Z - 2.6) * e;
      ez = zEnd - SC_PAD_Z - 0.6 * e;
      myMode = foeMode = 'rush';
      if (fight >= 1) {
        if (cheerAt < 0) cheerAt = time;
        const won = count > 0;
        myMode = won ? 'rush' : 'stand';
        foeMode = 'cheer';
        kingMode = won ? 'fall' : 'cheer';
        if (won) cz = zEnd - (SC_PAD_Z - 2.6) - Math.min(6.5, (time - cheerAt) * 7);
        if (time >= confettiNext && won) { confettiNext = time + 0.3; confettiAt(0, 3.5, zEnd - 5, quality === 'low' ? 20 : 40, 9); }
      }
    }

    if (prevCount >= 0 && count !== prevCount && fight < 0 && run.passed === seenPassed) {
      const loss = prevCount - count;
      if (loss > 0) {
        crowd.hitAt = time;
        const onHazard = st.hazards.some(h => run.y >= h.y - 0.5 && run.y <= h.y + h.length + 1);
        if (onHazard) sparksAt((run.x - 0.5) * SC_ROAD_W, 0.4, cz - 0.8, quality === 'low' ? 5 : 10);
        if (!reduced && loss >= 3 && loss / Math.max(1, prevCount) >= 0.12) shake = Math.max(shake, Math.min(0.3, 0.08 + loss / prevCount * 0.5));
      }
    }
    prevCount = count;

    const yawFoe = Math.PI;
    const onPad = cz < zEnd + 0.4 ? 0.16 : 0;
    const toCentre = fight >= 0 ? SC_ease(Math.min(1, fight * 2.5)) : 0;
    const mine = placeGroup(crowd, count, (run.x - 0.5) * SC_ROAD_W * (1 - toCentre), cz, onPad, myMode, step, 0, fight >= 0 && fight < 1 ? meet : null);
    placeGroup(foe, hero ? 0 : enemy, 0, ez, 0.16, foeMode, step, yawFoe, fight >= 0 && fight < 1 ? meet : null);
    placeGroup(king, hero ? 0 : 1, 0, zEnd - SC_CASTLE_Z + 0.1, 2.9, kingMode, step, yawFoe, null);
    shadowMesh.instanceMatrix.needsUpdate = true;
    if (meet !== null && fight < 1 && rnd() < 0.5) sparksAt((rnd() - 0.5) * 4, 0.5, meet, 2);

    for (let k = 0; k < POLES; k++) {
      const a = (k / (POLES - 1) - 0.5) * 2.4;
      dummy.position.set(Math.sin(a) * 4.4, 0, pad.position.z - Math.cos(a) * 4.4 + 1);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(k, dummy.matrix);
      dummy.position.y = 2.6;
      dummy.rotation.set(0, Math.sin(time * 3 + k) * 0.4 + (Math.sin(a) > 0 ? Math.PI : 0), 0);
      dummy.updateMatrix();
      flags.setMatrixAt(k, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = flags.instanceMatrix.needsUpdate = true;

    updateParticles(step);

    // Camera
    const sway = reduced ? 0 : 1;
    kick *= Math.exp(-step * 3);
    shake *= Math.exp(-step * 7);
    let fov;
    if (hero) {
      const a = hero === 'cheer' ? 0.5 + Math.sin(time * 0.3) * 0.25 : 0.55;
      camera.position.set(mine.x + Math.sin(a) * 5.4, 1.35, cz - Math.cos(a) * 5.4);
      camera.lookAt(mine.x - 0.6, 1.25, cz);
      fov = 44;
    } else {
      camX += (mine.x * 0.5 - camX) * Math.min(1, dt * 4);
      const lat = step > 0 ? (mine.x - lastX) / step : 0;
      lastX = mine.x;
      roll += (SC_clamp(-lat * 0.01, -0.045, 0.045) - roll) * Math.min(1, dt * 5);
      let px = camX + sway * Math.sin(time * 0.55) * 0.2, py = view.up + sway * Math.sin(time * 1.3) * 0.05, pz = cz + view.back;
      let lx = camX * 0.6, ly = 0, lz = cz - view.ahead;
      if (fight >= 0) {
        const c = SC_ease(Math.min(1, (now - fx.clashStart) / 600));
        const focus = zEnd - SC_PAD_Z;
        px += (0 - px) * c;
        py += (view.up * 0.95 + 1.2 - py) * c;
        pz += (focus + view.back + 3 - pz) * c;
        lx += (0 - lx) * c;
        ly += (1.2 - ly) * c;
        lz += (focus - 4 - lz) * c;
      }
      if (!reduced && shake > 0.002) { px += Math.sin(time * 47) * shake; py += Math.sin(time * 59 + 1.3) * shake * 0.6; }
      camera.position.set(px, py, pz);
      camera.lookAt(lx, ly, lz);
      if (!reduced) camera.rotateZ(roll);
      fov = view.fov + (reduced ? 0 : (st.speed - 6) * 0.5 + kick);
    }
    if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); updatePointScale(); }

    ground.position.set(Math.round(camera.position.x / 10) * 10, -0.04, Math.round(cz / 10) * 10 - 100);
    sky.position.set(camera.position.x, 0, camera.position.z);
    backdrop.position.copy(sky.position);
    const sa = light.sun[0] * Math.PI / 180, se = light.sun[1] * Math.PI / 180;
    sun.position.set(camera.position.x + Math.sin(sa) * Math.cos(se) * 130, Math.sin(se) * 130, camera.position.z - Math.cos(sa) * Math.cos(se) * 130);
    sun.scale.setScalar(light.sun[2] * 2.2);
    sun.lookAt(camera.position);
    for (let k = 0; k < CLOUDS; k++) {
      const c = cloudAt[k], a = c.a + time * c.drift;
      dummy.position.set(camera.position.x + Math.sin(a) * c.d, c.h, camera.position.z - Math.cos(a) * c.d);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(c.s, c.s * 0.45, 1);
      dummy.updateMatrix();
      clouds.setMatrixAt(k, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;
    placeKinds(cz);
    updateWater(camera.position.x, cz);
    updateSnow(step, camera.position.x, cz);

    if (crowdLabel) {
      setLabel(crowdLabel, count);
      setLabel(enemyLabel, enemy);
      const below = st.length - run.y < 10 || fight >= 0;
      const crowdOn = count > 0 && (below ? project(crowdLabel, mine.x, 0, cz + mine.reach * 0.85 + 0.4) : project(crowdLabel, mine.x, 1.15, cz - mine.reach * 0.4));
      if (count <= 0 && crowdLabel.shown) { crowdLabel.el.style.display = 'none'; crowdLabel.shown = false; }
      const enemyOn = project(enemyLabel, 0, 1.6, ez - 1.5, true);
      if (crowdOn) moveLabel(crowdLabel, below);
      if (enemyOn) moveLabel(enemyLabel, false);
    }
    renderer.render(scene, camera);
  }

  function updatePointScale() {
    puffMat.uniforms.scale.value = height * pixelRatio / (2 * Math.tan(camera.fov * Math.PI / 360));
  }

  function resize(w, h) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    view = SC_viewFor(camera.aspect);
    if (themeRes) themeRes.kinds.forEach(k => { k.k0 = NaN; });
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    updatePointScale();
  }

  function degrade() {
    if (quality === 'low') return;
    quality = 'low';
    pixelRatio = Math.max(0.75, pixelRatio * 0.7);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    B.cap = BITS / 2;
    P.cap = PUFFS / 2;
    if (themeRes) themeRes.kinds.forEach(k => { k.k0 = NaN; });
    updatePointScale();
  }

  function dispose() {
    disposeStage();
    disposeTheme();
    atmo.forEach(x => x.dispose());
    for (const g of [crowd, foe, king]) { g.core.dispose(); g.limbs.dispose(); }
    for (const m of [shadowMesh, bitsMesh, clouds, arches, archBeams, poles, flags]) m.dispose();
    labels.forEach(({ tex }) => tex.dispose());
    labels.clear();
    owned.forEach(x => x.dispose());
    padMatSide.dispose();
    if (crowdLabel) { crowdLabel.el.remove(); enemyLabel.el.remove(); }
    renderer.dispose();
    renderer.forceContextLoss();
  }

  const setView = next => { view = { side: 0, ...next }; camera.fov = next.fov; camera.updateProjectionMatrix(); updatePointScale(); };
  const motion = () => ({ shake: +shake.toFixed(3), kick: +kick.toFixed(2), fov: +camera.fov.toFixed(2), baseFov: view.fov, roll: +roll.toFixed(3), reduced: !!(SC_motion && SC_motion.matches) });
  return { renderer, scene, frame, resize, dispose, redrawLabels, retheme, setView, degrade, motion, quality: () => quality, theme: () => themeName, figures: () => crowd.top + foe.top };
}

// Portrait looks far down the road; wide screens pull the camera in so the crowd stays large and the edges stay clear.
function SC_viewFor(aspect) {
  if (aspect < 0.75) return { fov: 58, up: 6.6, back: 8.4, ahead: 10, side: 0 };
  if (aspect < 1.3) return { fov: 52, up: 6.4, back: 9, ahead: 10, side: 4 };
  if (aspect > 1.9) return { fov: 46, up: 4.6, back: 6.6, ahead: 10, side: 16 };
  return { fov: 50, up: 6.6, back: 9.6, ahead: 12, side: 16 };
}

function RunScene({ runRef, fxRef, width, height, paused, onFail }) {
  const canvasRef = React.useRef(null);
  const overlayRef = React.useRef(null);
  const worldRef = React.useRef(null);
  const pausedRef = React.useRef(paused);
  pausedRef.current = paused;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    let world, raf, alive = true;
    try {
      world = SC_createWorld(canvas, overlayRef.current, SC_readColors());
    } catch (e) {
      console.warn('3D 화면을 만들 수 없어 2D 로 바꿉니다:', e.message);
      onFail();
      return;
    }
    worldRef.current = world;
    if (window.__gaterunHarness) window.__scene = world;
    world.resize(canvas.clientWidth, canvas.clientHeight);
    const lost = e => { e.preventDefault(); alive = false; onFail(); };
    canvas.addEventListener('webglcontextlost', lost);
    if (document.fonts) document.fonts.ready.then(() => { if (alive) world.redrawLabels(); });
    const onTheme = () => world.retheme(SC_readColors());
    window.addEventListener('jikeho-theme', onTheme);
    let last = performance.now(), sum = 0, frames = 0, windowStart = last + 1000;
    const loop = now => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const ms = now - last;
      last = now;
      if (runRef.current) world.frame(runRef.current, fxRef.current, Math.min(0.1, ms / 1000), pausedRef.current);
      // Quality step-down: once, when the average frame over 2 s is slower than 28 ms.
      if (pausedRef.current || now < windowStart || world.quality() === 'low' || window.__gaterunKeepQuality) return;
      sum += ms;
      frames++;
      if (now - windowStart >= 2000) {
        if (sum / frames > 28) { world.degrade(); console.info('그래픽 품질을 낮춤: 평균 프레임', (sum / frames).toFixed(1), 'ms'); }
        sum = 0;
        frames = 0;
        windowStart = now;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', lost);
      window.removeEventListener('jikeho-theme', onTheme);
      worldRef.current = null;
      if (window.__scene === world) window.__scene = null;
      world.dispose();
    };
  }, []);

  React.useEffect(() => { if (worldRef.current) worldRef.current.resize(width, height); }, [width, height]);

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <canvas ref={canvasRef} data-run-scene style={{ display: 'block', width: '100%', height: '100%' }} />
      <div ref={overlayRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
    </div>
  );
}

// A small live scene of the runner group in the theme of a stage, for the main and result screens. mood: run | cheer | slump.
function RunHero({ stage = 1, mood = 'run', count = 16 }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const canvas = ref.current;
    const flat = () => {
      const draw = () => { if (typeof RC_drawHero === 'function') RC_drawHero(canvas, stage, mood, count); };
      draw();
      window.addEventListener('jikeho-theme', draw);
      return () => window.removeEventListener('jikeho-theme', draw);
    };
    if (!SC_canUse3D()) return flat();
    let world, raf, alive = true;
    try {
      world = SC_createWorld(canvas, null, SC_readColors(), { hero: mood });
    } catch (e) {
      return flat();
    }
    const onTheme = () => world.retheme(SC_readColors());
    window.addEventListener('jikeho-theme', onTheme);
    const st = { n: stage, gates: [], hazards: [], length: 400, enemy: 0, speed: 5 };
    const run = { stage: st, y: 0, x: 0.5, count, passed: 0, status: 'running' };
    const fx = { clashStart: null, clashMs: 1 };
    const size = () => world.resize(canvas.clientWidth, canvas.clientHeight);
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    let last = performance.now();
    const loop = now => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (mood === 'run') run.y = (run.y + dt * 5) % 200;
      world.frame(run, fx, dt, false);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('jikeho-theme', onTheme); world.dispose(); };
  }, [stage, mood, count]);
  return <canvas key={`${stage}-${mood}-${count}`} ref={ref} data-hero aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%' }} />;
}

Object.assign(window, { RunScene: React.memo(RunScene), RunHero, SC_canUse3D });
