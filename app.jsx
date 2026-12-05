function App() {
  const [screen, setScreen] = React.useState('main');
  const [result, setResult] = React.useState(null);
  const [run, setRun] = React.useState(null);
  const [user, setUser] = React.useState(null);
  const [store, setStore] = React.useState(ProgressStore.get);

  React.useEffect(() => ProgressStore.subscribe(setStore), []);
  React.useEffect(() => FIREBASE_READY ? auth.onAuthStateChanged(async u => {
    if (u && !u.isAnonymous) {
      const name = await window.fetchUserNickname(u.uid);
      setUser({ uid: u.uid, name, guest: false });
    } else {
      setUser(isGuest && currentUser ? { uid: currentUser.uid, name: currentUser.displayName, guest: true } : null);
    }
  }) : undefined, []);
  React.useEffect(() => { ProgressStore.setIdentity(user && { uid: user.uid, guest: user.guest }); }, [user && user.uid, user && user.guest]);

  const playing = screen === 'game';
  React.useEffect(() => {
    if (!playing) return;
    const confirmLeave = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', confirmLeave);
    return () => window.removeEventListener('beforeunload', confirmLeave);
  }, [playing]);

  const startGame = () => {
    const p = ProgressStore.get().progress;
    setRun(r => ({ key: (r ? r.key : 0) + 1, stage: p.level, startCount: GateProgress.startCount(p), armor: GateProgress.armor(p) }));
    setScreen('game');
  };
  const toMain = () => setScreen('main');
  const buy = key => ProgressStore.commit(p => GateProgress.buy(p, key));

  const handleFinish = report => {
    const detail = GateProgress.rewardDetail(ProgressStore.get().progress, report);
    ProgressStore.commit(p => GateProgress.applyResult(p, report));
    setResult({ report, detail });
    setScreen('result');
  };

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

  let content;
  if (screen === 'game' && run) {
    content = <GameScreen key={run.key} stage={run.stage} startCount={run.startCount} armor={run.armor} onFinish={handleFinish} onQuit={toMain} />;
  } else if (screen === 'result' && result) {
    content = <ResultScreen result={result} store={store} offline={!FIREBASE_READY} onNext={startGame} onMain={toMain} onBuy={buy} />;
  } else {
    content = (
      <MainScreen
        user={user}
        offline={!FIREBASE_READY}
        store={store}
        onStart={startGame}
        onBuy={buy}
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
