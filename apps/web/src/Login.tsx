import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import type { User } from './App';

const field = 'mt-1 w-full rounded-lg border border-white/15 bg-denim px-4 py-3 text-lg outline-none focus:border-tailor';

export function Login({ onSignIn }: { onSignIn: (user: User) => void }) {
  const [staffCode, setStaffCode] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffCode, pin }),
      });
      const data = await res.json();
      if (res.ok) return onSignIn(data);
      setError(data.message ?? 'Sign-in failed. Try again.');
    } catch {
      setError('Server not reachable. Check your connection.');
    }
    setPin('');
    setAttempt((n) => n + 1);
    setBusy(false);
  }

  return (
    <motion.form
      key={attempt}
      animate={attempt ? { x: [0, -8, 8, -4, 0] } : undefined}
      transition={{ duration: 0.3 }}
      onSubmit={submit}
      className="mx-auto mt-16 max-w-sm rounded-xl border-t-2 border-dashed border-tailor bg-panel p-6"
    >
      <img src="/icon.svg" alt="" className="size-16" />
      <h1 className="mt-4 font-display text-4xl">FlowFloor</h1>
      <p className="text-muted">Sign in to the workshop floor</p>
      <label className="mt-6 block">
        Staff code
        <input className={field} value={staffCode} onChange={(e) => setStaffCode(e.target.value)}
          autoCapitalize="characters" autoComplete="username" required />
      </label>
      <label className="mt-4 block">
        PIN
        <input className={field} type="password" inputMode="numeric" value={pin}
          onChange={(e) => setPin(e.target.value)} autoComplete="current-password" required />
      </label>
      <p role="alert" className="mt-3 min-h-6 text-alert">{error}</p>
      <button disabled={busy} className="mt-2 w-full rounded-lg bg-tailor py-3 font-display text-lg text-denim disabled:opacity-60">
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </motion.form>
  );
}
