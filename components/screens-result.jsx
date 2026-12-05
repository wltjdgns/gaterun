const RS_CARD = { background: 'var(--paper-warm)', border: '1px solid var(--hairline)', borderRadius: 16 };
const RS_LINE = { fontSize: 14, color: 'var(--ink-mute)', fontVariantNumeric: 'tabular-nums' };
const RS_num = v => (Number.isFinite(v) ? v.toLocaleString('ko-KR') : '-');

function RS_Stat({ label, value, strong }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '12px 16px', borderTop: '1px solid var(--hairline)' }}>
      <span style={{ fontSize: 15, color: 'var(--ink-soft)' }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-num)', fontSize: 20, fontWeight: 700, color: strong ? 'var(--accent)' : 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
}

function ResultScreen({ result, account, saved, best, newBest = false, offline = false, onAgain, onMain }) {
  return (
    <ScreenPage width={400}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 700, color: 'var(--ink)', textAlign: 'center', margin: 0 }}>달리기 끝</h1>
      <div style={{ ...RS_CARD, padding: '16px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {newBest && <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)' }}>최고 기록</div>}
        <div style={{ fontSize: 15, color: 'var(--ink-soft)' }}>도달한 스테이지</div>
        <div data-result="stage" style={{ fontFamily: 'var(--font-num)', fontSize: 'clamp(48px, 14vw, 72px)', fontWeight: 800, lineHeight: 1.05, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
          {result.stage}
        </div>
        <div data-result="peak" style={{ fontSize: 16, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>가장 많았던 무리 {RS_num(result.peak)}</div>
        {account === 'none' && (offline
          ? <div style={{ ...RS_LINE, color: 'var(--danger)' }}>서버에 연결할 수 없어 기록을 저장하지 못했습니다.</div>
          : <div style={RS_LINE}>로그인하면 기록이 저장됩니다.</div>)}
        {account !== 'none' && saved === undefined && <div style={RS_LINE}>기록 저장 중</div>}
        {saved === false && <div style={{ ...RS_LINE, color: 'var(--danger)' }}>기록을 저장하지 못했습니다.</div>}
        {typeof best === 'number' && <div style={RS_LINE}>지금까지 최고 스테이지 {best}</div>}
        {account === 'guest' && <div style={RS_LINE}>게스트 기록은 이번 접속 동안만 남습니다.</div>}
      </div>
      <PrimaryButton onClick={onAgain}>다시 하기</PrimaryButton>
      <PrimaryButton variant="secondary" onClick={onMain}>메인으로</PrimaryButton>
    </ScreenPage>
  );
}

function RecordsScreen({ onMain }) {
  const [records, setRecords] = React.useState(undefined);
  React.useEffect(() => { window.fetchGaterunRecords().then(setRecords); }, []);

  let body;
  if (records === undefined) body = <p style={{ ...RS_LINE, textAlign: 'center', margin: 0, padding: '24px 16px' }}>불러오는 중</p>;
  else if (records === null) body = <p style={{ ...RS_LINE, textAlign: 'center', margin: 0, padding: '24px 16px' }}>불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>;
  else if (!records.playCount) body = <p style={{ ...RS_LINE, textAlign: 'center', margin: 0, padding: '24px 16px' }}>{currentUser ? '아직 기록이 없습니다.' : '로그인하면 기록이 저장됩니다.'}</p>;
  else body = (
    <div style={{ marginTop: -1 }}>
      <RS_Stat label="최고 스테이지" value={RS_num(records.bestStage)} strong />
      <RS_Stat label="최대 무리 수" value={RS_num(records.bestPeak)} />
      <RS_Stat label="판수" value={RS_num(records.playCount)} />
    </div>
  );

  return (
    <ScreenPage width={400}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, color: 'var(--ink)', margin: 0 }}>내 기록</h1>
        <div style={{ flexShrink: 0 }}><PrimaryButton variant="secondary" onClick={onMain}>메인으로</PrimaryButton></div>
      </div>
      <div data-records style={{ ...RS_CARD, overflow: 'hidden' }}>{body}</div>
    </ScreenPage>
  );
}

Object.assign(window, { ResultScreen, RecordsScreen });
