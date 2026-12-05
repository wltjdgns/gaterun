const RC_LANE_MAX = 480;
const RC_AHEAD = 30;
const RC_MAX_DOTS = 120;
const RC_SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const RC_COLOR_NAMES = ['paper', 'lane', 'lane-edge', 'ink', 'accent', 'good', 'danger', 'enemy', 'font-num'];

const RC_label = g => RC_SYMBOL[g.op] + g.v;
const RC_laneWidth = width => Math.min(width - 24, RC_LANE_MAX);

function RC_readColors() {
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(RC_COLOR_NAMES.map(n => [n, css.getPropertyValue('--' + n).trim()]));
}

function RC_roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
}

function RC_text(ctx, font, text, x, y, size, fill, outline) {
  ctx.font = `800 ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = Math.max(3, size / 6);
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

// Sunflower arrangement: up to 120 dots packed in a disc no wider than maxRadius.
function RC_crowd(ctx, cx, cy, n, dotMax, maxRadius, color) {
  const shown = Math.min(n, RC_MAX_DOTS);
  const spacing = Math.min(dotMax * 1.9, maxRadius / Math.sqrt(Math.max(shown, 1)));
  const dot = Math.max(1.5, Math.min(dotMax, spacing * 0.48));
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < shown; i++) {
    const rad = spacing * Math.sqrt(i + 0.5);
    const ang = i * 2.39996;
    const x = cx + rad * Math.cos(ang), y = cy + rad * Math.sin(ang) * 0.7;
    ctx.moveTo(x + dot, y);
    ctx.arc(x, y, dot, 0, Math.PI * 2);
  }
  ctx.fill();
  return spacing * Math.sqrt(shown) * 0.7 + dot;
}

function RC_draw(ctx, run, width, height, colors) {
  const st = run.stage;
  const laneW = RC_laneWidth(width);
  const laneX = (width - laneW) / 2;
  const half = laneW / 2;
  const playerY = height * 0.78;
  const unit = playerY / RC_AHEAD;
  const toY = wy => playerY - (wy - run.y) * unit;

  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = colors.lane;
  ctx.fillRect(laneX, 0, laneW, height);
  ctx.fillStyle = colors['lane-edge'];
  ctx.fillRect(laneX - 3, 0, 3, height);
  ctx.fillRect(laneX + laneW, 0, 3, height);
  ctx.globalAlpha = 0.35;
  const dash = unit * 2;
  const offset = ((run.y * unit) % (dash * 2) + dash * 2) % (dash * 2);
  for (let y = -dash * 2 + offset; y < height; y += dash * 2) ctx.fillRect(laneX + half - 1, y, 2, dash);
  ctx.globalAlpha = 1;

  for (const h of st.hazards) {
    const top = toY(h.y + h.length), bottom = toY(h.y);
    if (bottom < 0 || top > height) continue;
    const x0 = laneX + (h.side === 'left' ? 0 : half);
    ctx.fillStyle = colors.danger;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(x0, top, half, bottom - top);
    ctx.globalAlpha = 1;
    const spike = 14;
    for (let y = top + spike; y <= bottom; y += spike * 1.4) {
      for (let x = x0 + 6; x + spike <= x0 + half - 4; x += spike + 6) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + spike / 2, y - spike);
        ctx.lineTo(x + spike, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const gateH = Math.max(40, Math.min(60, unit * 2.6));
  st.gates.forEach((g, i) => {
    const cy = toY(g.y);
    if (cy < -gateH || cy > height + gateH) return;
    ctx.globalAlpha = i < run.passed ? 0.25 : 1;
    [['left', laneX], ['right', laneX + half]].forEach(([side, x0]) => {
      const op = g[side].op;
      const fill = op === '+' || op === '*' ? colors.good : colors.danger;
      ctx.fillStyle = fill;
      RC_roundRect(ctx, x0 + 6, cy - gateH / 2, half - 12, gateH, 12);
      RC_text(ctx, colors['font-num'], RC_label(g[side]), x0 + half / 2, cy + 1, Math.round(gateH * 0.55), colors.paper);
    });
    ctx.globalAlpha = 1;
  });

  const enemyY = toY(st.length);
  if (enemyY > -80 && enemyY < height + 80) {
    ctx.fillStyle = colors.enemy;
    ctx.fillRect(laneX, enemyY + 2, laneW, 4);
    const top = RC_crowd(ctx, laneX + half, enemyY - 34, st.enemy, 6, laneW * 0.3, colors.enemy);
    RC_text(ctx, colors['font-num'], String(st.enemy), laneX + half, enemyY - 34 - top - 22, 30, colors.ink, colors.paper);
  }

  const crowdX = laneX + Math.min(1, Math.max(0, run.x)) * laneW;
  const reach = RC_crowd(ctx, crowdX, playerY, run.count, Math.min(7, laneW / 60), half * 0.42, colors.accent);
  RC_text(ctx, colors['font-num'], String(run.count), crowdX, playerY - reach - 26, 36, colors.ink, colors.paper);
}

function RunCanvas({ run, width, height }) {
  const ref = React.useRef(null);
  const colorsRef = React.useRef(null);

  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !run || width <= 0 || height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    if (!colorsRef.current) colorsRef.current = RC_readColors();
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    RC_draw(ctx, run, width, height, colorsRef.current);
  }, [run, width, height]);

  return <canvas ref={ref} data-run-canvas style={{ display: 'block', width, height }} />;
}

Object.assign(window, { RunCanvas, RC_laneWidth });
