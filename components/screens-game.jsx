const GS_SUBSTEP = 0.1;
const GS_MAX_FRAME = 0.5;
const GS_CLEAR_MS = 1600;
const GS_CLASH_MS = 1000;
const GS_HINT_MS = 4000;
const GS_isTyping = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
const GS_KEY_TARGET = { ArrowLeft: 0.25, KeyA: 0.25, ArrowRight: 0.75, KeyD: 0.75 };

const GS_button = {
  minHeight: 44, minWidth: 44, padding: '0 14px', borderRadius: 12, border: '1px solid var(--hairline)', background: 'var(--paper-warm)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, cursor: 'pointer',
  touchAction: 'manipulation', userSelect: 'none',
};
const GS_cover = {
  position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
};
const GS_card = {
  background: 'var(--paper-warm)', border: '1px solid var(--hairline)', borderRadius: 16, padding: '20px 24px',
  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center', fontFamily: 'var(--font-body)',
};

function GameScreen({ onFinish, onQuit }) {
  const runRef = React.useRef(null);
  if (!runRef.current) runRef.current = GateRun.create(1, GateStage.START);
  const targetRef = React.useRef(0.5);
  const pausedRef = React.useRef(false);
  const clearRef = React.useRef(null);
  const finishedRef = React.useRef(false);
  const dragRef = React.useRef(null);
  const areaRef = React.useRef(null);
  const [run, setRun] = React.useState(runRef.current);
  const [paused, setPaused] = React.useState(false);
  const [clear, setClear] = React.useState(null);
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const [view, setView] = React.useState(() => (SC_canUse3D() ? '3d' : '2d'));
  const viewRef = React.useRef(view);
  viewRef.current = view;
  const fxRef = React.useRef({ clashStart: null, clashMs: GS_CLASH_MS });
  const endingRef = React.useRef(false);
  const use2D = React.useCallback(() => setView('2d'), []);
  const [hint, setHint] = React.useState(true);
  React.useEffect(() => { const t = setTimeout(() => setHint(false), GS_HINT_MS); return () => clearTimeout(t); }, []);

  const setPause = p => { pausedRef.current = p; setPaused(p); };

  React.useEffect(() => {
    if (!window.__gaterunHarness) return;
    window.__run = () => runRef.current;
    window.__setTarget = x => { targetRef.current = x; };
    window.__paused = () => pausedRef.current;
    window.__view = () => viewRef.current;
  }, []);

  React.useEffect(() => {
    let raf, last = null, clashTimer = null;
    const settle = r => {
      fxRef.current.clashStart = null;
      endingRef.current = false;
      if (r.status === 'won') {
        clearRef.current = { n: r.stage.n, leftover: r.leftover };
        setClear(clearRef.current);
      } else {
        finishedRef.current = true;
        onFinish && onFinish({ stage: r.stage.n, peak: r.peak });
      }
    };
    const frame = t => {
      raf = requestAnimationFrame(frame);
      if (pausedRef.current || clearRef.current || finishedRef.current || endingRef.current) { last = null; return; }
      if (last === null) { last = t; return; }
      let left = Math.min((t - last) / 1000, GS_MAX_FRAME);
      last = t;
      let r = runRef.current;
      while (left > 0 && r.status === 'running') {
        r = GateRun.step(r, Math.min(left, GS_SUBSTEP), targetRef.current);
        left -= GS_SUBSTEP;
      }
      const prev = runRef.current;
      runRef.current = r;
      if (viewRef.current === '2d' || r.count !== prev.count || r.passed !== prev.passed || r.status !== prev.status) setRun(r);
      if (r.status === 'running') return;
      if (r.y >= r.stage.length) {
        endingRef.current = true;
        fxRef.current.clashStart = performance.now();
        clashTimer = setTimeout(() => settle(r), GS_CLASH_MS);
      } else settle(r);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); clearTimeout(clashTimer); };
  }, []);

  React.useEffect(() => {
    if (!clear) return;
    const t = setTimeout(() => {
      runRef.current = GateRun.nextRun(runRef.current);
      targetRef.current = 0.5;
      clearRef.current = null;
      setRun(runRef.current);
      setClear(null);
    }, GS_CLEAR_MS);
    return () => clearTimeout(t);
  }, [clear]);

  React.useEffect(() => {
    const onVisibility = () => { if (document.hidden) setPause(true); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  React.useEffect(() => {
    const onKey = e => {
      if (GS_isTyping(document.activeElement) || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = GS_KEY_TARGET[e.code] ?? GS_KEY_TARGET[e.key];
      if (target === undefined) return;
      e.preventDefault();
      targetRef.current = target;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  React.useEffect(() => {
    const el = areaRef.current;
    const update = () => setSize({ w: Math.floor(el.clientWidth), h: Math.floor(el.clientHeight) });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onPointerDown = e => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, x: e.clientX, from: targetRef.current };
  };
  const onPointerMove = e => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const laneW = Math.max(1, RC_laneWidth(size.w));
    targetRef.current = Math.min(0.92, Math.max(0.08, d.from + (e.clientX - d.x) / laneW));
  };
  const onPointerEnd = e => { if (dragRef.current && dragRef.current.id === e.pointerId) dragRef.current = null; };

  const quit = () => {
    const wasPaused = pausedRef.current;
    setPause(true);
    if (window.confirm('그만하고 나갈까요? 이번 판은 기록되지 않습니다.')) onQuit && onQuit();
    else setPause(wasPaused);
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--paper)', fontFamily: 'var(--font-body)', overflow: 'hidden' }}>
      <div style={{ flexShrink: 0, width: '100%', maxWidth: 480 + 24, margin: '0 auto', boxSizing: 'border-box', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span data-hud="stage" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18, color: 'var(--ink)', whiteSpace: 'nowrap' }}>스테이지 {run.stage.n}</span>
        <span data-hud="count" style={{ fontWeight: 700, fontSize: 16, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>무리 {run.count}</span>
        <span style={{ flex: 1 }} />
        <button style={GS_button} onClick={() => setPause(true)} disabled={paused}>일시정지</button>
        <button style={GS_button} onClick={quit}>나가기</button>
      </div>
      <div ref={areaRef} data-game-area
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
        style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', touchAction: 'none', userSelect: 'none', cursor: 'grab' }}>
        {size.w > 0 && size.h > 0 && (
          view === '3d'
            ? <RunScene runRef={runRef} fxRef={fxRef} width={size.w} height={size.h} paused={paused} onFail={use2D} />
            : <div style={{ position: 'absolute', inset: 0 }}><RunCanvas run={run} width={size.w} height={size.h} /></div>
        )}
        {hint && run.stage.n === 1 && run.passed === 0 && !paused && (
          <div data-hint style={{ position: 'absolute', left: 0, right: 0, bottom: 12, display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none' }}>
            <p style={{ margin: 0, padding: '8px 14px', borderRadius: 12, background: 'var(--paper-warm)', color: 'var(--ink-soft)', fontSize: 15 }}>
              좌우로 끌거나 ←/→ 키로 움직입니다
            </p>
          </div>
        )}
        {clear && (
          <div data-clear style={{ ...GS_cover, pointerEvents: 'none' }}>
            <div style={GS_card}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, color: 'var(--ink)' }}>스테이지 {clear.n} 통과</div>
              <div style={{ fontSize: 17, color: 'var(--accent)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {clear.leftover < GateStage.START ? `남은 수 ${clear.leftover} → ${GateStage.START}로 다시 시작` : `남은 수 ${clear.leftover}`}
              </div>
            </div>
          </div>
        )}
        {paused && (
          <div data-paused style={{ ...GS_cover, background: 'color-mix(in srgb, var(--paper) 70%, transparent)' }} onPointerDown={e => e.stopPropagation()}>
            <div style={GS_card}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, color: 'var(--ink)' }}>일시정지</div>
              <button style={{ ...GS_button, background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--paper)', padding: '0 28px', fontSize: 16 }}
                onClick={() => setPause(false)}>계속하기</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

Object.assign(window, { GameScreen });
