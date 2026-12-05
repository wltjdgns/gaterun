(function (root) {
  const num = v => (Number.isFinite(v) ? v : 0);

  function merge(prev, { stage, peak }) {
    const p = prev || {};
    return {
      playCount: num(p.playCount) + 1,
      bestStage: Math.max(num(p.bestStage), stage),
      bestPeak: Math.max(num(p.bestPeak), peak),
    };
  }

  const api = { merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GameRecords = api;
})(typeof window !== 'undefined' ? window : globalThis);
