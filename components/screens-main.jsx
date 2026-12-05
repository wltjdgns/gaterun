function PrimaryButton({ children, variant = 'primary', disabled = false, onClick, icon, big = false }) {
  const styles = {
    primary: { bg: 'linear-gradient(180deg, var(--accent), var(--accent-deep))', color: 'var(--paper)', border: 'var(--accent-deep)', shadow: '0 4px 0 var(--accent-deep)' },
    secondary: { bg: 'var(--paper-warm)', color: 'var(--ink)', border: 'var(--hairline)', shadow: '0 3px 0 var(--paper-dark)' },
    ghost: { bg: 'transparent', color: 'var(--ink-soft)', border: 'var(--hairline)', shadow: 'none' },
  };
  const s = styles[variant] || styles.primary;
  return (
    <button disabled={disabled} onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      padding: '12px 14px', fontFamily: 'var(--font-body)', fontSize: big ? 22 : 16, fontWeight: big ? 800 : 700,
      background: s.bg, color: s.color, border: `2px solid ${s.border}`, boxShadow: disabled ? 'none' : s.shadow,
      borderRadius: big ? 18 : 14, cursor: disabled ? 'not-allowed' : 'pointer', letterSpacing: big ? '0.02em' : 0,
      opacity: disabled ? 0.5 : 1, minHeight: big ? 64 : 48, width: '100%', boxSizing: 'border-box', touchAction: 'manipulation',
    }}>
      {icon && <UiIcon name={icon} size={big ? 24 : 18} />}
      {children}
    </button>
  );
}

function ScreenPage({ width = 360, children }) {
  return (
    <div style={{
      minHeight: '100%', display: 'flex', flexDirection: 'column', padding: 16, boxSizing: 'border-box',
      background: 'var(--paper)', fontFamily: 'var(--font-body)',
    }}>
      <div style={{ margin: 'auto', width: `min(${width}px, 100%)`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {children}
      </div>
    </div>
  );
}

const MS_input = {
  padding: 12, minHeight: 48, borderRadius: 12, border: '1px solid var(--hairline)', fontSize: 16,
  fontFamily: 'inherit', textAlign: 'center', background: 'var(--paper-warm)', color: 'var(--ink)', boxSizing: 'border-box', width: '100%',
};
const MS_note = { fontSize: 14, color: 'var(--ink-mute)', textAlign: 'center', margin: 0 };

function useCoins() {
  const [coins, setCoins] = React.useState(Coins.balance());
  React.useEffect(() => Coins.subscribe(setCoins), []);
  return coins;
}

function CoinPill() {
  const coins = useCoins();
  return (
    <span data-coins style={{ ...MS_money, borderColor: 'var(--coin)' }}>
      <UiIcon name="coin" size={20} />
      코인 {MS_num(coins)}
    </span>
  );
}

// Coins.lastError() belongs to the operation whose promise just resolved, so read it in the first then
const coinStatus = p => p.then(value => ({ value, ok: !Coins.lastError() }));
const CN_grants = {};
function grantCoins(key, label, run) {
  const g = CN_grants[key] || (CN_grants[key] = { lines: [], error: false, seen: {}, chain: Promise.resolve() });
  if (label && !g.seen[label]) {
    g.seen[label] = true;
    g.chain = g.chain.then(async () => {
      const { value, ok } = await run();
      if (!ok) g.error = true;
      else if (value > 0) g.lines.push([label, value]);
    });
  }
  return g.chain.then(() => ({ lines: [...g.lines], error: g.error }));
}
const earnCoins = (amount, reason) => () => coinStatus(Coins.earn(amount, reason)).then(r => ({ ok: r.ok, value: amount }));
const claimDailyCoins = () => coinStatus(Coins.claimDaily());

function MS_Title() {
  return (
    <div style={{ textAlign: 'center', marginBottom: 4 }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--ink)', margin: 0 }}>
        숫자 게이트 <span style={{ color: 'var(--accent)' }}>달리기</span>
      </h1>
      <p style={{ ...MS_note, marginTop: 4 }}>광고 없이 달리기</p>
    </div>
  );
}

// Live scene of the crowd in the stage's theme, with the stage name over it.
function HeroBanner({ stage, mood = 'run', count = 16, children }) {
  return (
    <div data-hero-banner style={{ position: 'relative', height: 'clamp(150px, 26vh, 220px)', borderRadius: 20, overflow: 'hidden', border: '2px solid var(--hairline)', background: 'var(--paper-dark)' }}>
      <RunHero stage={stage} mood={mood} count={count} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '28px 14px 10px', background: 'linear-gradient(180deg, transparent, color-mix(in srgb, var(--paper) 78%, transparent))', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        {children}
      </div>
    </div>
  );
}

function MS_NicknameSetup({ user, onNickname, onLogout }) {
  const [name, setName] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('닉네임을 입력해 주세요.');
    setBusy(true);
    let saved = false;
    try {
      if (!(await window.checkNicknameAvailable(trimmed, user.uid))) return setError('이미 쓰는 닉네임입니다.');
      saved = await window.saveGameNickname(user.uid, trimmed);
      if (!saved) setError('닉네임을 저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
    if (saved) onNickname(trimmed);
  };

  return (
    <ScreenPage>
      <MS_Title />
      <p style={MS_note}>게임에서 쓸 닉네임을 정해 주세요.</p>
      <input autoFocus value={name} maxLength={12} placeholder="닉네임 (12자까지)"
        onChange={e => { setName(e.target.value); setError(''); }}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }} style={MS_input} />
      {error && <p style={{ ...MS_note, color: 'var(--danger)' }}>{error}</p>}
      <PrimaryButton onClick={submit} disabled={busy}>{busy ? '확인 중' : '저장'}</PrimaryButton>
      <PrimaryButton variant="ghost" onClick={onLogout}>로그아웃</PrimaryButton>
      <PrimaryButton variant="ghost" onClick={() => GameHub.open()}>다른 게임</PrimaryButton>
    </ScreenPage>
  );
}

const MS_money = {
  display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '4px 12px 4px 6px', borderRadius: 999,
  border: '2px solid var(--accent)', background: 'var(--paper)', color: 'var(--ink)',
  fontFamily: 'var(--font-body)', fontWeight: 800, fontSize: 16, lineHeight: '22px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
};
const MS_UPGRADE_LOOK = { start: ['start', 'var(--accent)'], income: ['income', 'var(--coin)'], armor: ['armor', 'var(--gate-good)'] };

function TokenPill({ value }) {
  return <span data-tokens style={MS_money}><UiIcon name="token" size={20} />토큰 {MS_num(value)}</span>;
}

const MS_THEME_NAMES = { city: '햇살 도시', desert: '노을 사막', snow: '눈 덮인 산', forest: '숲', sea: '바다 위 다리' };
const MS_EFFECTS = {
  start: ['시작 무리', lv => GateProgress.startAt(lv) + '명'],
  income: ['받는 토큰', lv => '×' + GateProgress.incomeAt(lv).toFixed(1)],
  armor: ['가시 피해', lv => '−' + Math.round(GateProgress.armorAt(lv) * 100) + '%'],
};
const MS_BUY_LOCK_MS = 400;
const MS_num = v => (Number.isFinite(v) ? v.toLocaleString('ko-KR') : '-');
const MS_card = { background: 'var(--paper-warm)', border: '2px solid var(--hairline)', borderRadius: 18 };

function StoreNotes({ store, offline }) {
  const danger = { ...MS_note, color: 'var(--danger)' };
  return (
    <>
      {offline && <p style={danger}>서버에 연결할 수 없어 진행은 이 탭을 닫을 때까지만 남습니다.</p>}
      {store.loading && <p style={MS_note}>진행을 불러오는 중</p>}
      {store.loadFailed && <p data-note="load-failed" style={danger}>진행을 불러오지 못해 이번 진행은 저장되지 않습니다.</p>}
      {store.saveFailed && <p data-note="save-failed" style={danger}>진행을 저장하지 못했습니다</p>}
    </>
  );
}

function UpgradeList({ progress, disabled = false, onBuy }) {
  const [flash, setFlash] = React.useState(null);
  const lockRef = React.useRef(false);
  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(t);
  }, [flash]);

  const buy = key => {
    if (lockRef.current) return;
    lockRef.current = true;
    setTimeout(() => { lockRef.current = false; }, MS_BUY_LOCK_MS);
    const next = onBuy(key);
    if (next) setFlash({ key, text: `${MS_EFFECTS[key][0]} ${MS_EFFECTS[key][1](next.upgrades[key])} 적용됨` });
  };

  return (
    <div data-upgrades style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {Object.entries(GateProgress.UPGRADES).map(([key, u]) => {
        const lv = progress.upgrades[key];
        const maxed = lv >= u.max;
        const cost = maxed ? null : GateProgress.price(key, lv);
        const off = disabled || maxed || progress.tokens < cost;
        const [label, fmt] = MS_EFFECTS[key];
        return (
          <button key={key} data-upgrade={key} disabled={off} onClick={() => buy(key)} style={{
            ...MS_card, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', minHeight: 72, width: '100%', boxSizing: 'border-box',
            textAlign: 'left', fontFamily: 'var(--font-body)', color: 'var(--ink)', cursor: off ? 'not-allowed' : 'pointer',
            borderColor: flash && flash.key === key ? 'var(--good)' : 'var(--hairline)', touchAction: 'manipulation', boxShadow: '0 3px 0 var(--paper-dark)',
          }}>
            <span style={{ flexShrink: 0, width: 50, height: 50, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--paper)', color: MS_UPGRADE_LOOK[key][1], border: '2px solid var(--hairline)' }}>
              <UiIcon name={MS_UPGRADE_LOOK[key][0]} size={30} />
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: 17, fontWeight: 800 }}>{u.name} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-mute)' }}>{lv}단계</span></span>
              <span style={{ fontSize: 14, color: flash && flash.key === key ? 'var(--good)' : 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
                {flash && flash.key === key ? flash.text : maxed ? `${label} ${fmt(lv)}` : `${label} ${fmt(lv)} → ${fmt(lv + 1)}`}
              </span>
            </span>
            <span style={{
              flexShrink: 0, minWidth: 80, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '9px 10px', borderRadius: 12, fontWeight: 800, fontSize: 15, fontVariantNumeric: 'tabular-nums',
              background: off ? 'transparent' : 'linear-gradient(180deg, var(--accent), var(--accent-deep))', color: off ? 'var(--ink-mute)' : 'var(--paper)', border: '2px solid ' + (off ? 'var(--hairline)' : 'var(--accent-deep)'),
            }}>{maxed ? '최대' : `토큰 ${MS_num(cost)}`}</span>
          </button>
        );
      })}
    </div>
  );
}

function MS_Stat({ label, value, icon }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: 13, color: 'var(--ink-mute)', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}><UiIcon name={icon} size={14} />{label}</span>
      <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
    </div>
  );
}

function MainScreen({ user, offline = false, store, onStart, onBuy, onLogin, onLogout, onGuest, onNickname }) {
  const [askName, setAskName] = React.useState(false);
  const [guestName, setGuestName] = React.useState('');

  if (user && !user.guest && !user.name) return <MS_NicknameSetup user={user} onNickname={onNickname} onLogout={onLogout} />;

  const startGuest = async () => {
    await onGuest(guestName);
    setAskName(false);
  };
  const p = store.progress;

  return (
    <ScreenPage width={420}>
      <MS_Title />
      <HeroBanner stage={p.level}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800, color: 'var(--ink)', textShadow: '0 2px 0 var(--paper)' }}>
          스테이지 {MS_num(p.level)} <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-soft)' }}>{MS_THEME_NAMES[GateStage.theme(p.level)]}</span>
        </span>
      </HeroBanner>
      <div data-progress style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <TokenPill value={p.tokens} />
          <CoinPill />
        </div>
        <div style={{ ...MS_card, padding: '10px 12px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <MS_Stat icon="trophy" label="최고 스테이지" value={p.level > 1 ? MS_num(p.level - 1) : '-'} />
          <MS_Stat icon="repeat" label="판수" value={MS_num(p.playCount)} />
          <MS_Stat icon="people" label="최대 무리" value={p.bestPeak ? MS_num(p.bestPeak) : '-'} />
        </div>
      </div>
      <PrimaryButton big icon="play" onClick={onStart} disabled={store.loading}>시작하기</PrimaryButton>
      <UpgradeList progress={p} disabled={store.loading} onBuy={onBuy} />
      <StoreNotes store={store} offline={offline} />
      <PrimaryButton variant="secondary" onClick={() => GameHub.open()}>다른 게임</PrimaryButton>

      <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>
              {user.name}{user.guest && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-mute)', marginLeft: 6 }}>게스트</span>}
            </span>
            <div style={{ flexShrink: 0 }}>
              <PrimaryButton variant="ghost" onClick={onLogout}>{user.guest ? '나가기' : '로그아웃'}</PrimaryButton>
            </div>
          </div>
        ) : askName ? (
          <>
            <input autoFocus value={guestName} maxLength={12} placeholder="게스트 닉네임 (비우면 자동)"
              onChange={e => setGuestName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') startGuest(); }} style={MS_input} />
            <PrimaryButton variant="secondary" onClick={startGuest}>이 닉네임으로 시작</PrimaryButton>
            <PrimaryButton variant="ghost" onClick={onLogin}>로그인(구글)</PrimaryButton>
          </>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <PrimaryButton variant="ghost" onClick={onLogin} disabled={offline}>로그인(구글)</PrimaryButton>
            <PrimaryButton variant="ghost" onClick={() => setAskName(true)} disabled={offline}>게스트로 시작</PrimaryButton>
          </div>
        )}
        {(!store.persistent || !Coins.persistent()) && !store.loading && !store.loadFailed && <p data-note="login" style={MS_note}>로그인하면 진행과 코인이 저장됩니다</p>}
      </div>
    </ScreenPage>
  );
}

Object.assign(window, { PrimaryButton, ScreenPage, MainScreen, HeroBanner, TokenPill, UpgradeList, StoreNotes, MS_THEME_NAMES, MS_num, CoinPill, useCoins, coinStatus, grantCoins, earnCoins, claimDailyCoins });
