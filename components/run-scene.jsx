const SC_ROAD_W = 8;
const SC_MAX_CROWD = 150;
const SC_GLOBAL_COLORS = ['ink', 'paper', 'accent', 'accent-deep', 'good', 'danger', 'enemy', 'enemy-deep', 'eye', 'font-num'];
const SC_THEME_COLORS = ['sky-top', 'sky-horizon', 'sky-glow', 'fog', 'ground', 'rail', 'lane', 'lane-edge', 'prop-a', 'prop-b', 'prop-c'];
const SC_GOOD_OPS = { '+': true, '*': true };
const SC_FIGURE = 0.72;
const SC_GATE_FADE_S = 0.3;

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
  return colors;
}

function SC_canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Merges indexed or non-indexed geometries (position + normal) into one indexed geometry.
function SC_merge(geos) {
  const pos = [], nor = [], idx = [];
  let base = 0;
  for (const g of geos) {
    const n = g.attributes.position.count;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    if (g.index) for (const v of g.index.array) idx.push(v + base);
    else for (let v = 0; v < n; v++) idx.push(v + base);
    base += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

// A small runner: feet at y = 0, facing -z. Arms and legs hang from their pivots so they can swing.
const SC_HIP = [0.085, 0.44, 0];
const SC_SHOULDER = [0.215, 0.8, 0];
function SC_bodyParts(horn) {
  const parts = {
    torso: [new THREE.CylinderGeometry(0.14, 0.17, 0.4, 7).translate(0, 0.62, 0), 'body'],
    head: [new THREE.SphereGeometry(0.175, 8, 6).translate(0, 1.0, 0), 'body'],
    armL: [new THREE.BoxGeometry(0.085, 0.34, 0.085).translate(0, -0.15, 0), 'body'],
    armR: [null, 'body'],
    legL: [new THREE.BoxGeometry(0.11, 0.44, 0.11).translate(0, -0.22, 0), 'deep'],
    legR: [null, 'deep'],
    eyeL: [new THREE.OctahedronGeometry(0.04).scale(1, 1.25, 0.6), 'eye'],
    eyeR: [null, 'eye'],
  };
  parts.armR[0] = parts.armL[0];
  parts.legR[0] = parts.legL[0];
  parts.eyeR[0] = parts.eyeL[0];
  if (horn) parts.horn = [new THREE.ConeGeometry(0.055, 0.2, 5).translate(0, 1.26, 0), 'deep'];
  return parts;
}

// Roadside props per theme: each kind repeats every `gap` units on both sides; its parts share one transform.
function SC_themeKinds(theme) {
  const box = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const cyl = (r0, r1, h, seg, y) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(0, y, 0);
  const cone = (r, h, seg, y) => new THREE.ConeGeometry(r, h, seg).translate(0, y, 0);
  if (theme === 'city') return [{
    gap: 9, slots: 28, x: [24, 46], size: [3, 6], tall: [4, 20],
    parts: [[box(), 'prop-a'], [new THREE.BoxGeometry(1.06, 0.035, 1.06).translate(0, 0.97, 0), 'prop-b']],
  }];
  if (theme === 'desert') return [{
    gap: 7, slots: 30, x: [7, 30], size: [0.9, 1.8],
    parts: [[SC_merge([
      cyl(0.22, 0.26, 2.3, 7, 1.15),
      cyl(0.12, 0.12, 0.5, 6, 0).rotateZ(Math.PI / 2).translate(0.4, 1.0, 0), cyl(0.13, 0.13, 0.7, 6, 1.3).translate(0.62, 0, 0),
      cyl(0.11, 0.11, 0.4, 6, 0).rotateZ(Math.PI / 2).translate(-0.35, 1.45, 0), cyl(0.12, 0.12, 0.55, 6, 1.7).translate(-0.52, 0, 0),
    ]), 'prop-a']],
  }, {
    gap: 11, slots: 20, x: [6, 34], size: [0.6, 2.2],
    parts: [[new THREE.DodecahedronGeometry(1, 0).scale(1, 0.55, 0.8).translate(0, 0.25, 0), 'prop-b']],
  }];
  if (theme === 'snow') return [{
    gap: 4.5, slots: 46, x: [7, 34], size: [1.1, 2.4],
    parts: [
      [SC_merge([cyl(0.12, 0.14, 0.6, 6, 0.3), cone(1, 1.5, 7, 1.25), cone(0.78, 1.25, 7, 1.95), cone(0.55, 1.0, 7, 2.6)]), 'prop-a'],
      [SC_merge([cone(0.3, 0.5, 7, 2.86), cone(1.02, 0.12, 7, 0.56), cone(0.8, 0.1, 7, 1.38)]), 'prop-b'],
    ],
  }];
  if (theme === 'forest') return [{
    gap: 5, slots: 42, x: [7, 30], size: [1, 2.2],
    parts: [[cyl(0.16, 0.22, 1.3, 6, 0.65), 'prop-c'], [new THREE.IcosahedronGeometry(1.05, 1).translate(0, 2.0, 0), 'prop-a']],
  }, {
    gap: 7, slots: 30, x: [9, 34], size: [0.8, 1.6],
    parts: [[cyl(0.13, 0.18, 1.0, 6, 0.5), 'prop-c'], [SC_merge([new THREE.IcosahedronGeometry(0.8, 1).translate(0, 1.6, 0), new THREE.IcosahedronGeometry(0.6, 1).translate(0.45, 2.2, 0.1)]), 'prop-b']],
  }];
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, -1.0, 0, 0.5, 0.9, 0, 3.0, -0.85], 3));
  sail.computeVertexNormals();
  return [{
    gap: 8, slots: 28, x: [6.5, 15], size: [0.8, 1.1], bob: 0.12,
    parts: [[SC_merge([cyl(0.36, 0.46, 0.7, 8, 0.1), cone(0.22, 0.7, 6, 0.8)]), 'prop-a'], [cyl(0.38, 0.38, 0.12, 8, 0.32), 'prop-b']],
  }, {
    gap: 15, slots: 14, x: [15, 42], size: [1.2, 2], bob: 0.2,
    parts: [[SC_merge([new THREE.BoxGeometry(1.1, 0.45, 3).translate(0, 0.15, 0), cyl(0.05, 0.05, 2.7, 5, 1.6)]), 'prop-c'], [SC_merge([sail]), 'prop-b']],
  }];
}

function SC_drawLabel(canvas, label, op, colors) {
  const x = canvas.getContext('2d');
  const fill = SC_GOOD_OPS[op] ? colors.good : colors.danger;
  x.clearRect(0, 0, canvas.width, canvas.height);
  x.fillStyle = fill;
  x.globalAlpha = 0.55;
  x.beginPath();
  if (x.roundRect) x.roundRect(8, 8, 240, 144, 24);
  else x.rect(8, 8, 240, 144);
  x.fill();
  x.globalAlpha = 1;
  x.lineWidth = 6;
  x.strokeStyle = fill;
  x.stroke();
  x.font = `800 92px ${colors['font-num']}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = 14;
  x.strokeStyle = colors.paper;
  x.strokeText(label, 128, 86);
  x.fillStyle = colors.ink;
  x.fillText(label, 128, 86);
}

function SC_formation() {
  const ox = new Float32Array(SC_MAX_CROWD), oz = new Float32Array(SC_MAX_CROWD);
  for (let i = 0; i < SC_MAX_CROWD; i++) {
    const r = Math.sqrt(i + 0.5), a = i * 2.39996;
    ox[i] = r * Math.cos(a);
    oz[i] = r * Math.sin(a);
  }
  return { ox, oz };
}

function SC_createWorld(canvas, overlay, colors) {
  const C = hex => new THREE.Color(hex);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  let view = SC_viewFor(0.5);
  const owned = [];
  const own = x => { owned.push(x); return x; };

  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(150, 24, 16)), own(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false })));
  sky.renderOrder = -1;
  scene.add(sky);
  const starPos = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    const a = (i * 2.39996) % (Math.PI * 2), h = 0.12 + ((i * 0.618) % 1) * 0.8;
    const r = 140, c = Math.sqrt(1 - h * h);
    starPos.set([r * c * Math.cos(a), r * h, r * c * Math.sin(a)], i * 3);
  }
  const starGeo = own(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, own(new THREE.PointsMaterial({ color: C(colors.ink), size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7, depthWrite: false })));
  scene.add(stars);
  scene.fog = new THREE.Fog(0, 38, 100);
  const hemi = new THREE.HemisphereLight(0, 0, 0.9);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(C(colors.ink), 0.35);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(C(colors.ink), 0.75);
  sun.position.set(-4, 10, 6);
  scene.add(sun);

  const groundMat = own(new THREE.MeshLambertMaterial());
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(400, 400)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  scene.add(ground);

  const blobCanvas = SC_canvas(64, 64);
  const bx = blobCanvas.getContext('2d');
  const bg = bx.createRadialGradient(32, 32, 0, 32, 32, 32);
  bg.addColorStop(0, colors.paper);
  bg.addColorStop(1, 'transparent');
  bx.fillStyle = bg;
  bx.fillRect(0, 0, 64, 64);
  const blobGeo = own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const blobMat = own(new THREE.MeshBasicMaterial({ map: own(new THREE.CanvasTexture(blobCanvas)), transparent: true, opacity: 0.6, depthWrite: false }));
  const blob = new THREE.Mesh(blobGeo, blobMat);
  const enemyBlob = new THREE.Mesh(blobGeo, blobMat);
  scene.add(blob, enemyBlob);

  // One InstancedMesh per body part per crowd (8 draw calls, 9 with the enemy's horn).
  const makeCrowd = (body, deep, horn) => {
    const shades = { body: C(body), deep: C(deep), eye: C(colors.eye) };
    const meshes = {};
    for (const [name, [geo, shade]] of Object.entries(SC_bodyParts(horn))) {
      if (!owned.includes(geo)) own(geo);
      const m = new THREE.InstancedMesh(geo, own(new THREE.MeshLambertMaterial({ color: shades[shade], emissive: shades[shade].clone().multiplyScalar(0.18), transparent: true })), SC_MAX_CROWD);
      m.renderOrder = 2;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      scene.add(m);
      meshes[name] = m;
    }
    const phase = new Float32Array(SC_MAX_CROWD), stride = new Float32Array(SC_MAX_CROWD);
    for (let i = 0; i < SC_MAX_CROWD; i++) {
      const h = Math.sin(i * 91.7) * 43758.5453;
      phase[i] = (h - Math.floor(h)) * Math.PI * 2;
      stride[i] = 0.9 + ((i * 0.618) % 1) * 0.2;
    }
    return { meshes, list: Object.values(meshes), scales: new Float32Array(SC_MAX_CROWD), phase, stride, spacing: 0.5, yaw: horn ? Math.PI : 0 };
  };
  const crowd = makeCrowd(colors.accent, colors['accent-deep'], false);
  const foe = makeCrowd(colors.enemy, colors['enemy-deep'], true);

  const labels = new Map();
  const labelTexture = (label, op) => {
    if (labels.has(label)) return labels.get(label);
    const c = SC_canvas(256, 160);
    SC_drawLabel(c, label, op, colors);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = maxAniso;
    labels.set(label, { tex, op });
    return labels.get(label);
  };
  const redrawLabels = () => labels.forEach(({ tex, op }, label) => { SC_drawLabel(tex.image, label, op, colors); tex.needsUpdate = true; });

  const panelGeo = own(new THREE.PlaneGeometry(SC_ROAD_W / 2 - 0.35, 2));
  const postGeo = own(new THREE.BoxGeometry(0.18, 2.8, 0.18));
  const barGeo = own(new THREE.BoxGeometry(SC_ROAD_W + 0.2, 0.22, 0.22));
  const spikeGeo = own(new THREE.ConeGeometry(0.16, 0.45, 6));
  const railMat = own(new THREE.MeshLambertMaterial());
  const spikeMat = own(new THREE.MeshLambertMaterial({ color: C(colors.danger) }));
  const hazardMat = own(new THREE.MeshBasicMaterial({ color: C(colors.danger), transparent: true, opacity: 0.28, depthWrite: false }));
  const padMat = own(new THREE.MeshLambertMaterial());
  const shared = new Set([panelGeo, postGeo, barGeo, spikeGeo, railMat, spikeMat, hazardMat, padMat]);

  const dummy = new THREE.Object3D();
  const base = new THREE.Matrix4(), part = new THREE.Matrix4(), out = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const form = SC_formation();

  const mkLabel = cls => {
    const el = document.createElement('div');
    el.setAttribute('data-scene-label', cls);
    Object.assign(el.style, {
      position: 'absolute', left: 0, top: 0, padding: '2px 12px', borderRadius: '12px', pointerEvents: 'none',
      background: 'color-mix(in srgb, var(--paper) 72%, transparent)', color: cls === 'crowd' ? 'var(--ink)' : 'var(--ink-soft)',
      fontFamily: 'var(--font-num)', fontWeight: 800, fontSize: cls === 'crowd' ? '30px' : '24px', lineHeight: 1.2,
      fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', willChange: 'transform', display: 'none',
    });
    const num = document.createElement('span');
    num.style.display = 'inline-block';
    el.appendChild(num);
    overlay.appendChild(el);
    return { el, num, text: '', value: NaN, x: NaN, y: NaN, below: null, shown: false };
  };
  const crowdLabel = mkLabel('crowd');
  const enemyLabel = mkLabel('enemy');

  // Theme: sky, fog, light, ground, rail and pad colours, road texture, roadside props. Rebuilt only when the theme changes.
  let themeName = null, themeRes = null;
  function disposeTheme() {
    if (!themeRes) return;
    for (const k of themeRes.kinds) for (const m of k.meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose && m.dispose(); }
    themeRes.skyTex.dispose();
    themeRes.roadTex.dispose();
    themeRes = null;
  }
  function applyTheme(name) {
    disposeTheme();
    const t = colors.themes[name];
    const skyCanvas = SC_canvas(2, 256);
    const sx = skyCanvas.getContext('2d');
    const grad = sx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, t['sky-top']);
    grad.addColorStop(0.3, t['sky-top']);
    grad.addColorStop(0.46, t['sky-horizon']);
    grad.addColorStop(0.5, t['sky-glow']);
    grad.addColorStop(0.56, t.fog);
    grad.addColorStop(1, t.ground);
    sx.fillStyle = grad;
    sx.fillRect(0, 0, 2, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    sky.material.map = skyTex;
    sky.material.needsUpdate = true;
    scene.background = C(t['sky-top']);
    scene.fog.color.set(t.fog);
    hemi.color.set(t['sky-horizon']);
    hemi.groundColor.set(t.ground);
    // Daylight themes have bright sky and ground colours; dim the lights so the crowds keep their colour.
    const lit = name === 'city' ? 1 : 0.72;
    hemi.intensity = 0.9 * lit;
    ambient.intensity = 0.35 * lit;
    sun.intensity = 0.75 * lit;
    groundMat.color.set(t.ground);
    ground.position.y = name === 'sea' ? -1.2 : -0.05;
    railMat.color.set(t.rail);
    padMat.color.set(t['lane-edge']);
    stars.visible = name === 'city';

    const roadCanvas = SC_canvas(64, 256);
    const rx = roadCanvas.getContext('2d');
    rx.fillStyle = t.lane;
    rx.fillRect(0, 0, 64, 256);
    rx.fillStyle = t['lane-edge'];
    rx.fillRect(30, 0, 4, 128);
    rx.fillRect(0, 0, 3, 256);
    rx.fillRect(61, 0, 3, 256);
    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = maxAniso;

    const kinds = SC_themeKinds(name).map(k => {
      const meshes = k.parts.map(([geo, shade]) => {
        const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: C(t[shade]), side: THREE.DoubleSide }), k.slots * 2);
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(m);
        return m;
      });
      return { ...k, meshes, k0: NaN };
    });
    themeRes = { kinds, skyTex, roadTex };
    themeName = name;
  }

  const hash = k => { const x = Math.sin(k * 127.1) * 43758.5453; return x - Math.floor(x); };
  function placeProps(cz) {
    for (const k of themeRes.kinds) {
      const k0 = Math.floor((-cz - 14) / k.gap);
      if (k0 === k.k0 && !k.bob) continue;
      k.k0 = k0;
      for (let j = 0; j < k.slots; j++) {
        const n = k0 + j;
        for (let side = 0; side < 2; side++) {
          const h1 = hash(n * 2 + side + k.gap * 31), h2 = hash(n * 5 + side * 3 + k.gap), h3 = hash(n * 11 + side * 7);
          const s = k.size[0] + h2 * (k.size[1] - k.size[0]);
          dummy.position.set((side ? 1 : -1) * (view.side + k.x[0] + h1 * (k.x[1] - k.x[0])), k.bob ? Math.sin(time * 1.6 + n) * k.bob : 0, -n * k.gap - h3 * k.gap * 0.8);
          dummy.rotation.set(0, k.tall ? 0 : h3 * Math.PI * 2, 0);
          if (k.tall) dummy.scale.set(s, k.tall[0] + h3 * (k.tall[1] - k.tall[0]), s * (0.7 + h1 * 0.5));
          else dummy.scale.setScalar(s);
          dummy.updateMatrix();
          for (const m of k.meshes) m.setMatrixAt(j * 2 + side, dummy.matrix);
        }
      }
      for (const m of k.meshes) m.instanceMatrix.needsUpdate = true;
    }
  }

  let stageObj = null, stageGroup = null, gateMats = [], gateRows = null, passedRows = [], seenPassed = 0;
  let width = 1, height = 1, camX = 0, time = 0;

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

  function buildStage(st) {
    disposeStage();
    const want = GateStage.theme(st.n);
    if (want !== themeName) applyTheme(want);
    const g = new THREE.Group();
    const L = st.length + 70;
    const roadTex = themeRes.roadTex;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(SC_ROAD_W, L), new THREE.MeshLambertMaterial({ map: roadTex }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, 20 - L / 2);
    roadTex.repeat.set(1, L / 12);
    g.add(road);
    if (want === 'sea') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(SC_ROAD_W + 0.6, 1.2, L), railMat);
      deck.position.set(0, -0.62, 20 - L / 2);
      g.add(deck);
    }
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, L), railMat);
      rail.position.set(side * (SC_ROAD_W / 2 + 0.15), 0.25, 20 - L / 2);
      g.add(rail);
    }
    const posts = new THREE.InstancedMesh(postGeo, railMat, st.gates.length * 3);
    const bars = new THREE.InstancedMesh(barGeo, railMat, st.gates.length);
    posts.frustumCulled = bars.frustumCulled = false;
    gateRows = { posts, bars, hidden: st.gates.map(() => 1) };
    gateMats = st.gates.map((gate, i) => {
      const z = -gate.y;
      [-1, 0, 1].forEach((k, j) => { dummy.position.set(k * SC_ROAD_W / 2, 1.4, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); posts.setMatrixAt(i * 3 + j, dummy.matrix); });
      dummy.position.set(0, 2.8, z);
      dummy.updateMatrix();
      bars.setMatrixAt(i, dummy.matrix);
      const mats = {};
      for (const side of ['left', 'right']) {
        const { tex } = labelTexture(RC_label(gate[side]), gate[side].op);
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
        const panel = new THREE.Mesh(panelGeo, mat);
        panel.position.set((side === 'left' ? -1 : 1) * SC_ROAD_W / 4, 1.3, z);
        g.add(panel);
        mats[side] = mat;
        mats[side + 'Panel'] = panel;
      }
      return mats;
    });
    g.add(posts, bars);

    let spikes = 0;
    const rows = st.hazards.map(h => Math.max(1, Math.floor(h.length / 0.7)));
    rows.forEach(r => { spikes += r * 6; });
    const spikeMesh = new THREE.InstancedMesh(spikeGeo, spikeMat, Math.max(1, spikes));
    spikeMesh.frustumCulled = false;
    let s = 0;
    st.hazards.forEach((h, k) => {
      const x0 = h.side === 'left' ? -SC_ROAD_W / 2 : 0;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(SC_ROAD_W / 2, h.length), hazardMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(x0 + SC_ROAD_W / 4, 0.02, -(h.y + h.length / 2));
      g.add(strip);
      for (let r = 0; r < rows[k]; r++) for (let c = 0; c < 6; c++) {
        dummy.position.set(x0 + 0.35 + c * 0.66, 0.22, -(h.y + 0.35 + r * 0.7));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        spikeMesh.setMatrixAt(s++, dummy.matrix);
      }
    });
    spikeMesh.count = s;
    g.add(spikeMesh);

    const finish = new THREE.Mesh(new THREE.PlaneGeometry(SC_ROAD_W, 0.4).rotateX(-Math.PI / 2), padMat);
    finish.position.set(0, 0.03, -st.length);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.2, 32), padMat);
    pad.position.set(0, 0.1, -st.length - 3.2);
    g.add(finish, pad);

    scene.add(g);
    stageGroup = g;
    stageObj = st;
    passedRows = st.gates.map(() => null);
    seenPassed = 0;
    foe.scales.fill(0);
  }

  const setPart = (mesh, i, local) => { out.multiplyMatrices(base, local); mesh.setMatrixAt(i, out); };
  const swing = (mesh, i, pivot, sideX, angle) => {
    part.makeRotationX(angle);
    part.setPosition(sideX * pivot[0], pivot[1], pivot[2]);
    setPart(mesh, i, part);
  };
  const fixed = {
    torso: new THREE.Matrix4(), head: new THREE.Matrix4(), horn: new THREE.Matrix4(),
    eyeL: new THREE.Matrix4().makeTranslation(-0.068, 1.03, -0.158), eyeR: new THREE.Matrix4().makeTranslation(0.068, 1.03, -0.158),
  };

  function placeCrowd(c, n, cx, cz, dt, run, stand) {
    const shown = Math.min(n, SC_MAX_CROWD);
    const want = Math.min(0.55, (stand ? 2.4 : 1.8) / Math.sqrt(Math.max(shown, 1)));
    c.spacing += (want - c.spacing) * Math.min(1, dt * 4);
    const sp = c.spacing;
    const reach = sp * Math.sqrt(Math.max(shown, 1));
    const x = stand ? cx : Math.max(-SC_ROAD_W / 2 + reach + 0.2, Math.min(SC_ROAD_W / 2 - reach - 0.2, cx));
    const m = c.meshes;
    let top = 0;
    for (let i = 0; i < SC_MAX_CROWD; i++) {
      const target = i < shown ? 1 : 0;
      c.scales[i] += (target - c.scales[i]) * Math.min(1, dt * 9);
      if (c.scales[i] < 0.02 && target === 0) { c.scales[i] = 0; continue; }
      top = i + 1;
      const ph = time * (run ? 11 : 2.2) * c.stride[i] + c.phase[i];
      const sw = Math.sin(ph);
      dummy.position.set(x + form.ox[i] * sp, (run ? Math.abs(Math.cos(ph)) * 0.07 : 0) + (stand ? 0.2 : 0), cz + form.oz[i] * sp * 0.8);
      dummy.rotation.set(run ? -0.12 : 0, c.yaw + (stand ? Math.sin(ph * 0.5) * 0.15 : 0), 0);
      dummy.scale.setScalar(c.scales[i] * SC_FIGURE);
      dummy.updateMatrix();
      base.copy(dummy.matrix);
      const legA = run ? sw * 0.75 : 0, armA = run ? -sw * 0.7 : sw * 0.12;
      setPart(m.torso, i, fixed.torso);
      setPart(m.head, i, fixed.head);
      swing(m.legL, i, SC_HIP, -1, legA);
      swing(m.legR, i, SC_HIP, 1, -legA);
      swing(m.armL, i, SC_SHOULDER, -1, armA);
      swing(m.armR, i, SC_SHOULDER, 1, -armA);
      setPart(m.eyeL, i, fixed.eyeL);
      setPart(m.eyeR, i, fixed.eyeR);
      if (m.horn) setPart(m.horn, i, fixed.horn);
    }
    for (const mesh of c.list) { mesh.count = top; mesh.instanceMatrix.needsUpdate = true; }
    return { x, reach };
  }

  function setLabel(label, value) {
    if (value === label.value) return;
    const before = label.value;
    label.value = value;
    label.num.textContent = String(value);
    if (Number.isFinite(before) && label.num.animate) {
      label.num.animate([
        { transform: 'scale(1.3)', color: value > before ? 'var(--good)' : 'var(--danger)' },
        { transform: 'scale(1)', color: 'inherit' },
      ], { duration: 320, easing: 'ease-out' });
    }
  }

  // Projects a world point; returns false when it is off screen. Writes the pixel position into label.px/py.
  function project(label, wx, wy, wz) {
    v.set(wx, wy, wz).project(camera);
    const on = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
    if (on !== label.shown) { label.el.style.display = on ? 'block' : 'none'; label.shown = on; }
    label.px = Math.round((v.x + 1) / 2 * width);
    label.py = Math.round((1 - v.y) / 2 * height);
    return on;
  }

  // below = true hangs the label under its anchor instead of above it.
  function moveLabel(label, below) {
    const px = label.px, py = label.py;
    if (px !== label.x || py !== label.y || below !== label.below) {
      label.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, ${below ? '0' : '-100%'})`;
      label.x = px;
      label.y = py;
      label.below = below;
    }
  }

  function frame(run, fx, dt, paused) {
    if (!paused) time += dt;
    const st = run.stage;
    if (st !== stageObj) buildStage(st);

    let count = run.count, enemy = st.enemy;
    if (fx.clashStart !== null) {
      const p = Math.min(1, (performance.now() - fx.clashStart) / fx.clashMs);
      const k = Math.floor(p * Math.min(count, enemy));
      count -= k;
      enemy -= k;
    }

    while (seenPassed < run.passed) { passedRows[seenPassed] = { at: time, side: run.x < 0.5 ? 'left' : 'right' }; seenPassed++; }
    let rowsChanged = false;
    for (let i = 0; i < gateMats.length; i++) {
      // Opaque until the crowd passes through; then the chosen panel pulses and the row fades out.
      // Figures draw after the panels (renderOrder) and the count label is DOM, so a panel never hides them.
      const f = passedRows[i];
      const t = f ? (time - f.at) / SC_GATE_FADE_S : 0;
      const alpha = Math.max(0, 1 - t);
      const m = gateMats[i];
      m.left.opacity = m.right.opacity = alpha;
      m.leftPanel.scale.setScalar(1);
      m.rightPanel.scale.setScalar(1);
      if (f && alpha > 0) m[f.side + 'Panel'].scale.setScalar(1 + 0.18 * Math.sin(Math.PI * Math.min(1, t * 2)));
      m.leftPanel.visible = m.rightPanel.visible = alpha > 0;
      const shown = Math.round(alpha * 20) / 20;
      if (shown !== gateRows.hidden[i]) {
        gateRows.hidden[i] = shown;
        rowsChanged = true;
        const z = -st.gates[i].y;
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(shown, shown, shown);
        [-1, 0, 1].forEach((k, j) => { dummy.position.set(k * SC_ROAD_W / 2, 1.4, z); dummy.updateMatrix(); gateRows.posts.setMatrixAt(i * 3 + j, dummy.matrix); });
        dummy.position.set(0, 2.8, z);
        dummy.updateMatrix();
        gateRows.bars.setMatrixAt(i, dummy.matrix);
      }
    }
    if (rowsChanged) { gateRows.posts.instanceMatrix.needsUpdate = true; gateRows.bars.instanceMatrix.needsUpdate = true; }

    const cz = -run.y;
    const moving = !paused && run.status === 'running';
    const mine = placeCrowd(crowd, count, (run.x - 0.5) * SC_ROAD_W, cz, paused ? 0 : dt, moving, false);
    blob.position.set(mine.x, 0.02, cz);
    blob.scale.setScalar(mine.reach * 2.6 + 0.8);
    const ez = -st.length - 3.2;
    const theirs = placeCrowd(foe, enemy, 0, ez, paused ? 0 : dt, false, true);
    enemyBlob.position.set(0, 0.21, ez);
    enemyBlob.scale.setScalar(theirs.reach * 2.6 + 0.8);

    camX += (mine.x * 0.55 - camX) * Math.min(1, dt * 4);
    camera.position.set(camX, view.up, cz + view.back);
    camera.lookAt(camX * 0.6, 0, cz - view.ahead);
    ground.position.z = cz - 100;
    sky.position.set(camera.position.x, 0, camera.position.z);
    stars.position.copy(sky.position);
    placeProps(cz);

    setLabel(crowdLabel, count);
    setLabel(enemyLabel, enemy);
    // Near the end the crowd number hangs under the crowd so it never covers the enemy pad.
    const below = st.length - run.y < 8;
    const crowdOn = below ? project(crowdLabel, mine.x, 0, cz + mine.reach * 0.8 + 0.4) : project(crowdLabel, mine.x, 1.1 + SC_FIGURE, cz);
    const enemyOn = project(enemyLabel, 0, 1.5 + SC_FIGURE, ez);
    if (crowdOn) moveLabel(crowdLabel, below);
    if (enemyOn) moveLabel(enemyLabel, false);
    renderer.render(scene, camera);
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
  }

  function dispose() {
    disposeStage();
    disposeTheme();
    for (const c of [crowd, foe]) c.list.forEach(m => m.dispose && m.dispose());
    labels.forEach(({ tex }) => tex.dispose());
    labels.clear();
    owned.forEach(x => x.dispose());
    crowdLabel.el.remove();
    enemyLabel.el.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  const setView = next => { view = { side: 0, ...next }; camera.fov = next.fov; camera.updateProjectionMatrix(); };
  return { renderer, frame, resize, dispose, redrawLabels, setView, theme: () => themeName };
}

// Portrait looks far down the road; wide screens pull the camera in so the crowd stays large and the edges stay clear.
function SC_viewFor(aspect) {
  if (aspect < 0.75) return { fov: 62, up: 8.6, back: 9, ahead: 12, side: 0 };
  if (aspect < 1.3) return { fov: 52, up: 8, back: 9.5, ahead: 11, side: 4 };
  if (aspect > 1.9) return { fov: 46, up: 6.5, back: 8, ahead: 6, side: 20 };
  return { fov: 50, up: 8, back: 11, ahead: 13, side: 20 };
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
    let last = performance.now();
    const loop = now => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (runRef.current) world.frame(runRef.current, fxRef.current, dt, pausedRef.current);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', lost);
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

Object.assign(window, { RunScene: React.memo(RunScene), SC_canUse3D });
