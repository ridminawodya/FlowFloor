import { MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { Board } from './Board';
import { Labels } from './Labels';
import { Login } from './Login';
import { Scan } from './Scan';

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
    fetch('/api/auth/me')
      .then(async (res) => setUser(res.ok ? await res.json() : null))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    setTeam([]);
    if (!user || user.role === 'WORKER') return;
    fetch('/api/staff')
      .then(async (res) => res.ok && setTeam(await res.json()))
      .catch(() => {});
  }, [user]);

  const [view, setView] = useState<'Board' | 'Scan' | 'Labels'>('Board');

  async function signOut() {
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    if (res?.ok) {
      setView('Board');
      setUser(null);
    }
  }

  if (user === undefined) return <p className="p-10 text-muted">Loading…</p>;

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto max-w-6xl px-5 py-10">
        {!user ? (
          <Login onSignIn={setUser} />
        ) : (
          <>
        <header className="flex print:hidden items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl">FlowFloor</h1>
            <p className="mt-1 text-muted">
              {user.name}, {roleName[user.role].toLowerCase()}
            </p>
          </div>
          <button onClick={signOut} className="rounded-lg border border-white/20 px-4 py-2">
            Sign out
          </button>
        </header>

        <nav className="mt-6 flex gap-2 print:hidden">
          {(['Board', 'Scan', ...(user.role === 'WORKER' ? [] : ['Labels'])] as (typeof view)[]).map((name) => (
            <button key={name} onClick={() => setView(name)} aria-current={view === name}
              className={`rounded-lg px-5 py-3 ${view === name ? 'bg-tailor text-denim' : 'bg-panel'}`}>
              {name}
            </button>
          ))}
        </nav>

        {view === 'Scan' ? <Scan user={user} /> : view === 'Labels' && user.role !== 'WORKER' ? <Labels /> : <Board user={user} />}

        {view === 'Board' && team.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-2xl">Team</h2>
            <ul className="mt-3 divide-y divide-white/10">
              {team.map((person) => (
                <li key={person.id} className="flex justify-between gap-3 py-2">
                  <span>{person.name}</span>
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
