import { motion, MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { Login } from './Login';

const stages = ['Cutting', 'Sewing', 'Finishing', 'Packing'];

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

  async function signOut() {
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    if (res?.ok) setUser(null);
  }

  if (user === undefined) return <p className="p-10 text-muted">Loading…</p>;

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto max-w-4xl px-5 py-10">
        {!user ? (
          <Login onSignIn={setUser} />
        ) : (
          <>
        <header className="flex items-start justify-between gap-4">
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

        {/* A stitched thread joins the four stations in the order work moves. */}
        <ol className="mt-10 flex flex-col md:flex-row">
          {stages.map((stage, i) => (
            <li key={stage} className="flex flex-1 flex-col md:flex-row md:items-center">
              <div className={`rounded-lg bg-panel px-4 py-5 md:flex-1 ${user.stage?.name === stage ? 'ring-2 ring-tailor' : ''}`}>
                <h2 className="font-display text-xl">{stage}</h2>
                <p className="text-sm text-muted">{user.stage?.name === stage ? 'Your stage' : 'Orders come next'}</p>
              </div>
              {i < stages.length - 1 && (
                <motion.span
                  aria-hidden
                  className="ml-6 h-6 border-l-2 border-dashed border-tailor md:ml-0 md:h-0 md:w-6 md:border-l-0 md:border-t-2"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.25 * (i + 1) }}
                />
              )}
            </li>
          ))}
        </ol>

        {team.length > 0 && (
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
