import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { requireSupabase } from '../services/database/supabase/client';
import { createAppServices } from '../services/appServices';
import { createSupabaseDataStore } from '../services/database/supabase/supabaseDataStore';
import { ServicesProvider } from '../services/ServicesContext';

type Role = 'manager' | 'user';

export function SupabaseAuthGate({ children }: { children: (role: Role, email: string, onSignOut: () => void) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState('');
  const supabase = requireSupabase();
  const services = useMemo(() => createAppServices(createSupabaseDataStore(undefined, role ?? 'user')), [role]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) throw sessionError;
      if (active) setSession(data.session);
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to read session.'))
      .finally(() => { if (active) setLoading(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      setSession(nextSession);
      if (!nextSession) setRole(null);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!session || recoveryMode) return;
    let active = true;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const { data, error: profileError } = await supabase.from('user_profiles').select('role').eq('user_id', session.user.id).single();
        if (profileError) throw profileError;
        if (active && (data.role === 'manager' || data.role === 'user')) setRole(data.role);
        else if (active) setError('Your account has no valid app role. Ask a manager to configure it.');
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load your account role.'); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [session, supabase, recoveryMode]);

  async function signIn(event: FormEvent) {
    event.preventDefault(); setError(''); setLoading(true);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (authError) setError(authError.message);
    else setPassword('');
  }

  async function requestPasswordReset(event: FormEvent) {
    event.preventDefault(); setError(''); setNotice(''); setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
    });
    setLoading(false);
    if (resetError) setError(resetError.message);
    else setResetEmailSent(true);
  }

  async function saveNewPassword(event: FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    if (newPassword !== confirmPassword) { setError('Passwords do not match.'); return; }
    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (updateError) { setError(updateError.message); return; }
    setRecoveryMode(false); setNewPassword(''); setConfirmPassword(''); setPassword('');
    setNotice('Password saved. Sign in with your new password.');
    await supabase.auth.signOut();
  }

  if (loading) return <main className="p-8 text-center">Connecting to Kitchen Inventory…</main>;
  if (recoveryMode) return <main className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-4"><form onSubmit={(e) => void saveNewPassword(e)} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow"><h1 className="text-xl font-semibold">Set a password</h1><p className="text-sm text-[#5C665F]">Choose a password for your Kitchen Inventory account.</p><label className="block text-sm">New password<input required type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><label className="block text-sm">Confirm password<input required type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><button disabled={loading} className="w-full rounded-lg bg-[#3D6B52] p-2 font-medium text-white">Save password</button>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form></main>;
  if (!session) return <main className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-4">{forgotPassword ? <form onSubmit={(e) => void requestPasswordReset(e)} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow"><h1 className="text-xl font-semibold">Reset your password</h1><p className="text-sm text-[#5C665F]">Enter your invited account email. The reset link returns to this app.</p><label className="block text-sm">Email<input required type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><button disabled={loading || resetEmailSent} className="w-full rounded-lg bg-[#3D6B52] p-2 font-medium text-white">Send reset link</button>{resetEmailSent && <p role="status" className="text-sm text-[#3D6B52]">If the account exists, a reset email has been sent.</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button type="button" onClick={() => { setForgotPassword(false); setResetEmailSent(false); setError(''); }} className="w-full text-sm underline">Back to sign in</button></form> : <form onSubmit={(e) => void signIn(e)} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow"><h1 className="text-xl font-semibold">Kitchen Inventory sign in</h1><p className="text-sm text-[#5C665F]">Accounts are invited by a manager; public sign-up is disabled.</p><label className="block text-sm">Email<input required type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><label className="block text-sm">Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><button disabled={loading} className="w-full rounded-lg bg-[#3D6B52] p-2 font-medium text-white">Sign in</button><button type="button" onClick={() => { setForgotPassword(true); setError(''); setNotice(''); }} className="w-full text-sm underline">Set or reset password</button>{notice && <p role="status" className="text-sm text-[#3D6B52]">{notice}</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form>}</main>;
  if (!role) return <main className="p-8"><p role="alert">{error || 'Your app role is not configured.'}</p><button className="mt-4 underline" onClick={() => void supabase.auth.signOut()}>Sign out</button></main>;
  return <ServicesProvider services={services}>{children(role, session.user.email ?? '', () => { void supabase.auth.signOut(); })}</ServicesProvider>;
}
