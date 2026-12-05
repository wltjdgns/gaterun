const APP_SAVE_TIMEOUT_MS = 10000;
const APP_settle = (work, fallback) => Promise.race([
  Promise.resolve().then(work).catch(() => fallback),
  new Promise(r => setTimeout(() => r(fallback), APP_SAVE_TIMEOUT_MS)),
]);

function App() {
  const [screen, setScreen] = React.useState('main');
  const [result, setResult] = React.useState(null);
  const [best, setBest] = React.useState(undefined);
  const [newBest, setNewBest] = React.useState(false);
  const [account, setAccount] = React.useState('none');
  const [saved, setSaved] = React.useState(undefined);
  const [round, setRound] = React.useState(0);
  const [user, setUser] = React.useState(null);

  React.useEffect(() => FIREBASE_READY ? auth.onAuthStateChanged(async u => {
    if (u && !u.isAnonymous) {
      const name = await window.fetchUserNickname(u.uid);
      setUser({ uid: u.uid, name, guest: false });
    } else {
      setUser(isGuest && currentUser ? { uid: currentUser.uid, name: currentUser.displayName, guest: true } : null);
    }
  }) : undefined, []);

  const playing = screen === 'game';
  React.useEffect(() => {
    if (!playing) return;
    const confirmLeave = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', confirmLeave);
    return () => window.removeEventListener('beforeunload', confirmLeave);
  }, [playing]);

  const startGame = () => { setRound(r => r + 1); setScreen('game'); };
  const toMain = () => setScreen('main');

  const handleGuest = async name => {
    const nickname = name?.trim() || '게스트' + Math.floor(Math.random() * 9000 + 1000);
    window.resetGuestSession();
    isGuest = true;
    let uid = 'guest-' + Math.random().toString(36).slice(2, 10);
    try {
      uid = (await auth.signInAnonymously()).user.uid;
    } catch (e) {
      console.warn('익명 로그인 실패:', e.code || e.message);
    }
    currentUser = { uid, displayName: nickname };
    setUser({ uid, name: nickname, guest: true });
  };

  const handleLogout = async () => {
    await window.logout();
    setUser(null);
    setScreen('main');
  };

  const handleFinish = async r => {
    const who = !currentUser ? 'none' : isGuest ? 'guest' : 'google';
    setResult(r);
    setAccount(who);
    setSaved(undefined);
    setBest(undefined);
    setNewBest(false);
    setScreen('result');
    if (who === 'none') return;
    const before = await APP_settle(() => window.fetchGaterunRecords(), null);
    const ok = await APP_settle(() => window.saveGaterunRecord(r), false);
    setSaved(ok === true);
    const records = await APP_settle(() => window.fetchGaterunRecords(), null);
    setBest(records && Number.isFinite(records.bestStage) ? records.bestStage : null);
    setNewBest(ok === true && !!before && before.playCount > 0 && r.stage > before.bestStage);
  };

  let content;
  if (screen === 'game') {
    content = <GameScreen key={round} onFinish={handleFinish} onQuit={toMain} />;
  } else if (screen === 'result' && result) {
    content = <ResultScreen result={result} account={account} saved={saved} best={best} newBest={newBest} offline={!FIREBASE_READY} onAgain={startGame} onMain={toMain} />;
  } else if (screen === 'records') {
    content = <RecordsScreen onMain={toMain} />;
  } else {
    content = (
      <MainScreen
        user={user}
        offline={!FIREBASE_READY}
        onStart={startGame}
        onRecords={() => setScreen('records')}
        onLogin={() => window.login()}
        onLogout={handleLogout}
        onGuest={handleGuest}
        onNickname={name => setUser(u => ({ ...u, name }))}
      />
    );
  }

  return (
    <div style={{
      height: '100%', overflowX: 'hidden', overflowY: playing ? 'hidden' : 'auto',
      background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'var(--font-body)',
    }}>
      {content}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
