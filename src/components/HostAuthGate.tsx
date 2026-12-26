import { useEffect, useState, type FormEvent } from 'react';

export let hostCsrfToken: string | null = null;

export function HostAuthGate({ children }: { children: React.ReactNode | (() => React.ReactNode) }) {
  const [state, setState] = useState<{ ready: boolean; configured: boolean; authenticated: boolean }>({ ready: false, configured: false, authenticated: false });
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState('');
  async function check() {
    const response = await fetch('/api/auth/status', { credentials: 'same-origin' });
    const result = await response.json(); hostCsrfToken = result.csrfToken;
    setState({ ready: true, configured: result.configured, authenticated: result.authenticated });
  }
  useEffect(() => { void check().catch(() => setError('Unable to contact the host server.')); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    try { const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ username, password }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); hostCsrfToken = result.csrfToken; setState({ ready: true, configured: true, authenticated: true }); setPassword(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Login failed.'); }
  }
  if (state.authenticated) return <>{typeof children === 'function' ? children() : children}</>;
  return <main className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-4"><form onSubmit={(e) => void submit(e)} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow"><h1 className="text-xl font-semibold">Kitchen Pantry login</h1><p className="text-sm text-[#5C665F]">{!state.ready ? 'Connecting to host…' : !state.configured ? 'Ask the host to set login credentials in the Manager tab.' : 'Sign in to access shared inventory.'}</p>{state.configured && <><label className="block text-sm">Username<input required autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><label className="block text-sm">Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><button className="w-full rounded-lg bg-[#3D6B52] p-2 font-medium text-white">Sign in</button></>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</form></main>;
}
