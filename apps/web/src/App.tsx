import { motion, MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { Board } from './Board';
import { Landing } from './Landing';
import { Labels } from './Labels';
import { sync } from './offline';
import { Login } from './Login';
import { Scan } from './Scan';
import { Orders } from './Orders';

export interface User {
  id: string;
  staffCode: string;
  name: string;
  role: 'OWNER' | 'SUPERVISOR' | 'WORKER';
  stage: { id: number; name: string } | null;
}

const roleName = { OWNER: 'Owner', SUPERVISOR: 'Supervisor', WORKER: 'Floor worker' };

export function App() {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [team, setTeam] = useState<User[]>([]);

  useEffect(() => {
    // Without signal, carry on as the last person who signed in on this device.
    const saved = () => JSON.parse(localStorage.getItem('ff_user') ?? 'null') as User | null;
    fetch('/api/auth/me', { signal: AbortSignal.timeout(6000) })
      .then(async (res) => {
        if (res.ok) return setUser(await res.json());
        if (res.status >= 500) return setUser(saved());
        localStorage.removeItem('ff_user');
        setUser(null);
      })
      .catch(() => setUser(saved()));
  }, []);

  // Remember who is signed in, and send waiting scans whenever possible.
  useEffect(() => {
    if (!user) return;
    localStorage.setItem('ff_user', JSON.stringify(user));
    const run = () => void sync(user.id);
    run();
    window.addEventListener('online', run);
    const timer = window.setInterval(run, 15_000);
    return () => {
      window.removeEventListener('online', run);
      window.clearInterval(timer);
    };
  }, [user]);

  useEffect(() => {
    setTeam([]);
    if (!user || user.role === 'WORKER') return;
    fetch('/api/staff')
      .then(async (res) => res.ok && setTeam(await res.json()))
      .catch(() => {});
  }, [user]);

  const [view, setView] = useState<'Board' | 'Scan' | 'Labels' | 'Orders'>('Board');

  const [signingIn, setSigningIn] = useState(false);

  async function signOut() {
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    if (!res?.ok) return window.alert('Connect to the internet to sign out.');
    {
      localStorage.removeItem('ff_user');
      localStorage.removeItem('ff_board');
      setView('Board');
      setSigningIn(false);
      setUser(null);
    }
  }

  if (user === undefined) return <p className="p-10 text-muted">Loading…</p>;

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:pb-10">
        {!user ? (
          signingIn ? (
            <>
              <button onClick={() => setSigningIn(false)} className="text-muted">← Back</button>
              <Login onSignIn={setUser} />
            </>
          ) : (
            <Landing onSignIn={() => setSigningIn(true)} />
          )
        ) : (
          <>
        <header className="flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="" className="size-11" />
            <div>
              <h1 className="font-display text-3xl leading-none">FlowFloor</h1>
              <p className="mt-1 text-sm text-muted">
                {user.name}, {roleName[user.role].toLowerCase()}
              </p>
            </div>
          </div>
          <button onClick={signOut} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm">
            Sign out
          </button>
        </header>

        {/* Bottom bar on phones, where a thumb can reach it. */}
        <nav className="fixed inset-x-0 bottom-0 z-10 flex gap-1 border-t border-white/10 bg-denim/90 p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur md:static md:mt-6 md:w-fit md:rounded-full md:border md:bg-white/5 md:p-1 print:hidden">
          {(['Board', 'Scan', ...(user.role === 'WORKER' ? [] : ['Labels']), ...(user.role === 'OWNER' ? ['Orders'] : [])] as (typeof view)[]).map((name) => (
            <button key={name} onClick={() => setView(name)} aria-current={view === name ? 'page' : undefined}
              className={`relative flex-1 rounded-full px-3 py-3 md:px-6 md:py-2 ${view === name ? 'text-denim' : 'text-muted'}`}>
              {view === name && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-tailor" />}
              <span className="relative font-medium">{name}</span>
            </button>
          ))}
        </nav>

        {view === 'Orders' && user.role === 'OWNER' ? <Orders /> : view === 'Scan' ? <Scan user={user} /> : view === 'Labels' && user.role !== 'WORKER' ? <Labels /> : <Board user={user} />}

        {view === 'Board' && team.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-2xl">{user.role === 'OWNER' ? 'Team' : 'Floor workers'}</h2>
            <ul className="mt-3 divide-y divide-white/10">
              {team.map((person) => (
                <li key={person.id} className="flex justify-between gap-3 py-2">
                  <span className="flex items-center gap-3">
                    <span aria-hidden className="grid size-9 place-items-center rounded-full bg-thread/20 text-sm text-thread">
                      {person.name.split(' ').map((w) => w[0]).join('')}
                    </span>
                    {person.name}
                  </span>
                  <span className="text-muted">{person.stage?.name ?? roleName[person.role]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
          </>
        )}
      </main>
    </MotionConfig>
  );
}
