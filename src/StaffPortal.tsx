import { FormEvent, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { ArrowLeft, Building2, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { supabase } from './supabase';
import SuppliersModule from './SuppliersModule';
import CustomersModule from './CustomersModule';
import CommercialOperationsModule from './CommercialOperationsModule';

type StaffRecord = {
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  department: string | null;
  employment_status: string;
};

type VerifiedStaffRecord = StaffRecord & { first_name: string; last_name: string; job_title: string };

type AccessState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'denied'; message: string }
  | { status: 'director'; user: User; staff: VerifiedStaffRecord };

export default function StaffPortal() {
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<AccessState>({ status: 'loading' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(window.location.pathname === '/staff/reset-password');
  const [recoverySent, setRecoverySent] = useState(false);
  const [recoveryLinkReceived, setRecoveryLinkReceived] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  async function verifyAccess(user: User) {
    if (!supabase) {
      setAccess({ status: 'denied', message: 'The Supabase connection is not configured yet. Please contact the system administrator.' });
      return;
    }

    setAccess({ status: 'loading' });
    const [profileResult, staffResult] = await Promise.all([
      supabase.from('profiles').select('id, is_active_staff').eq('id', user.id).maybeSingle(),
      supabase.from('staff').select('first_name, last_name, job_title, department, employment_status').eq('profile_id', user.id).maybeSingle(),
    ]);

    if (profileResult.error || staffResult.error) {
      setAccess({ status: 'denied', message: 'We could not verify your staff permissions. Please try again or contact the system administrator.' });
      return;
    }

    const profile = profileResult.data;
    const staff = staffResult.data as StaffRecord | null;
    if (!profile?.is_active_staff || !staff || staff.employment_status !== 'active') {
      setAccess({ status: 'denied', message: 'This account does not have an active staff profile. Please contact the Director.' });
      return;
    }

    if (!staff.first_name?.trim() || !staff.last_name?.trim() || !staff.job_title?.trim()) {
      setAccess({ status: 'denied', message: 'Your staff profile is incomplete. Please contact the system administrator.' });
      return;
    }

    if (staff.job_title.trim().toLowerCase() !== 'director') {
      setAccess({ status: 'denied', message: 'Your staff account is active, but this Director workspace is restricted to the Director account.' });
      return;
    }

    setAccess({ status: 'director', user, staff: staff as VerifiedStaffRecord });
  }

  useEffect(() => {
    if (!supabase) {
      setAccess({ status: 'denied', message: 'The Supabase connection is not configured yet. Please contact the system administrator.' });
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setSession(null);
        setAccess({ status: 'signed-out' });
      } else {
        setSession(data.session);
        void verifyAccess(data.session.user);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // Supabase advises keeping this callback synchronous. Defer state changes
      // and any follow-up Auth/database work until after the callback returns.
      setTimeout(() => {
        if (!active) return;
        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryMode(true);
          setRecoveryLinkReceived(true);
          setMessage('');
        }
        setSession(nextSession);
        if (!nextSession) setAccess({ status: 'signed-out' });
        else void verifyAccess(nextSession.user);
      }, 0);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setMessage('Sign-in failed. Check your email and password, then try again.');
    else setPassword('');
  }

  async function handlePasswordResetRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setRecoverySent(false);

    if (!supabase) {
      setMessage('The secure authentication service is not configured. Please contact the system administrator.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setMessage('Enter your registered email address first.');
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin + '/staff/reset-password',
      });

      if (error) {
        setMessage("We couldn't send the recovery request: " + error.message);
        return;
      }

      setRecoverySent(true);
    } catch (error) {
      setMessage(error instanceof Error
        ? 'The recovery request could not be completed: ' + error.message
        : 'The recovery request could not be completed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    if (newPassword.length < 8) { setMessage('Choose a password with at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setMessage('The passwords do not match.'); return; }
    setBusy(true); setMessage('');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setNewPassword(''); setConfirmPassword(''); setRecoveryMode(false);
    window.history.replaceState({}, document.title, '/staff/login');
    await supabase.auth.signOut(); setSession(null); setAccess({ status: 'signed-out' });
    setMessage('Your password has been updated. Sign in with your new password.');
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setAccess({ status: 'signed-out' });
  }

  return (
    <main className="staff-portal">
      <div className="staff-topbar"><a href="/" className="staff-back"><ArrowLeft size={15} /> Public website</a><span>CRESTLINE · SECURE STAFF ACCESS</span></div>
      <section className="staff-shell">
        <div className="staff-brand"><span className="staff-brand-mark">C</span><div><strong>CRESTLINE</strong><small>SUPPLY GROUP</small></div></div>
        {recoveryMode ? (
          <div className="staff-panel">
            <div className="staff-icon"><KeyRound size={22} /></div>
            <p className="staff-eyebrow">SECURE ACCOUNT RECOVERY</p>
            <h1>Set a new password.</h1>
            {recoveryLinkReceived ? <>
              <p className="staff-intro">Choose a new password for your Crestline account.</p>
              <form className="staff-login-form" onSubmit={handlePasswordUpdate}>
                <label>New password<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="At least 8 characters" /></label>
                <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Enter it again" /></label>
                {message && <p className="staff-error" role="alert">{message}</p>}
                <button className="staff-submit" type="submit" disabled={busy}>{busy ? 'Updating password…' : 'Update password'} <ShieldCheck size={16} /></button>
              </form>
            </> : <>
              <p className="staff-intro">Enter the email address on your Crestline account. We'll send a secure recovery link.</p>
              <form className="staff-login-form" onSubmit={handlePasswordResetRequest}>
                <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" /></label>
                {message && <p className="staff-error" role="alert">{message}</p>}
                {recoverySent && <div className="staff-recovery-confirmation" role="status"><strong>Recovery request submitted.</strong><p>If the account is registered, Supabase accepted the request. Check your inbox and spam folder. If no email arrives, we will investigate delivery.</p></div>}
                <button className="staff-submit" type="submit" disabled={busy}>{busy ? 'Sending link…' : 'Send recovery link'} <ShieldCheck size={16} /></button>
                <button className="staff-recovery-link" type="button" onClick={() => { setRecoveryMode(false); setMessage(''); }}>Back to sign in</button>
              </form>
            </>}
            <p className="staff-security-note"><ShieldCheck size={14} /> Password changes are handled securely by Supabase Authentication.</p>
          </div>
        ) : access.status === 'loading' ? (
          <div className="staff-panel staff-message"><div className="staff-spinner" /><h1>Checking secure access</h1><p>Please wait while your account permissions are verified.</p></div>
        ) : access.status === 'signed-out' ? (
          <div className="staff-panel">
            <div className="staff-icon"><KeyRound size={22} /></div>
            <p className="staff-eyebrow">DIRECTOR & STAFF PORTAL</p>
            <h1>Welcome back.</h1>
            <p className="staff-intro">Sign in with your authorised Crestline account to access the private company workspace.</p>
            {recoverySent ? <div className="staff-recovery-confirmation"><strong>Check your email.</strong><p>If an account exists for that address, Supabase will send a secure reset link. Open it to continue.</p><button type="button" className="staff-recovery-link" onClick={() => setRecoverySent(false)}>Back to sign in</button></div> : <form className="staff-login-form" onSubmit={handleLogin}>
              <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" /></label>
              <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /></label>
              {message && <p className="staff-error" role="alert">{message}</p>}
              <button className="staff-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'} <ShieldCheck size={16} /></button>
              <button className="staff-recovery-link" type="button" onClick={() => { setMessage(''); setRecoverySent(false); setRecoveryMode(true); }}>Forgot password?</button>
            </form>}
            <p className="staff-security-note"><ShieldCheck size={14} /> Access is checked against your active Crestline staff record.</p>
          </div>
        ) : access.status === 'denied' ? (
          <div className="staff-panel staff-message">
            <div className="staff-icon"><ShieldCheck size={22} /></div><p className="staff-eyebrow">ACCESS NOT GRANTED</p><h1>We couldn't verify access.</h1><p>{access.message}</p>
            {session && <button className="staff-submit" onClick={handleSignOut}>Sign out <LogOut size={16} /></button>}
            {!session && <a className="staff-submit staff-link-button" href="/staff/login">Return to sign in</a>}
          </div>
        ) : (
          <div className="staff-panel staff-dashboard">
            <div className="staff-dashboard-heading"><div><p className="staff-eyebrow">DIRECTOR WORKSPACE</p><h1>Good to see you, {access.staff.first_name}.</h1><p className="staff-intro">Your secure Crestline workspace is ready.</p></div><div className="staff-icon"><Building2 size={23} /></div></div>
            <div className="staff-profile"><span className="staff-avatar">{access.staff.first_name.charAt(0)}{access.staff.last_name.charAt(0)}</span><div><strong>{access.staff.first_name} {access.staff.last_name}</strong><span>{access.staff.job_title}{access.staff.department ? ' · ' + access.staff.department : ''}</span><small>{access.user.email}</small></div><span className="staff-active">ACTIVE</span></div>
            <div className="staff-coming"><ShieldCheck size={19} /><div><strong>Director access verified</strong><p>Your account is authenticated and matched to the active Director staff record. Supplier management is the first operational module.</p></div></div>
            <SuppliersModule />
            <CustomersModule />
            <CommercialOperationsModule />
            <button className="staff-signout" onClick={handleSignOut}>Sign out <LogOut size={15} /></button>
          </div>
        )}
        <p className="staff-footer">Crestline Supply Group · Private company workspace</p>
      </section>
    </main>
  );
}
