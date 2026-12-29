import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { User } from './App';

interface Order {
  id: string;
  code: string;
  buyer: string;
  style: string;
  dueDate: string;
  bundles: number;
  packed: number;
  progress: number;
  waiting: Record<string, number>;
}

interface BoardData {
  stages: { id: number; name: string }[];
  orders: Order[];
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function Board({ user }: { user: User }) {
  const [data, setData] = useState<BoardData | null>(null);
  const [live, setLive] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const canAdvance = user.role !== 'WORKER';

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/board');
      if (!res.ok) throw new Error();
      setData(await res.json());
      setMessage('');
    } catch {
      setMessage('Could not load the board. Refresh to try again.');
    }
  }, []);

  useEffect(() => {
    const socket = io();
    void load();
    // Reload on every (re)connect to catch anything missed while away.
    socket.on('connect', () => {
      setLive(true);
      void load();
    });
    socket.on('disconnect', () => setLive(false));
    socket.on('board:changed', load);
    return () => {
      socket.disconnect();
    };
  }, [load]);

  async function advance(orderId: string, stageId: number) {
    setBusy(true);
    const res = await fetch(`/api/orders/${orderId}/stages/${stageId}/advance`, { method: 'POST' })
      .catch(() => null);
    await load();
    if (!res?.ok) setMessage((await res?.json().catch(() => null))?.message ?? 'Not saved. Try again.');
    setBusy(false);
  }

  return (
    <section className="mt-8">
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        <span className={`size-2.5 rounded-full ${live ? 'bg-thread' : 'bg-tailor'}`} />
        {live ? 'Live' : 'Reconnecting…'}
      </p>
      <p role="alert" className="min-h-6 text-alert">{message}</p>

      <ol className="grid gap-4 md:grid-cols-4">
        {data?.stages.map((stage) => (
          <li
            key={stage.id}
            className={`rounded-xl border-t-2 border-dashed border-tailor bg-white/5 p-3 ${user.stage?.id === stage.id ? 'order-first ring-2 ring-tailor md:order-none' : ''}`}
          >
            <h2 className="font-display text-xl">{stage.name}</h2>
            <ul className="mt-2 space-y-2">
              <AnimatePresence initial={false}>
                {data.orders.filter((o) => o.waiting[stage.id]).map((order) => (
                  <motion.li
                    key={order.id}
                    layout
                    initial={{ opacity: 0, x: -24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 24 }}
                    className="rounded-lg bg-panel p-3"
                  >
                    <p className="font-medium">{order.buyer}</p>
                    <p className="text-sm text-muted">{order.style}</p>
                    <p className="mt-2 text-sm">
                      <motion.strong
                        key={order.waiting[stage.id]}
                        initial={{ color: '#f2cf5b' }}
                        animate={{ color: '#eef0f6' }}
                        transition={{ duration: 1.2 }}
                      >
                        {order.waiting[stage.id]} of {order.bundles}
                      </motion.strong>{' '}
                      bundles here
                    </p>
                    <div className="mt-2 h-1.5 rounded bg-white/10" role="progressbar"
                      aria-label="Order progress" aria-valuenow={order.progress}>
                      <motion.div className="h-full rounded bg-thread"
                        animate={{ width: `${order.progress}%` }} initial={false} />
                    </div>
                    <p className="mt-1 flex justify-between text-xs text-muted">
                      <span>{order.code}, {order.progress}%</span>
                      <span>Due {shortDate(order.dueDate)}</span>
                    </p>
                    {canAdvance && (
                      <button
                        disabled={busy}
                        onClick={() => advance(order.id, stage.id)}
                        className="mt-3 w-full rounded-md border border-white/20 py-2 text-sm disabled:opacity-50"
                      >
                        Mark 1 bundle done
                      </button>
                    )}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </li>
        ))}
      </ol>
      {data && (
        <p className="mt-3 text-sm text-muted">
          Packed bundles: {data.orders.reduce((n, o) => n + o.packed, 0)}
        </p>
      )}
    </section>
  );
}
