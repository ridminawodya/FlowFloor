import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

interface Data {
  bottleneck: { name: string; pieces: number; days: number } | null;
  orders: { id: string; code: string; buyer: string; dueDate: string; finish: string; status: string; heldAt: string }[];
}

const day = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// Reloads whenever the board's data changes.
export function Warnings({ refresh }: { refresh: unknown }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    fetch('/api/warnings')
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const next = await res.json();
        if (current) { setData(next); setFailed(false); }
      })
      .catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [refresh]);

  if (failed) return <p role="alert" className="mb-4 text-alert">Could not check for warnings.</p>;
  if (!data) return null;
  const problems = data.orders.filter((o) => o.status === 'LATE' || o.status === 'AT_RISK');

  return (
    <section className="mb-4 rounded-3xl border border-white/10 bg-white/5 p-4">
      <h2 className="font-display text-2xl">Needs attention</h2>
      {data.bottleneck && (
        <p className="mt-1 text-muted">
          Bottleneck: <strong className="text-tailor">{data.bottleneck.name}</strong>, {data.bottleneck.pieces} pieces
          waiting, about {data.bottleneck.days.toFixed(1)} days of work.
        </p>
      )}
      {!problems.length && <p className="mt-2 text-thread">All open orders look on track.</p>}
      <ul className="mt-3 grid gap-2 md:grid-cols-2">
        {problems.map((o) => (
          <motion.li key={o.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className={`rounded-xl border-l-4 bg-panel p-3 ${o.status === 'LATE' ? 'border-alert' : 'border-tailor'}`}>
            <p className="font-medium">
              <span className={o.status === 'LATE' ? 'text-alert' : 'text-tailor'}>
                {o.status === 'LATE' ? 'Late' : 'At risk'}:
              </span>{' '}
              {o.code}, {o.buyer}
            </p>
            <p className="text-sm text-muted">
              Due {day(o.dueDate)}, estimated finish {day(o.finish)}. Longest wait: {o.heldAt}.
            </p>
          </motion.li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Estimates assume Sundays and Poya days off.</p>
    </section>
  );
}
