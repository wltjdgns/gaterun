const RS_CARD = { background: 'var(--paper-warm)', border: '1px solid var(--hairline)', borderRadius: 16 };
const RS_LINE = { fontSize: 14, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums', display: 'flex', justifyContent: 'space-between', gap: 12 };

function ResultScreen({ result, store, offline = false, onNext, onMain, onBuy }) {
  const { report, detail } = result;
  const p = store.progress;
  return (
    <ScreenPage width={420}>
      <div data-result="outcome" style={{ ...RS_CARD, padding: '16px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 15, color: 'var(--ink-soft)' }}>스테이지 {MS_num(report.stage)} · {MS_THEME_NAMES[GateStage.theme(report.stage)]}</div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(40px, 12vw, 56px)', fontWeight: 800, lineHeight: 1.1, color: report.won ? 'var(--good)' : 'var(--danger)' }}>
          {report.won ? '이김' : '짐'}
        </div>
        <div style={{ fontSize: 15, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
          {report.won ? `남은 무리 ${MS_num(report.leftover)}` : `지나간 게이트 ${report.gatesPassed}개`} · 가장 많았던 무리 {MS_num(report.peak)}
        </div>
      </div>
      <div data-result="tokens" style={{ ...RS_CARD, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>받은 토큰</span>
          <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>+{MS_num(detail.total)}</span>
        </div>
        {detail.parts.map(([label, value]) => (
          <div key={label} style={RS_LINE}><span>{label}</span><span>{value}</span></div>
        ))}
        {detail.factor > 1 && <div style={RS_LINE}><span>토큰 수입</span><span>×{detail.factor.toFixed(1)}</span></div>}
        <div style={{ ...RS_LINE, borderTop: '1px solid var(--hairline)', paddingTop: 6, color: 'var(--ink)' }}><span>가진 토큰</span><span data-tokens>{MS_num(p.tokens)}</span></div>
      </div>
      <UpgradeList progress={p} disabled={store.loading} onBuy={onBuy} />
      <StoreNotes store={store} offline={offline} />
      <PrimaryButton onClick={onNext} disabled={store.loading}>{report.won ? `다음 스테이지 (${MS_num(p.level)})` : '다시 하기'}</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={onMain}>메인으로</PrimaryButton>
    </ScreenPage>
  );
}

Object.assign(window, { ResultScreen });
