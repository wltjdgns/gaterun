const RS_CARD = { background: 'var(--paper-warm)', border: '2px solid var(--hairline)', borderRadius: 18 };
const RS_LINE = { fontSize: 14, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums', display: 'flex', justifyContent: 'space-between', gap: 12 };

const RS_DOUBLE_PRICE = CoinRules.price('gaterun', 'double');

function RS_Coins({ result, canDouble, onDouble }) {
  const coins = useCoins();
  const { earned, double } = result;
  const off = !canDouble || double === 'busy' || double === 'done' || coins < RS_DOUBLE_PRICE;
  return (
    <div data-result="coins" style={{ ...RS_CARD, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>코인</span>
        <CoinPill />
      </div>
      {result.report.won && !earned && <div style={RS_LINE}><span>코인 받는 중</span></div>}
      {earned && earned.lines.map(([label, n]) => <div key={label} data-earned style={RS_LINE}><span>{label}</span><span>+{n}</span></div>)}
      {earned && earned.error && <div style={{ ...RS_LINE, color: 'var(--danger)' }}>코인을 저장하지 못했습니다.</div>}
      <button data-double disabled={off} onClick={onDouble} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, width: '100%', boxSizing: 'border-box',
        padding: '8px 14px', borderRadius: 14, fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 700, touchAction: 'manipulation',
        background: 'var(--paper)', color: off ? 'var(--ink-mute)' : 'var(--ink)', border: '2px solid ' + (off ? 'var(--hairline)' : 'var(--coin)'),
        cursor: off ? 'not-allowed' : 'pointer',
      }}>
        <span>{double === 'done' ? '토큰 2배 받음' : double === 'busy' ? '코인 쓰는 중' : '토큰 2배'}</span>
        {double !== 'done' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontVariantNumeric: 'tabular-nums' }}>
            <UiIcon name="coin" size={18} style={{ opacity: off ? 0.45 : 1 }} />{RS_DOUBLE_PRICE}
          </span>
        )}
      </button>
      {double === 'failed' && <div data-note="double-failed" style={{ ...RS_LINE, color: 'var(--danger)' }}>코인을 쓰지 못했습니다. 잠시 후 다시 시도해 주세요.</div>}
    </div>
  );
}

function ResultScreen({ result, store, offline = false, canDouble = true, onDouble, onNext, onMain, onBuy }) {
  const { report, detail } = result;
  const p = store.progress;
  return (
    <ScreenPage width={420}>
      <div data-result="outcome" style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'center' }}>
        <HeroBanner stage={report.stage} mood={report.won ? 'cheer' : 'slump'} count={report.won ? Math.max(6, Math.min(30, report.leftover)) : 6}>
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-soft)' }}>스테이지 {MS_num(report.stage)} · {MS_THEME_NAMES[GateStage.theme(report.stage)]}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(40px, 12vw, 56px)', fontWeight: 800, lineHeight: 1.05, color: report.won ? 'var(--good)' : 'var(--danger)', textShadow: '0 3px 0 var(--paper)' }}>
              {report.won ? '이김' : '짐'}
            </div>
          </div>
        </HeroBanner>
        <div style={{ fontSize: 15, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
          {report.won ? `남은 무리 ${MS_num(report.leftover)}` : `지나간 게이트 ${report.gatesPassed}개`} · 가장 많았던 무리 {MS_num(report.peak)}
        </div>
      </div>
      <div data-result="tokens" style={{ ...RS_CARD, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: 6 }}><UiIcon name="token" size={20} />받은 토큰</span>
          <span style={{ fontSize: 24, fontWeight: 800, color: 'var(--accent-text)', fontVariantNumeric: 'tabular-nums' }}>+{MS_num(detail.total)}</span>
        </div>
        {detail.parts.map(([label, value]) => (
          <div key={label} style={RS_LINE}><span>{label}</span><span>{value}</span></div>
        ))}
        {detail.factor > 1 && <div style={RS_LINE}><span>토큰 수입</span><span>×{detail.factor.toFixed(1)}</span></div>}
        {result.double === 'done' && <div data-doubled style={{ ...RS_LINE, color: 'var(--coin-text)' }}><span>코인으로 2배</span><span>+{MS_num(detail.total)}</span></div>}
        <div style={{ ...RS_LINE, borderTop: '1px solid var(--hairline)', paddingTop: 6, color: 'var(--ink)' }}><span>가진 토큰</span><span data-tokens>{MS_num(p.tokens)}</span></div>
      </div>
      <RS_Coins result={result} canDouble={canDouble && !store.loading} onDouble={onDouble} />
      <PrimaryButton big icon="play" onClick={onNext} disabled={store.loading}>{report.won ? `다음 스테이지 (${MS_num(p.level)})` : '다시 하기'}</PrimaryButton>
      <UpgradeList progress={p} disabled={store.loading} onBuy={onBuy} />
      <StoreNotes store={store} offline={offline} />
      <PrimaryButton variant="secondary" onClick={onMain}>메인으로</PrimaryButton>
      <AdSlot place="result" style={{ marginTop: 12 }} />
    </ScreenPage>
  );
}

Object.assign(window, { ResultScreen, RS_Coins });
