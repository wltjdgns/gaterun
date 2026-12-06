const GS_SUBSTEP = 0.1;
const GS_MAX_FRAME = 0.5;
const GS_CLASH_MS = 1500;
const GS_FINALE_MS = 1100;
const GS_HINT_MS = 4000;
const GS_isTyping = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
const GS_KEY_TARGET = { ArrowLeft: 0.25, KeyA: 0.25, ArrowRight: 0.75, KeyD: 0.75 };

const GS_button = {
  minHeight: 44, minWidth: 44, padding: '0 14px', borderRadius: 999, border: '2px solid var(--hairline)', background: 'var(--paper-warm)',
  color: 'var(--ink)', fontFamily: 'var(--font-body)', fontWeight: 700, fontSize: 15, cursor: 'pointer',
  touchAction: 'manipulation', userSelect: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxSizing: 'border-box',
};
const GS_pill = {
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px 0 8px', borderRadius: 999, boxSizing: 'border-box',
  background: 'var(--paper-warm)', border: '2px solid var(--hairline)', fontWeight: 800, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
};
const GS_cover = {
  position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
};
const GS_card = {
  background: 'var(--paper-warm)', border: '1px solid var(--hairline)', borderRadius: 16, padding: '20px 24px',
  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center', fontFamily: 'var(--font-body)',
};

function GameScreen({ stage = 1, startCount = GateStage.START, armor = 0, onFinish, onQuit }) {
  const runRef = React.useRef(null);
  if (!runRef.current) runRef.current = GateRun.create(stage, startCount, { armor });
  const targetRef = React.useRef(0.5);
  const pausedRef = React.useRef(false);
  const finishedRef = React.useRef(false);
  const dragRef = React.useRef(null);
  const areaRef = React.useRef(null);
  const [run, setRun] = React.useState(runRef.current);
  const [paused, setPaused] = React.useState(false);
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const [view, setView] = React.useState(() => (SC_canUse3D() ? '3d' : '2d'));
  const viewRef = React.useRef(view);
  viewRef.current = view;
  const fxRef = React.useRef({ clashStart: null, clashMs: GS_CLASH_MS });
  const barRef = React.useRef(null);
  const countRef = React.useRef(null);
  const runnerRef = React.useRef(null);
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
      finishedRef.current = true;
      onFinish && onFinish(GateRun.report(r));
    };
    const frame = t => {
      raf = requestAnimationFrame(frame);
      if (endingRef.current && !finishedRef.current && countRef.current) {
        const r0 = runRef.current, f = Math.min(1, (performance.now() - fxRef.current.clashStart) / GS_CLASH_MS);
        countRef.current.textContent = `무리 ${r0.count - Math.floor(SC_ease(f) * Math.min(r0.count, r0.stage.enemy))}`;
      }
      if (pausedRef.current || finishedRef.current || endingRef.current) { last = null; return; }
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
      if (r.count !== prev.count || r.passed !== prev.passed || r.status !== prev.status) setRun(r);
      if (r.y !== prev.y && barRef.current) {
        const k = Math.min(1, r.y / r.stage.length);
        barRef.current.style.transform = `scaleX(${k})`;
        runnerRef.current.style.left = `${k * 100}%`;
      }
      if (r.status === 'running') return;
      if (r.y >= r.stage.length) {
        endingRef.current = true;
        fxRef.current.clashStart = performance.now();
        clashTimer = setTimeout(() => settle(r), GS_CLASH_MS + GS_FINALE_MS);
      } else settle(r);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); clearTimeout(clashTimer); };
  }, []);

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
    if (window.confirm('그만하고 나갈까요? 이번 판은 토큰도 판수도 남지 않습니다.')) onQuit && onQuit();
    else setPause(wasPaused);
  };

  const wideHud = size.w >= 600;
  const progressBar = (
    <div data-progress-bar role="progressbar" aria-label="남은 거리" style={{ position: 'relative', height: 8, borderRadius: 999, background: 'var(--paper-dark)', margin: '0 10px 0 4px' }}>
      <div ref={barRef} style={{ position: 'absolute', inset: 0, borderRadius: 999, background: 'linear-gradient(90deg, var(--accent-deep), var(--accent))', transformOrigin: 'left', transform: 'scaleX(0)' }} />
      {run.stage.gates.map((g, i) => (
        <span key={i} style={{ position: 'absolute', top: 1, left: `${g.y / run.stage.length * 100}%`, width: 2, height: 6, borderRadius: 1, background: i < run.passed ? 'var(--paper)' : 'var(--ink-mute)', opacity: 0.8 }} />
      ))}
      <span style={{ position: 'absolute', right: -9, top: -6, color: 'var(--enemy)' }}><UiIcon name="flag" size={16} /></span>
      <span ref={runnerRef} style={{ position: 'absolute', left: 0, top: -4, width: 16, height: 16, marginLeft: -8, borderRadius: '50%', background: 'var(--accent)', border: '2px solid var(--ink)', boxSizing: 'border-box' }} />
    </div>
  );

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--paper)', fontFamily: 'var(--font-body)', overflow: 'hidden' }}>
      <div style={{ flexShrink: 0, width: '100%', maxWidth: wideHud ? 760 : 480 + 24, margin: '0 auto', boxSizing: 'border-box', padding: '8px 12px 6px', display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ ...GS_pill, color: 'var(--ink)' }}>
            <UiIcon name="flag" size={18} style={{ color: 'var(--accent-text)' }} />
            <span data-hud="stage" style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>스테이지 {run.stage.n}</span>
          </span>
          <span style={{ ...GS_pill, color: 'var(--accent-text)', borderColor: 'var(--accent-deep)' }}>
            <UiIcon name="people" size={18} />
            <span ref={countRef} data-hud="count" style={{ fontSize: 16 }}>무리 {run.count}</span>
          </span>
          {wideHud ? <div style={{ flex: 1, minWidth: 60, padding: '0 10px' }}>{progressBar}</div> : <span style={{ flex: 1 }} />}
          <button style={{ ...GS_button, padding: 0, width: 44 }} onClick={() => setPause(true)} disabled={paused} aria-label="일시정지" title="일시정지">
            <UiIcon name="pause" size={20} />
          </button>
          <button style={{ ...GS_button, padding: 0, width: 44 }} onClick={quit} aria-label="나가기" title="나가기"><UiIcon name="exit" size={20} /></button>
        </div>
        {!wideHud && progressBar}
      </div>
      <div ref={areaRef} data-game-area
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
        style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', touchAction: 'none', userSelect: 'none', cursor: 'grab' }}>
        {size.w > 0 && size.h > 0 && (
          view === '3d'
            ? <RunScene runRef={runRef} fxRef={fxRef} width={size.w} height={size.h} paused={paused} onFail={use2D} />
            : <div style={{ position: 'absolute', inset: 0 }}><RunCanvas runRef={runRef} fxRef={fxRef} width={size.w} height={size.h} /></div>
        )}
        {hint && run.stage.n === 1 && run.passed === 0 && !paused && (
          <div data-hint style={{ position: 'absolute', left: 0, right: 0, bottom: 12, display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none' }}>
            <p style={{ margin: 0, padding: '8px 16px', borderRadius: 999, background: 'color-mix(in srgb, var(--paper) 82%, transparent)', color: 'var(--ink)', fontSize: 15, fontWeight: 600 }}>
              좌우로 끌거나 ←/→ 키로 움직입니다
            </p>
          </div>
        )}
        {paused && (
          <div data-paused style={{ ...GS_cover, background: 'color-mix(in srgb, var(--paper) 70%, transparent)' }} onPointerDown={e => e.stopPropagation()}>
            <div style={GS_card}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, color: 'var(--ink)' }}>일시정지</div>
              <button style={{ ...GS_button, background: 'var(--accent)', borderColor: 'var(--accent-deep)', color: 'var(--accent-ink)', padding: '0 28px', fontSize: 17, minHeight: 52 }}
                onClick={() => setPause(false)}><UiIcon name="play" size={18} />계속하기</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

Object.assign(window, { GameScreen });
