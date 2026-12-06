import { useState } from 'react';
import { Background } from '../components/Background';
import { Ic } from '../components/Icon';
import { supabase } from '../store/supabase';
import { bootInfo } from './App';

/** Email + password sign-in for the website (Supabase Auth). Passwords never touch FINORA's own code beyond this form. */
export function AuthScreen({ recovery, onDone }: { recovery?: boolean; onDone?: () => void }) {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const b = bootInfo();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (recovery) {
      if (pw.length < 8) { setErr('Use at least 8 characters.'); return; }
      setBusy(true); const { error } = await supabase!.auth.updateUser({ password: pw }); setBusy(false);
      if (error) setErr(error.message); else { setMsg('Password updated.'); onDone?.(); }
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Enter a valid email address.'); return; }
    if (mode !== 'reset' && pw.length < 8) { setErr('Passwords are at least 8 characters.'); return; }
    setBusy(true);
    try {
      if (mode === 'in') { const { error } = await supabase!.auth.signInWithPassword({ email, password: pw }); if (error) setErr(error.message === 'Invalid login credentials' ? 'Email or password is incorrect.' : error.message); }
      else if (mode === 'up') { const { data, error } = await supabase!.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } });
        if (error) setErr(error.message); else if (!data.session) setMsg('Check your email to confirm your account, then sign in.'); }
      else { const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: location.origin }); if (error) setErr(error.message); else setMsg('If that email has an account, a reset link is on its way.'); }
    } catch { setErr('Could not reach the server. Check your connection and try again.'); }
    setBusy(false);
  };
  return <><Background theme={b.theme} reduce={b.reduce} />
    <div className="auth"><form className="card" onSubmit={submit} noValidate>
      <div className="brand" style={{ padding: 0 }}><div className="logo">F</div><div><b>FINORA</b><small>Your Money, Your Plans</small></div></div>
      <h1>{recovery ? 'Choose a new password' : mode === 'in' ? 'Welcome back' : mode === 'up' ? 'Create your account' : 'Reset your password'}</h1>
      <p className="mute" style={{ marginTop: 0 }}>{recovery ? 'Enter a new password for your account.' : 'Your money data is private to your account.'}</p>
      {!recovery && <label className="f">Email<input className="in" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></label>}
      {(mode !== 'reset' || recovery) && <label className="f mt">Password<input className="in" type="password" autoComplete={mode === 'up' || recovery ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} /></label>}
      <div className="err" role="alert" style={{ marginTop: 8 }}>{err}</div>{msg && <div className="pos" style={{ marginTop: 8, fontWeight: 600 }}>{msg}</div>}
      <button className="btn p big mt" style={{ width: '100%' }} disabled={busy} type="submit"><Ic k={mode === 'reset' ? 'mail' : 'key'} />{busy ? 'Please wait…' : recovery ? 'Save password' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
      {!recovery && <div className="row mt" style={{ justifyContent: 'space-between' }}>
        {mode !== 'in' ? <button type="button" className="btn g s" onClick={() => setMode('in')}>I have an account</button> : <button type="button" className="btn g s" onClick={() => setMode('up')}>Create an account</button>}
        {mode === 'in' && <button type="button" className="btn g s" onClick={() => setMode('reset')}>Forgot password?</button>}</div>}
    </form></div></>;
}
