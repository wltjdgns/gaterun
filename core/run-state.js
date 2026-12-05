(function (root) {
  const GS = typeof module !== 'undefined' && module.exports ? require('./stage.js') : root.GateStage;
  const LATERAL = 2.5;

  function create(stageNumber, startCount, mods = {}) {
    const count = Math.min(GS.CAP, startCount);
    const stage = GS.makeStage(stageNumber);
    const armor = Math.min(0.8, Math.max(0, Number(mods.armor) || 0));
    for (const h of stage.hazards) h.perSecond *= 1 - armor;
    // The layout is fixed per stage number; only the enemy follows the crowd brought in, so one-sided play still loses.
    if (stageNumber >= 3) {
      const lazy = Math.max(stage.enemy, GS.laziestOutcome(stage, count, 'left'), GS.laziestOutcome(stage, count, 'right'));
      stage.enemy = Math.min(GS.bestOutcome(stage, count) - 1, lazy);
    }
    return { stage, y: 0, x: 0.5, count, peak: count, passed: 0, status: 'running', leftover: null, wound: 0 };
  }

  const sideOf = x => (x < 0.5 ? 'left' : 'right');

  function hazardWound(stage, ya, yb, side) {
    let w = 0;
    for (const h of stage.hazards) {
      if (h.side !== side) continue;
      const overlap = Math.min(yb, h.y + h.length) - Math.max(ya, h.y);
      if (overlap > 0) w += h.perSecond * overlap / stage.speed;
    }
    return w;
  }

  // Travels from y to yEnd while x heads for tx; returns the new x and the hazard wound picked up on the way.
  function travel(stage, y, yEnd, x, tx) {
    const span = (yEnd - y) / stage.speed;
    const dir = Math.sign(tx - x);
    const reach = Math.abs(tx - x) / LATERAL;
    const nx = reach <= span ? tx : x + dir * LATERAL * span;
    const crosses = sideOf(x) !== sideOf(nx);
    const tc = crosses ? Math.abs(0.5 - x) / LATERAL : span;
    const yc = y + tc * stage.speed;
    const wound = hazardWound(stage, y, yc, sideOf(x)) + (crosses ? hazardWound(stage, yc, yEnd, sideOf(nx)) : 0);
    return { x: nx, wound };
  }

  function step(run, dt, targetX) {
    if (run.status !== 'running' || !(dt > 0)) return run;
    const st = run.stage;
    const tx = Math.min(1, Math.max(0, Number.isFinite(targetX) ? targetX : run.x));
    const yEnd = Math.min(st.length, run.y + st.speed * dt);
    let { y, x, count, peak, passed, wound } = run;
    let status = 'running';

    while (status === 'running') {
      const gate = st.gates[passed];
      const segEnd = gate && gate.y <= yEnd ? gate.y : yEnd;
      const moved = travel(st, y, segEnd, x, tx);
      x = moved.x;
      wound += moved.wound;
      const loss = Math.floor(wound + GS.EPS);
      if (loss > 0) { wound -= loss; count = Math.max(0, count - loss); }
      y = segEnd;
      if (count === 0) { status = 'lost'; break; }
      if (!gate || segEnd !== gate.y) break;
      count = GS.applyGate(count, gate[sideOf(x)]);
      peak = Math.max(peak, count);
      passed++;
      if (count === 0) status = 'lost';
    }

    let leftover = null;
    if (status === 'running' && y >= st.length) {
      status = count > st.enemy ? 'won' : 'lost';
      if (status === 'won') leftover = count - st.enemy;
    }
    return { ...run, y, x, count, peak, passed, wound, status, leftover };
  }

  const report = run => ({ stage: run.stage.n, won: run.status === 'won', leftover: run.leftover || 0, peak: run.peak, gatesPassed: run.passed });

  const api = { create, step, report, LATERAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GateRun = api;
})(typeof window !== 'undefined' ? window : globalThis);
