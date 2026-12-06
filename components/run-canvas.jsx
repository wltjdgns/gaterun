const RC_LANE_MAX = 480;
const RC_AHEAD = 30;
const RC_MAX_DOTS = 150;
const RC_SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const RC_COLOR_NAMES = ['paper', 'ink', 'crowd', 'crowd-deep', 'foe', 'foe-deep', 'foe-horn', 'eye', 'gate-good', 'gate-good-deep', 'gate-bad', 'gate-bad-deep',
  'gate-frame', 'outline', 'warn', 'warn-dark', 'steel', 'steel-dark', 'shadow', 'glass', 'castle', 'castle-deep', 'castle-door', 'crown', 'font-num'];
const RC_THEME_NAMES = ['sky-top', 'sky-horizon', 'ground', 'lane', 'lane-edge', 'mark', 'curb-a', 'curb-b', 'prop-a', 'prop-b', 'prop-c', 'prop-d'];

const RC_label = g => RC_SYMBOL[g.op] + g.v;
const RC_laneWidth = width => Math.min(width - 24, RC_LANE_MAX);
const RC_isGood = op => op === '+' || op === '*';

function RC_readColors() {
  const css = getComputedStyle(document.documentElement);
  const get = n => css.getPropertyValue('--' + n).trim();
  const colors = Object.fromEntries(RC_COLOR_NAMES.map(n => [n, get(n)]));
  colors.themes = Object.fromEntries(GateStage.THEMES.map(t => [t, Object.fromEntries(RC_THEME_NAMES.map(n => [n, get(t + '-' + n)]))]));
  return colors;
}

function RC_rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function RC_text(ctx, font, text, x, y, size, fill, outline) {
  ctx.font = `800 ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

// Runner sprites seen slightly from above: two leg poses, drawn once per colour set at 2x.
function RC_sprites(colors, foe) {
  const body = foe ? colors.foe : colors.crowd, deep = foe ? colors['foe-deep'] : colors['crowd-deep'];
  return [0, 1].map(pose => {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 52;
    const x = c.getContext('2d');
    x.fillStyle = colors.shadow;
    x.globalAlpha = 0.3;
    x.beginPath();
    x.ellipse(20, 47, 12, 4, 0, 0, Math.PI * 2);
    x.fill();
    x.globalAlpha = 1;
    x.fillStyle = deep;
    RC_rr(x, 12 + (pose ? -2 : 2), 30, 6, 16, 3); x.fill();
    RC_rr(x, 22 + (pose ? 2 : -2), 30, 6, 16, 3); x.fill();
    x.fillStyle = body;
    x.beginPath(); x.ellipse(20, 30, 9, 11, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(20, 15, 11, 0, Math.PI * 2); x.fill();
    if (foe) {
      x.fillStyle = colors['foe-horn'];
      x.beginPath(); x.moveTo(10, 10); x.lineTo(5, 1); x.lineTo(14, 6); x.fill();
      x.beginPath(); x.moveTo(30, 10); x.lineTo(35, 1); x.lineTo(26, 6); x.fill();
      x.fillStyle = colors.eye;
      x.fillRect(14, 15, 4, 5);
      x.fillRect(22, 15, 4, 5);
    } else {
      x.fillStyle = deep;
      x.beginPath(); x.ellipse(20, 5.5, 8, 3, 0, 0, Math.PI * 2); x.fill();
    }
    x.fillStyle = colors.glass;
    x.globalAlpha = 0.35;
    x.beginPath(); x.arc(16, 11, 4, 0, Math.PI * 2); x.fill();
    x.globalAlpha = 1;
    return c;
  });
}

function RC_crowd(ctx, sprites, cx, cy, n, size, maxRadius, t) {
  const shown = Math.min(n, RC_MAX_DOTS);
  const spacing = Math.min(size * 0.8, maxRadius / Math.sqrt(Math.max(shown, 1)));
  const pts = [];
  for (let i = 0; i < shown; i++) {
    const rad = spacing * Math.sqrt(i + 0.5), ang = i * 2.39996;
    pts.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang) * 0.7, i]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  const w = size, h = size * 1.3;
  for (const [x, y, i] of pts) {
    const step = Math.floor(t * 8 + i * 0.37) % 2;
    const bob = step ? 1 : 0;
    ctx.drawImage(sprites[step], x - w / 2, y - h * 0.85 - bob, w, h);
  }
  return spacing * Math.sqrt(shown) * 0.7 + h * 0.85;
}

function RC_gatePanel(ctx, colors, gate, x, y, w, h) {
  const good = RC_isGood(gate.op);
  const tint = colors[good ? 'gate-good' : 'gate-bad'], deep = colors[good ? 'gate-good-deep' : 'gate-bad-deep'];
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, tint);
  g.addColorStop(1, deep);
  ctx.fillStyle = g;
  ctx.globalAlpha *= 0.92;
  RC_rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.globalAlpha /= 0.92;
  ctx.lineWidth = 3;
  ctx.strokeStyle = colors.glass;
  ctx.stroke();
  const cx = x + w / 2, cy = y + h * 0.22, d = good ? 5 : -5;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + d);
  ctx.lineTo(cx, cy - d);
  ctx.lineTo(cx + 10, cy + d);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = colors.glass;
  ctx.stroke();
  RC_text(ctx, colors['font-num'], RC_label(gate), cx, y + h * 0.62, Math.round(h * 0.46), colors.glass, colors.outline);
}

function RC_draw(ctx, run, width, height, colors, sprites, fx, t) {
  const st = run.stage;
  const th = colors.themes[GateStage.theme(st.n)];
  const laneW = RC_laneWidth(width);
  const laneX = (width - laneW) / 2;
  const half = laneW / 2;
  const playerY = height * 0.78;
  const unit = playerY / RC_AHEAD;
  const toY = wy => playerY - (wy - run.y) * unit;
  const scroll = run.y * unit;

  ctx.fillStyle = th.ground;
  ctx.fillRect(0, 0, width, height);
  const propGap = 70;
  for (let k = -1; k < height / propGap + 2; k++) {
    const n = Math.floor(scroll / propGap) - k;
    const y = (scroll % propGap) + k * propGap;
    for (const side of [0, 1]) {
      const h = Math.abs(Math.sin(n * 12.9898 + side * 78.233)) % 1;
      const room = laneX - 10;
      if (room < 20) continue;
      const x = side ? laneX + laneW + 10 + h * (room - 20) + 10 : laneX - 10 - h * (room - 20) - 10;
      ctx.fillStyle = h > 0.5 ? th['prop-a'] : th['prop-b'];
      ctx.beginPath();
      ctx.arc(x, y, 10 + h * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors.glass;
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.arc(x - 4, y - 4, 4 + h * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.fillStyle = th.lane;
  ctx.fillRect(laneX, 0, laneW, height);
  ctx.fillStyle = th.mark;
  ctx.fillRect(laneX + 5, 0, 3, height);
  ctx.fillRect(laneX + laneW - 8, 0, 3, height);
  const dash = unit * 2;
  const off = ((scroll % (dash * 2)) + dash * 2) % (dash * 2);
  for (let y = -dash * 2 + off; y < height; y += dash * 2) { RC_rr(ctx, laneX + half - 3, y, 6, dash, 3); ctx.fill(); }
  const curb = unit;
  const coff = ((scroll % (curb * 2)) + curb * 2) % (curb * 2);
  for (let y = -curb * 2 + coff, k = 0; y < height; y += curb, k++) {
    ctx.fillStyle = k % 2 ? th['curb-a'] : th['curb-b'];
    ctx.fillRect(laneX - 6, y, 6, curb);
    ctx.fillRect(laneX + laneW, y, 6, curb);
  }

  for (const h of st.hazards) {
    const top = toY(h.y + h.length), bottom = toY(h.y);
    if (bottom < 0 || top > height) continue;
    const x0 = laneX + (h.side === 'left' ? 0 : half);
    ctx.fillStyle = colors['warn-dark'];
    ctx.fillRect(x0 + 4, top, half - 8, bottom - top);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 4, top, half - 8, bottom - top);
    ctx.clip();
    ctx.fillStyle = colors.warn;
    for (let y = top - 20; y < bottom; y += 16) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + 12, y); ctx.lineTo(x0 + 24, y + 12); ctx.lineTo(x0 + 12, y + 12); ctx.fill(); }
    ctx.restore();
    const rows = Math.max(1, Math.round(h.length / 1.6));
    for (let r = 0; r < rows; r++) {
      const cy = toY(h.y + (r + 0.5) * h.length / rows);
      const cx = x0 + half / 2 + Math.sin(t * 2.2 + r * 1.7 + h.y) * (half / 2 - 22);
      const rad = Math.min(16, unit * 0.6);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 10);
      ctx.fillStyle = colors.steel;
      ctx.beginPath();
      for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, rr = k % 2 ? rad * 0.72 : rad; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.fill();
      ctx.fillStyle = colors['gate-bad'];
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const gateH = Math.max(46, Math.min(66, unit * 2.8));
  st.gates.forEach((g, i) => {
    const cy = toY(g.y);
    if (cy < -gateH || cy > height + gateH) return;
    ctx.globalAlpha = i < run.passed ? 0.25 : 1;
    [['left', laneX], ['right', laneX + half]].forEach(([side, x0]) => RC_gatePanel(ctx, colors, g[side], x0 + 8, cy - gateH / 2, half - 16, gateH));
    ctx.fillStyle = colors['gate-frame'];
    for (const x of [laneX, laneX + half, laneX + laneW]) { ctx.beginPath(); ctx.arc(x, cy, 7, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = colors.outline; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.globalAlpha = 1;
  });

  let count = run.count, enemy = st.enemy;
  if (fx && fx.clashStart !== null) {
    const k = Math.floor(Math.min(1, (performance.now() - fx.clashStart) / fx.clashMs) * Math.min(count, enemy));
    count -= k;
    enemy -= k;
  }
  const enemyY = toY(st.length);
  if (enemyY > -160 && enemyY < height + 80) {
    ctx.fillStyle = colors.castle;
    RC_rr(ctx, laneX - 10, enemyY - 150, laneW + 20, 42, 8);
    ctx.fill();
    ctx.fillStyle = colors['castle-door'];
    RC_rr(ctx, laneX + half - 26, enemyY - 140, 52, 32, [16, 16, 0, 0]);
    ctx.fill();
    ctx.fillStyle = colors['castle-deep'];
    ctx.beginPath();
    ctx.ellipse(laneX + half, enemyY - 40, half * 0.8, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    const top = enemy > 0 ? RC_crowd(ctx, sprites.foe, laneX + half, enemyY - 40, enemy, 20, laneW * 0.3, t * 0.5) : 0;
    RC_text(ctx, colors['font-num'], String(enemy), laneX + half, enemyY - 40 - top - 16, 28, colors.foe, colors.glass);
  }
  const crowdX = laneX + Math.min(1, Math.max(0, run.x)) * laneW;
  if (count > 0) {
    const reach = RC_crowd(ctx, sprites.crowd, crowdX, playerY, count, Math.min(24, laneW / 18), half * 0.45, run.status === 'running' ? t : 0);
    const label = String(count), ly = playerY - reach - 18;
    ctx.font = `800 26px ${colors['font-num']}`;
    const lw = ctx.measureText(label).width + 26;
    ctx.fillStyle = colors.outline;
    RC_rr(ctx, crowdX - lw / 2, ly - 16, lw, 34, 17);
    ctx.fill();
    ctx.fillStyle = colors.crowd;
    RC_rr(ctx, crowdX - lw / 2 + 2, ly - 16, lw - 4, 30, 15);
    ctx.fill();
    RC_text(ctx, colors['font-num'], label, crowdX, ly - 1, 26, colors.glass, colors.outline);
  }
}

function RunCanvas({ runRef, fxRef, width, height }) {
  const ref = React.useRef(null);
  const sizeRef = React.useRef({ width, height });
  sizeRef.current = { width, height };

  React.useEffect(() => {
    const canvas = ref.current;
    let colors, sprites, raf;
    const read = () => {
      colors = RC_readColors();
      sprites = { crowd: RC_sprites(colors, false), foe: RC_sprites(colors, true) };
    };
    read();
    window.addEventListener('jikeho-theme', read);
    const loop = now => {
      raf = requestAnimationFrame(loop);
      const { width: w, height: h } = sizeRef.current;
      const run = runRef.current;
      if (!run || w <= 0 || h <= 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      RC_draw(ctx, run, w, h, colors, sprites, fxRef && fxRef.current, now / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('jikeho-theme', read); };
  }, []);

  return <canvas ref={ref} data-run-canvas style={{ display: 'block', width, height }} />;
}

// Still hero picture for screens without WebGL: sky, ground, a road in perspective and a small group of runners.
function RC_drawHero(canvas, stage, mood, count) {
  const colors = RC_readColors();
  const th = colors.themes[GateStage.theme(stage)];
  const w = canvas.clientWidth || 360, h = canvas.clientHeight || 160, dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.5);
  g.addColorStop(0, th['sky-top']);
  g.addColorStop(1, th['sky-horizon']);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = th.ground;
  ctx.fillRect(0, h * 0.45, w, h);
  ctx.fillStyle = th.lane;
  ctx.beginPath();
  ctx.moveTo(w * 0.45, h * 0.45);
  ctx.lineTo(w * 0.55, h * 0.45);
  ctx.lineTo(w * 0.95, h);
  ctx.lineTo(w * 0.05, h);
  ctx.fill();
  const sprites = RC_sprites(colors, false);
  RC_crowd(ctx, sprites, w / 2, h * 0.8, Math.min(count, 20), Math.min(34, h * 0.2), h * 0.25, mood === 'run' ? 0.3 : 0);
}

Object.assign(window, { RunCanvas, RC_laneWidth, RC_label, RC_drawHero });
