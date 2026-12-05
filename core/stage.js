(function (root) {
  const CAP = 9999;
  const START = 5;
  const GAP = 14;
  const EPS = 1e-6;
  const MAX_GROWTH = 4;

  function applyGate(count, { op, v }) {
    const r = op === '+' ? count + v : op === '-' ? count - v : op === '*' ? count * v : count / v;
    return Math.min(CAP, Math.max(0, Math.floor(r)));
  }

  // Every op is monotone in the count and no choice limits a later one, so the locally better side is optimal.
  function bestPath(stage, start) {
    let c = start;
    return stage.gates.map(g => {
      const l = applyGate(c, g.left), r = applyGate(c, g.right);
      c = Math.max(l, r);
      return l >= r ? 'left' : 'right';
    });
  }

  function bestOutcome(stage, start) {
    const path = bestPath(stage, start);
    let c = start;
    for (let i = 0; i < path.length && c > 0; i++) c = applyGate(c, stage.gates[i][path[i]]);
    return c;
  }

  function laziestOutcome(stage, start, side) {
    const events = [...stage.gates, ...stage.hazards.filter(h => h.side === side)].sort((a, b) => a.y - b.y);
    let c = start, wound = 0;
    for (const e of events) {
      if (e.left) c = applyGate(c, e[side]);
      else {
        wound += e.perSecond * e.length / stage.speed;
        const loss = Math.floor(wound + EPS);
        wound -= loss;
        c = Math.max(0, c - loss);
      }
      if (c === 0) return 0;
    }
    return c;
  }

  function winningPaths(stage, start) {
    let wins = 0;
    const k = stage.gates.length;
    for (let m = 0; m < 2 ** k; m++) {
      let c = start;
      for (let i = 0; i < k && c > 0; i++) c = applyGate(c, stage.gates[i][(m >> i) & 1 ? 'right' : 'left']);
      if (c > stage.enemy) wins++;
    }
    return wins;
  }

  function mulberry32(a) {
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function nice(v, round = Math.round) {
    v = Math.max(1, v);
    const step = v < 50 ? 1 : v < 500 ? 5 : 10 ** (Math.floor(Math.log10(v)) - 1);
    return Math.min(CAP, Math.max(1, round(v / step) * step));
  }
  const gate = (op, v) => ({ op, v });

  // [weight(d), growth factor at large counts, make(c, u, pick)]
  const PAIRS = {
    addSub: [d => 3 - 2 * d, 1, (c, u, pick, d) => [gate('+', nice(2 + c * u(0.4, 1))), gate('-', nice(2 + c * u(0.2, 0.5) * (1 + d)))]],
    addAdd: [d => 1.5 - 1.2 * d, 1, (c, u) => {
      const a = nice(2 + c * u(0.3, 0.6));
      return [gate('+', a), gate('+', nice(a * u(1.4, 2.2) + 1))];
    }],
    addMul: [d => 1 + 1.5 * d, 2, (c, u) => [gate('+', nice(1 + c * u(0.7, 1.3))), gate('*', 2)]],
    mulDiv: [d => 0.5 + 1.5 * d, 2, (c, u, pick, d) => [gate('*', 2), gate('/', pick(d > 0.5 ? [2, 3, 4] : [2, 3]))]],
    subDiv: [d => 0.3 + 2 * d, 1, (c, u, pick) => {
      const k = pick([2, 3]);
      return [gate('-', nice(c * (1 - 1 / k) * u(0.7, 1.3))), gate('/', k)];
    }],
    addDiv: [() => 0, 1, (c, u) => [gate('+', nice(2 + c * u(0.3, 0.7))), gate('/', 2)]],
    divDiv: [d => (d > 0.3 ? 1.5 * d : 0), 0.5, (c, u, pick) => [gate('/', 2), gate('/', pick([3, 4]))]],
  };
  const GROWS = new Set(['addSub', 'addAdd', 'addMul', 'mulDiv']);
  const SHRINKS = new Set(['subDiv', 'divDiv']);

  function build(n, start, attempt) {
    const rng = mulberry32((Math.imul(n, 2654435761) + Math.imul(attempt + 1, 40503)) >>> 0);
    const u = (a, b) => a + (b - a) * rng();
    const pick = arr => arr[Math.floor(rng() * arr.length)];
    const d = Math.min(1, (n - 1) / 30);
    const count = Math.min(14, 4 + Math.floor((n - 1) / 3));
    const speed = Math.min(12, 6 + 0.2 * (n - 1));
    const target = Math.min(600, 30 * 1.08 ** (n - 1));
    const traps = {};
    if (n >= 3) {
      const lo = Math.floor(count / 2);
      const a = attempt < 20 ? lo + Math.floor(rng() * (count - lo)) : count - 2;
      let b = attempt < 20 ? lo + Math.floor(rng() * (count - lo - 1)) : count - 1;
      if (b >= a && attempt < 20) b++;
      const killLeft = rng() < 0.5;
      traps[a] = killLeft ? 'left' : 'right';
      traps[b] = killLeft ? 'right' : 'left';
    }

    // How many ÷|÷ pairs still fit from gate `from` on: never at gate 0, never on traps, never two in a row.
    const divSlots = (from, lastDiv) => {
      let slots = 0, prev = lastDiv ? from - 1 : -2;
      for (let j = Math.max(from, 1); j < count; j++) if (!traps[j] && j !== prev + 1) { slots++; prev = j; }
      return slots;
    };

    // Stages 1-2 show × early (an attractive option) and stage 2 a ÷ to avoid; stage 1 has no ÷.
    const early = {};
    if (n <= 2) {
      const slots = n === 1 ? [1, 2, 3] : [0, 1, 2, 3];
      early[slots.splice(Math.floor(rng() * slots.length), 1)[0]] = 'addMul';
      if (n === 2) early[slots[Math.floor(rng() * slots.length)]] = 'addDiv';
    }

    const gates = [], after = [];
    let lo = START, growth = 1, prevDiv = false, lazy = { left: start, right: start };
    for (let i = 0; i < count; i++) {
      const c = Math.max(2, lo);
      let pair, factor;
      if (traps[i]) {
        const good = gate('+', nice(2 + c * u(0.2, 0.6)));
        const bad = gate('-', nice(Math.max(2, lazy[traps[i]]), Math.ceil));
        pair = traps[i] === 'left' ? [bad, good] : [good, bad];
        factor = 1;
        prevDiv = false;
      } else {
        const want = START * (target / START) ** ((i + 1) / count);
        const fits = k => {
          const div = k === 'divDiv';
          if (div && (i === 0 || prevDiv)) return false;
          return growth * PAIRS[k][1] <= MAX_GROWTH && Math.log2(growth * PAIRS[k][1]) <= divSlots(i + 1, div);
        };
        const names = early[i] ? [early[i]] : n === 1 && i === 0 ? ['addAdd'] : n <= 2 ? ['addSub', 'addAdd'] : Object.keys(PAIRS).filter(k => k !== 'addDiv' && fits(k));
        const weights = names.map(k => PAIRS[k][0](d) * (lo > 1.3 * want && GROWS.has(k) ? 0.1 : lo < 0.7 * want && SHRINKS.has(k) ? 0.05 : 1));
        let r = rng() * weights.reduce((s, w) => s + w, 0), k = 0;
        while (r >= weights[k] && k < names.length - 1) r -= weights[k++];
        pair = PAIRS[names[k]][2](c, u, pick, d);
        factor = PAIRS[names[k]][1];
        prevDiv = names[k] === 'divDiv';
        if (rng() < 0.5) pair.reverse();
      }
      growth *= factor;
      const g = { y: GAP * (i + 1), left: pair[0], right: pair[1] };
      gates.push(g);
      lo = Math.max(applyGate(lo, g.left), applyGate(lo, g.right));
      lazy = { left: applyGate(lazy.left, g.left), right: applyGate(lazy.right, g.right) };
      after.push(lo);
    }

    const hazards = [];
    if (n >= 2) {
      const slots = Array.from({ length: count - 1 }, (_, i) => i);
      const total = Math.min(Math.floor(count / 2), 1 + Math.floor((n - 2) / 5));
      for (let k = 0; k < total; k++) {
        const i = slots.splice(Math.floor(rng() * slots.length), 1)[0];
        const length = 0.4 * GAP;
        const loss = nice(Math.max(1, after[i] * u(0.08, 0.2) * (0.5 + d)));
        hazards.push({ y: gates[i].y + 0.3 * GAP, length, side: rng() < 0.5 ? 'left' : 'right', perSecond: loss * speed / length });
      }
      hazards.sort((a, b) => a.y - b.y);
    }

    const stage = { n, length: GAP * (count + 1), speed, gates, hazards, enemy: 0 };
    const best5 = bestOutcome(stage, START);
    const lazyMax = n >= 3 ? Math.max(laziestOutcome(stage, start, 'left'), laziestOutcome(stage, start, 'right')) : 0;
    stage.enemy = Math.max(1, Math.floor((n <= 2 ? 0.45 : 0.6 + 0.3 * d) * best5), lazyMax);
    if (n <= 2 && winningPaths(stage, START) < (n === 1 ? 12 : 4) * 2 ** (count - 4)) return null;
    return stage.enemy < best5 && (attempt >= 50 || best5 >= Math.max(10, 0.3 * target)) ? stage : null;
  }

  const stages = [];
  const starts = [undefined, START];

  function ensure(n) {
    for (let k = stages.length || 1; k <= n; k++) {
      let st = null;
      for (let attempt = 0; !st; attempt++) {
        if (attempt > 1000) throw new Error('stage ' + k + ' could not be built');
        st = build(k, starts[k], attempt);
      }
      stages[k] = st;
      starts[k + 1] = Math.max(START, Math.floor(0.6 * (bestOutcome(st, starts[k]) - st.enemy)));
    }
  }

  function expectedStart(n) {
    ensure(n - 1);
    return starts[n];
  }

  function makeStage(n) {
    ensure(n);
    return JSON.parse(JSON.stringify(stages[n]));
  }

  const api = { makeStage, applyGate, bestOutcome, laziestOutcome, bestPath, expectedStart, START, CAP, EPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GateStage = api;
})(typeof window !== 'undefined' ? window : globalThis);
