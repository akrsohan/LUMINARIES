import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandMark } from '../components/Icons';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage, requireSupabase } from '../lib/supabase';

export default function AuthPage({ signup = false }: { signup?: boolean }) {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [email, setEmail] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { user, configured } = useAuth();
  const destination = (location.state as { from?: string } | null)?.from || '/dashboard';

  useEffect(() => { if (user && !params.has('reset')) navigate(destination, { replace: true }); }, [user, params, navigate, destination]);
  useEffect(() => {
    if (params.has('reset')) { setResetting(true); setMessage('Enter a new password to finish recovering your account.'); }
  }, [params]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(false); setMessage('');
    if (!configured) { setError(true); setMessage('Supabase is not configured. Add the project URL and public anon/publishable key to your .env file.'); return; }
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') || '').trim();
    const address = String(form.get('email') || '').trim().toLowerCase();
    const password = String(form.get('password') || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError(true); setMessage('Enter a valid email address.'); return; }
    if ((signup || resetting) && password.length < 8) { setError(true); setMessage('Use a password with at least 8 characters.'); return; }
    setBusy(true);
    try {
      const client = requireSupabase();
      if (resetting) {
        const { error: updateError } = await client.auth.updateUser({ password });
        if (updateError) throw updateError;
        setResetting(false); setMessage('Your password has been updated. You can now continue to your workspace.');
        navigate(destination, { replace: true });
      } else if (signup) {
        const { data, error: signupError } = await client.auth.signUp({ email: address, password, options: { data: { display_name: name } } });
        if (signupError) throw signupError;
        if (data.session) navigate(destination, { replace: true });
        else setMessage('Check your email for a confirmation link to finish creating your account.');
      } else {
        const { error: loginError } = await client.auth.signInWithPassword({ email: address, password });
        if (loginError) throw loginError;
        navigate(destination, { replace: true });
      }
    } catch (caught) { setError(true); setMessage(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function sendRecovery() {
    setError(false); setMessage('');
    if (!configured) { setError(true); setMessage('Supabase is not configured. Add the project URL and public anon/publishable key to your .env file.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError(true); setMessage('Enter your account email address first.'); return; }
    setBusy(true);
    try {
      const { error: resetError } = await requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/login?reset=1` });
      if (resetError) throw resetError;
      setMessage('If an account exists for that email, a password reset link has been sent.');
    } catch (caught) { setError(true); setMessage(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  const isSignup = signup && !resetting;
  const title = resetting ? 'Choose a new password' : recovery ? 'Reset your password' : isSignup ? 'Create an account' : 'Log in';
  return <div className="auth-gate auth-route"><div className="auth-shell"><section className="auth-card">
    <div className="auth-card-top"><header className="auth-brand"><BrandMark size={36}/><span className="brand-serif">LUMINARIES</span></header><Link className="auth-close-btn auth-close-link" to={configured ? '/dashboard' : '/login'} aria-label="Back to workspace">×</Link></div>
    {!recovery && !resetting && <div className="tab-switcher"><Link className={`tab-btn ${!signup ? 'active' : ''}`} to="/login">Log in</Link><Link className={`tab-btn ${signup ? 'active' : ''}`} to="/signup">Sign up</Link></div>}
    {message && <div className={`auth-banner visible ${error ? 'error' : 'success'}`} role="status">{message}</div>}
    <h1 className="auth-title">{title}</h1><p className="auth-sub">{resetting ? 'Choose a secure password for your account.' : recovery ? 'We will email you a secure password reset link.' : isSignup ? 'Create your Luminaries workspace.' : 'Enter your email and password to open your workspace.'}</p>
    {recovery ? <><div className="auth-group"><label className="auth-label" htmlFor="recovery-email">Email</label><div className="auth-input-wrap"><input className="auth-input" id="recovery-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required /></div></div><button className="btn-auth-primary" type="button" disabled={busy} onClick={sendRecovery}>{busy ? 'Sending…' : 'Send Reset Link'}</button><div className="auth-options"><button className="auth-link" type="button" onClick={() => { setRecovery(false); setMessage(''); }}>Back to log in</button></div></> : <form onSubmit={submit}>
      {isSignup && <div className="auth-group"><label className="auth-label" htmlFor="name">Full name</label><div className="auth-input-wrap"><input className="auth-input" id="name" name="name" autoComplete="name" placeholder="Your name" required maxLength={100}/></div></div>}
      <div className="auth-group"><label className="auth-label" htmlFor="email">Email</label><div className="auth-input-wrap"><input className="auth-input" id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} /></div></div>
      <div className="auth-group"><label className="auth-label" htmlFor="password">{resetting ? 'New password' : 'Password'}</label><div className="auth-input-wrap"><input className="auth-input" id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={resetting || isSignup ? 'new-password' : 'current-password'} placeholder={resetting ? 'At least 8 characters' : 'Enter your password'} required minLength={resetting || isSignup ? 8 : undefined}/><button className="toggle-pw-btn" type="button" aria-label="Toggle password visibility" onClick={() => setShowPassword((value) => !value)}>◉</button></div></div>
      {!signup && !resetting && <div className="auth-options"><span/><button className="auth-link" type="button" onClick={() => { setRecovery(true); setMessage(''); }}>Forgot password?</button></div>}
      <button className="btn-auth-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : resetting ? 'Update Password' : isSignup ? 'Create Account' : 'Log In'}</button>
    </form>}
    {!recovery && !resetting && <><div className="auth-divider">{isSignup ? 'already have an account?' : 'need a secure workspace?'}</div><button className="btn-auth-guest" type="button" onClick={() => navigate(isSignup ? '/login' : '/signup')}>{isSignup ? 'Log In' : 'Create Account'}</button><div className="auth-demo"><div className="local-note">Your workspace is available after you sign in.</div></div></>}
  </section></div></div>;
}
