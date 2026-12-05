(function (root) {
  const CAP = 9999;
  const UPGRADES = {
    start: { name: '시작 유닛', base: 20, max: 20 },
    income: { name: '토큰 수입', base: 25, max: 20 },
    armor: { name: '가시 방어', base: 30, max: 10 },
  };

  const fresh = () => ({ level: 1, tokens: 0, upgrades: { start: 0, income: 0, armor: 0 }, playCount: 0, bestPeak: 0 });
  const price = (key, level) => Math.ceil(UPGRADES[key].base * 1.5 ** level / 5) * 5;
  const startAt = level => 5 + level * 2;
  const armorAt = level => Math.min(80, level * 8) / 100;
  const incomeAt = level => (10 + level) / 10;
  const startCount = p => startAt(p.upgrades.start);
  const armor = p => armorAt(p.upgrades.armor);
  const incomeFactor = p => incomeAt(p.upgrades.income);

  function rewardDetail(p, r) {
    const parts = r.won
      ? [['이긴 보상', 10], ['스테이지 ' + r.stage + ' × 2', r.stage * 2], ['남은 무리 ' + r.leftover + ' ÷ 10', Math.floor(r.leftover / 10)]]
      : [['참가 보상', 3], ['지나간 게이트 ' + r.gatesPassed + ' ÷ 2', Math.floor(r.gatesPassed / 2)]];
    const sum = parts.reduce((s, [, v]) => s + v, 0);
    // Integer arithmetic so (10 + level) / 10 never floors 34 down to 33.
    return { parts, factor: incomeFactor(p), total: Math.floor(sum * (10 + p.upgrades.income) / 10) };
  }
  const reward = (p, r) => rewardDetail(p, r).total;

  function applyResult(p, r) {
    return {
      ...p,
      level: r.won && r.stage <= p.level ? Math.max(p.level, r.stage + 1) : p.level,
      tokens: p.tokens + reward(p, r),
      playCount: p.playCount + 1,
      bestPeak: Math.max(p.bestPeak, Math.min(CAP, r.peak)),
    };
  }

  const doubleReward = (p, earned) => ({ ...p, tokens: p.tokens + (Number.isFinite(earned) && earned > 0 ? Math.floor(earned) : 0) });

  function buy(p, key) {
    const u = UPGRADES[key];
    if (!u) return null;
    const level = p.upgrades[key];
    if (level >= u.max || p.tokens < price(key, level)) return null;
    return { ...p, tokens: p.tokens - price(key, level), upgrades: { ...p.upgrades, [key]: level + 1 } };
  }

  const int = (v, lo, hi, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : dflt);
  function normalize(x) {
    const o = x && typeof x === 'object' && !Array.isArray(x) ? x : {};
    const u = o.upgrades && typeof o.upgrades === 'object' ? o.upgrades : {};
    const upgrades = {};
    for (const k of Object.keys(UPGRADES)) upgrades[k] = int(u[k], 0, UPGRADES[k].max, 0);
    return {
      level: int(o.level, 1, 1e6, int(o.bestStage, 1, 1e6, 1)),
      tokens: int(o.tokens, 0, Number.MAX_SAFE_INTEGER, 0),
      upgrades,
      playCount: int(o.playCount, 0, Number.MAX_SAFE_INTEGER, 0),
      bestPeak: int(o.bestPeak, 0, CAP, 0),
    };
  }

  const api = { UPGRADES, fresh, price, startAt, armorAt, incomeAt, startCount, armor, incomeFactor, reward, rewardDetail, applyResult, doubleReward, buy, normalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GateProgress = api;
})(typeof window !== 'undefined' ? window : globalThis);
