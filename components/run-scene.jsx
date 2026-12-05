const SC_ROAD_W = 8;
const SC_MAX_CROWD = 150;
const SC_COLOR_NAMES = ['sky-top', 'sky-horizon', 'sky-glow', 'tower', 'ground', 'rail', 'lane', 'lane-edge', 'ink', 'paper', 'accent', 'good', 'danger', 'enemy', 'font-num'];
const SC_GOOD_OPS = { '+': true, '*': true };
const SC_FIGURE = 0.75;
const SC_TOWER_GAP = 9;
const SC_TOWERS = 28;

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
  return Object.fromEntries(SC_COLOR_NAMES.map(n => [n, css.getPropertyValue('--' + n).trim()]));
}

function SC_canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// One draw call per crowd: body capsule and head sphere merged into a single geometry.
function SC_figureGeometry() {
  const body = new THREE.CapsuleGeometry(0.17, 0.36, 2, 7).translate(0, 0.35, 0);
  const head = new THREE.SphereGeometry(0.15, 8, 6).translate(0, 0.86, 0);
  const pos = [], nor = [], idx = [];
  let base = 0;
  for (const g of [body, head]) {
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (const v of g.index.array) idx.push(v + base);
    base += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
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
  const C = name => new THREE.Color(colors[name]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  const owned = [];
  const own = x => { owned.push(x); return x; };

  // Sky dome around the camera: dark zenith, glow at the horizon (uv.y = 0.5).
  const skyCanvas = SC_canvas(2, 256);
  const sx = skyCanvas.getContext('2d');
  const grad = sx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, colors['sky-top']);
  grad.addColorStop(0.32, colors['sky-top']);
  grad.addColorStop(0.46, colors['sky-horizon']);
  grad.addColorStop(0.5, colors['sky-glow']);
  grad.addColorStop(0.56, colors['sky-horizon']);
  grad.addColorStop(1, colors.ground);
  sx.fillStyle = grad;
  sx.fillRect(0, 0, 2, 256);
  scene.background = C('sky-top');
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(150, 24, 16)),
    own(new THREE.MeshBasicMaterial({ map: own(new THREE.CanvasTexture(skyCanvas)), side: THREE.BackSide, fog: false, depthWrite: false })));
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
  const stars = new THREE.Points(starGeo, own(new THREE.PointsMaterial({ color: C('ink'), size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7, depthWrite: false })));
  scene.add(stars);
  const towers = new THREE.InstancedMesh(own(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), own(new THREE.MeshLambertMaterial({ color: C('tower') })), SC_TOWERS * 2);
  towers.frustumCulled = false;
  towers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(towers);
  const towerHash = k => { const x = Math.sin(k * 127.1) * 43758.5453; return x - Math.floor(x); };
  scene.fog = new THREE.Fog(C('sky-horizon'), 38, 100);
  scene.add(new THREE.HemisphereLight(C('sky-horizon'), C('ground'), 0.9));
  scene.add(new THREE.AmbientLight(C('ink'), 0.35));
  const sun = new THREE.DirectionalLight(C('ink'), 0.75);
  sun.position.set(-4, 10, 6);
  scene.add(sun);

  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(400, 400)), own(new THREE.MeshLambertMaterial({ color: C('ground') })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  scene.add(ground);

  const roadCanvas = SC_canvas(64, 256);
  const rx = roadCanvas.getContext('2d');
  rx.fillStyle = colors.lane;
  rx.fillRect(0, 0, 64, 256);
  rx.fillStyle = colors['lane-edge'];
  rx.fillRect(30, 0, 4, 128);
  rx.fillRect(0, 0, 3, 256);
  rx.fillRect(61, 0, 3, 256);
  const roadTex = own(new THREE.CanvasTexture(roadCanvas));
  roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.anisotropy = maxAniso;

  const blobCanvas = SC_canvas(64, 64);
  const bx = blobCanvas.getContext('2d');
  const bg = bx.createRadialGradient(32, 32, 0, 32, 32, 32);
  bg.addColorStop(0, colors.paper);
  bg.addColorStop(1, 'transparent');
  bx.fillStyle = bg;
  bx.fillRect(0, 0, 64, 64);
  const blobTex = own(new THREE.CanvasTexture(blobCanvas));
  const blobGeo = own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const blobMat = own(new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.7, depthWrite: false }));
  const blob = new THREE.Mesh(blobGeo, blobMat);
  const enemyBlob = new THREE.Mesh(blobGeo, blobMat);
  scene.add(blob, enemyBlob);

  const figure = own(SC_figureGeometry());
  const crowdMesh = new THREE.InstancedMesh(figure, own(new THREE.MeshLambertMaterial({ color: C('accent') })), SC_MAX_CROWD);
  const enemyMesh = new THREE.InstancedMesh(figure, own(new THREE.MeshLambertMaterial({ color: C('enemy') })), SC_MAX_CROWD);
  for (const m of [crowdMesh, enemyMesh]) {
    m.material.transparent = true;
    m.renderOrder = 2;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    scene.add(m);
  }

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
  const railMat = own(new THREE.MeshLambertMaterial({ color: C('rail') }));
  const spikeMat = own(new THREE.MeshLambertMaterial({ color: C('danger') }));
  const hazardMat = own(new THREE.MeshBasicMaterial({ color: C('danger'), transparent: true, opacity: 0.28, depthWrite: false }));
  const padMat = own(new THREE.MeshLambertMaterial({ color: C('lane-edge') }));

  const dummy = new THREE.Object3D();
  const v = new THREE.Vector3();
  const form = SC_formation();
  const crowdState = { scales: new Float32Array(SC_MAX_CROWD), spacing: 0.5 };
  const enemyState = { scales: new Float32Array(SC_MAX_CROWD), spacing: 0.5 };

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
    return { el, num, text: '', value: NaN, x: NaN, y: NaN, shown: false };
  };
  const crowdLabel = mkLabel('crowd');
  const enemyLabel = mkLabel('enemy');

  let stageObj = null, stageGroup = null, gateMats = [], gateRows = null, passedRows = [], seenPassed = 0;
  let width = 1, height = 1, camX = 0, time = 0;

  function disposeStage() {
    if (!stageGroup) return;
    scene.remove(stageGroup);
    stageGroup.traverse(o => {
      if (o.geometry && ![panelGeo, postGeo, barGeo, spikeGeo].includes(o.geometry)) o.geometry.dispose();
      if (o.material && ![railMat, spikeMat, hazardMat, padMat].includes(o.material)) o.material.dispose();
      if (o.isInstancedMesh && o.dispose) o.dispose();
    });
    stageGroup = null;
  }

  function buildStage(st) {
    disposeStage();
    const g = new THREE.Group();
    const L = st.length + 70;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(SC_ROAD_W, L), new THREE.MeshLambertMaterial({ map: roadTex }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, 20 - L / 2);
    roadTex.repeat.set(1, L / 12);
    g.add(road);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, L), railMat);
      rail.position.set(side * (SC_ROAD_W / 2 + 0.15), 0.25, 20 - L / 2);
      g.add(rail);
    }
    const posts = new THREE.InstancedMesh(postGeo, railMat, st.gates.length * 3);
    const bars = new THREE.InstancedMesh(barGeo, railMat, st.gates.length);
    posts.frustumCulled = bars.frustumCulled = false;
    gateRows = { posts, bars, hidden: st.gates.map(() => false) };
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
    enemyState.scales.fill(0);
  }

  function placeCrowd(mesh, state, n, cx, cz, dt, run, stand) {
    const shown = Math.min(n, SC_MAX_CROWD);
    const want = Math.min(0.55, (stand ? 2.4 : 1.8) / Math.sqrt(Math.max(shown, 1)));
    state.spacing += (want - state.spacing) * Math.min(1, dt * 4);
    const sp = state.spacing;
    const size = SC_FIGURE;
    const reach = sp * Math.sqrt(Math.max(shown, 1));
    const x = stand ? cx : Math.max(-SC_ROAD_W / 2 + reach + 0.2, Math.min(SC_ROAD_W / 2 - reach - 0.2, cx));
    let top = 0;
    for (let i = 0; i < SC_MAX_CROWD; i++) {
      const target = i < shown ? 1 : 0;
      state.scales[i] += (target - state.scales[i]) * Math.min(1, dt * 9);
      if (state.scales[i] < 0.02 && target === 0) { state.scales[i] = 0; continue; }
      top = i + 1;
      const phase = time * (run ? 12 : 3) + i * 1.7;
      dummy.position.set(x + form.ox[i] * sp, run ? Math.abs(Math.sin(phase)) * 0.12 : 0.2, cz + form.oz[i] * sp * 0.8);
      dummy.rotation.set(0, 0, Math.sin(phase) * (run ? 0.12 : 0.04));
      dummy.scale.setScalar(state.scales[i] * size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.count = top;
    mesh.instanceMatrix.needsUpdate = true;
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

  function moveLabel(label) {
    const px = label.px, py = label.py;
    if (px !== label.x || py !== label.y) {
      label.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
      label.x = px;
      label.y = py;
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

    while (seenPassed < run.passed) { passedRows[seenPassed] = true; seenPassed++; }
    let rowsChanged = false;
    for (let i = 0; i < gateMats.length; i++) {
      // A row fades out as it nears the crowd so it never covers the crowd or the HUD.
      const ahead = st.gates[i].y - run.y;
      const near = Math.min(1, Math.max(0, (ahead - 1.5) / 4.5));
      const f = passedRows[i];
      const m = gateMats[i];
      m.left.opacity = m.right.opacity = f ? 0 : near;
      const hide = near === 0 || !!f;
      if (hide !== gateRows.hidden[i]) {
        gateRows.hidden[i] = hide;
        rowsChanged = true;
        const z = -st.gates[i].y;
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(hide ? 0 : 1);
        [-1, 0, 1].forEach((k, j) => { dummy.position.set(k * SC_ROAD_W / 2, 1.4, z); dummy.updateMatrix(); gateRows.posts.setMatrixAt(i * 3 + j, dummy.matrix); });
        dummy.position.set(0, 2.8, z);
        dummy.updateMatrix();
        gateRows.bars.setMatrixAt(i, dummy.matrix);
      }
    }
    if (rowsChanged) { gateRows.posts.instanceMatrix.needsUpdate = true; gateRows.bars.instanceMatrix.needsUpdate = true; }

    const cz = -run.y;
    const moving = !paused && run.status === 'running';
    const crowd = placeCrowd(crowdMesh, crowdState, count, (run.x - 0.5) * SC_ROAD_W, cz, paused ? 0 : dt, moving, false);
    blob.position.set(crowd.x, 0.02, cz);
    blob.scale.setScalar(crowd.reach * 2.6 + 0.8);
    const ez = -st.length - 3.2;
    const foe = placeCrowd(enemyMesh, enemyState, enemy, 0, ez, paused ? 0 : dt, false, true);
    enemyBlob.position.set(0, 0.21, ez);
    enemyBlob.scale.setScalar(foe.reach * 2.6 + 0.8);

    camX += (crowd.x * 0.55 - camX) * Math.min(1, dt * 4);
    camera.position.set(camX, 8.6, cz + 9);
    camera.lookAt(camX * 0.6, 0, cz - 12);
    ground.position.z = cz - 100;
    sky.position.set(camera.position.x, 0, camera.position.z);
    stars.position.copy(sky.position);
    const k0 = Math.floor((-cz - 12) / SC_TOWER_GAP);
    for (let j = 0; j < SC_TOWERS; j++) {
      const k = k0 + j;
      for (let side = 0; side < 2; side++) {
        const hsh = towerHash(k * 2 + side);
        dummy.position.set((side ? 1 : -1) * (24 + hsh * 22), 0, -k * SC_TOWER_GAP - hsh * 4);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(3 + hsh * 3, 4 + towerHash(k * 7 + side) * 16, 3 + hsh * 2);
        dummy.updateMatrix();
        towers.setMatrixAt(j * 2 + side, dummy.matrix);
      }
    }
    towers.instanceMatrix.needsUpdate = true;

    setLabel(crowdLabel, count);
    setLabel(enemyLabel, enemy);
    const crowdOn = project(crowdLabel, crowd.x, 1.2 + SC_FIGURE, cz);
    const enemyOn = project(enemyLabel, 0, 1.4 + SC_FIGURE, ez);
    if (crowdOn && enemyOn) {
      // Keep the enemy number above the crowd number when they would overlap on screen.
      const h = 44;
      if (Math.abs(crowdLabel.px - enemyLabel.px) < 110 && enemyLabel.py > crowdLabel.py - h - 6) enemyLabel.py = crowdLabel.py - h - 6;
    }
    if (crowdOn) moveLabel(crowdLabel);
    if (enemyOn) moveLabel(enemyLabel);
    renderer.render(scene, camera);
  }

  function resize(w, h) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.75 ? 62 : 58;
    camera.updateProjectionMatrix();
  }

  function dispose() {
    disposeStage();
    crowdMesh.dispose && crowdMesh.dispose();
    enemyMesh.dispose && enemyMesh.dispose();
    labels.forEach(({ tex }) => tex.dispose());
    labels.clear();
    owned.forEach(x => x.dispose());
    crowdLabel.el.remove();
    enemyLabel.el.remove();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { renderer, frame, resize, dispose, redrawLabels };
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
