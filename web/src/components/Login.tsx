import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Me } from '../lib/types';

/** First screen when nobody is signed in: Google for people, a pairing code for the wall display. */
export function Login({ me }: { me: Me }) {
  const [mode, setMode] = useState<'choose' | 'display'>('choose');
  const [pair, setPair] = useState<{ code: string; secret: string } | null>(null);
  const [err, setErr] = useState('');
  const denied = new URLSearchParams(location.search).get('google') === 'denied';

  useEffect(() => {
    if (mode !== 'display') return;
    let stop = false, timer = 0;
    const start = async () => {
      try {
        const p = await api.post<{ code: string; secret: string; expiresIn: number }>('/api/pair/start');
        if (stop) return; setPair(p); setErr('');
        const until = Date.now() + p.expiresIn * 1000;
        const poll = async () => {
          if (stop) return;
          if (Date.now() > until) return start(); // the code lapsed: show a fresh one
          try {
            const r = await api.get<{ status: string }>(`/api/pair/poll?code=${p.code}&secret=${encodeURIComponent(p.secret)}`);
            if (r.status === 'approved') { location.href = '/'; return; }
            if (r.status === 'expired') return start();
          } catch { /* keep trying */ }
          timer = window.setTimeout(poll, 2500);
        };
        poll();
      } catch { setErr('Cannot reach Homeboard. Retrying…'); timer = window.setTimeout(start, 5000); }
    };
    start();
    return () => { stop = true; clearTimeout(timer); };
  }, [mode]);

  return (
    <div className="login">
      <main className="card login-card">
        <div className="login-brand"><span className="brand-mark" aria-hidden="true" /><b>Homeboard</b></div>
        {mode === 'choose' ? (
          <>
            <h1 className="h2">Your family&rsquo;s wall.</h1>
            <p className="lede">Calendar, weather, tasks and groceries, on the wall and in your pocket.</p>
            {denied && <p className="login-err">Sign-in was cancelled.</p>}
            {me.googleConfigured
              ? <a className="btn luminary lg block" href="/auth/google"><i className="ri-google-fill" aria-hidden="true" />Sign in with Google</a>
              : <p className="login-err">Google sign-in is not set up on this server yet. See the README.</p>}
            <button className="btn secondary lg block" type="button" onClick={() => setMode('display')}><i className="ri-tv-2-line" aria-hidden="true" />This is the wall display</button>
          </>
        ) : (
          <>
            <h1 className="h2">Connect this display</h1>
            <p className="lede">On your phone, sign in to Homeboard, open <b>Setup</b>, then <b>Connect a wall display</b> and type this code.</p>
            <div className="login-code" aria-live="polite">{pair ? `${pair.code.slice(0, 3)} ${pair.code.slice(3)}` : '… … …'}</div>
            <p className="muted small">{err || 'Waiting for your phone. The code refreshes by itself.'}</p>
            <button className="btn ghost" type="button" onClick={() => { setMode('choose'); setPair(null); }}>Back</button>
          </>
        )}
      </main>
    </div>
  );
}
