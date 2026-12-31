import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { User } from './App';
import { Warnings } from './Warnings';
import { CountUp, FlowLine, Ring, stageColors } from './FlowLine';

interface Order {
  id: string;
  code: string;
  buyer: string;
  style: string;
  dueDate: string;
  // Sent to owners and supervisors only.
  bundles?: number;
  packed?: number;
  progress?: number;
  waiting: Record<string, number>;
}

interface BoardData {
  stages: { id: number; name: string }[];
  orders: Order[];
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function dueChip(iso: string) {
  const days = Math.round((Date.parse(`${iso}T00:00:00`) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  if (days < 0) return { text: `${-days}d overdue`, tone: 'bg-alert text-denim' };
  if (days <= 3) return { text: days ? `${days}d left` : 'Due today', tone: 'bg-tailor text-denim' };
  return { text: `${days}d left`, tone: 'bg-white/10 text-muted' };
}

const waitingAt = (orders: Order[], stageId: number) =>
  orders.reduce((n, o) => n + (o.waiting[stageId] ?? 0), 0);

export function Board({ user }: { user: User }) {
  const [data, setData] = useState<BoardData | null>(null);
  const [live, setLive] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [only, setOnly] = useState('');
  const [toast, setToast] = useState('');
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

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function advance(orderId: string, stageId: number) {
    setBusy(true);
    const res = await fetch(`/api/orders/${orderId}/stages/${stageId}/advance`, { method: 'POST' })
      .catch(() => null);
    await load();
    if (res?.ok) setToast('Bundle marked done. Undo it from the Scan tab.');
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

      <AnimatePresence>
        {toast && (
          <motion.p role="status" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            className="fixed inset-x-4 bottom-24 z-20 mx-auto max-w-sm rounded-2xl bg-thread p-4 text-center text-denim shadow-xl md:bottom-8">
            {toast}
          </motion.p>
        )}
      </AnimatePresence>

      {!data && !message && (
        <div aria-label="Loading board" className="grid gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-white/5" />)}
        </div>
      )}

      {data && canAdvance && (
        <dl className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['Open orders', data.orders.length],
            ['Bundles in progress', data.stages.reduce((n, s) => n + waitingAt(data.orders, s.id), 0)],
            ['Bundles packed', data.orders.reduce((n, o) => n + (o.packed ?? 0), 0)],
            ['Due within 3 days', data.orders.filter((o) => (o.progress ?? 0) < 100 && dueChip(o.dueDate).tone.includes('denim')).length],
          ].map(([label, value], i) => (
            <motion.div key={label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-display text-4xl"><CountUp value={Number(value)} /></dd>
            </motion.div>
          ))}
        </dl>
      )}

      {data && canAdvance && (
        <>
          <Warnings refresh={data} />
          <FlowLine stages={data.stages.map((s) => ({ name: s.name, waiting: waitingAt(data.orders, s.id) }))} />
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {[{ id: '', buyer: 'All orders' }, ...data.orders].map((o) => (
              <button key={o.id} onClick={() => setOnly(o.id)} aria-pressed={only === o.id}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm ${only === o.id ? 'border-tailor bg-tailor text-denim' : 'border-white/15'}`}>
                {o.buyer}
              </button>
            ))}
          </div>
        </>
      )}

      <ol className={`grid gap-4 ${canAdvance ? 'md:grid-cols-4' : 'mx-auto max-w-md'}`}>
        {data?.stages.map((stage, column) => (
          <li
            key={stage.id}
            className={`rounded-2xl border border-white/10 bg-white/[0.03] p-3 ${user.stage?.id === stage.id ? 'order-first ring-2 ring-tailor md:order-none' : ''}`}
          >
            <h2 className="flex items-center justify-between border-b-2 pb-2 font-display text-xl" style={{ borderColor: stageColors[column % 4] }}>
              {stage.name}
              <span className="rounded-full bg-white/10 px-2.5 text-base">{waitingAt(data.orders, stage.id)}</span>
            </h2>
            {!waitingAt(data.orders, stage.id) && <p className="py-4 text-center text-sm text-muted">Nothing waiting</p>}
            <ul className="mt-2 space-y-2">
              <AnimatePresence initial={false}>
                {data.orders.filter((o) => o.waiting[stage.id] && (!only || o.id === only)).map((order) => (
                  <motion.li
                    key={order.id}
                    layout
                    initial={{ opacity: 0, x: -24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 24 }}
                    whileHover={{ y: -3 }}
                    style={{ borderLeft: `4px solid ${stageColors[column % 4]}` }}
                    className="rounded-xl border border-white/10 bg-panel p-3 shadow-lg shadow-black/20"
                  >
                    <p className="flex items-start justify-between gap-2 font-medium">
                      {order.buyer}
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${dueChip(order.dueDate).tone}`}>
                        {dueChip(order.dueDate).text}
                      </span>
                    </p>
                    <p className="text-sm text-muted">{order.style}</p>
                    <p className="mt-2 text-sm">
                      <motion.strong
                        key={order.waiting[stage.id]}
                        initial={{ color: '#f2cf5b' }}
                        animate={{ color: '#eef0f6' }}
                        transition={{ duration: 1.2 }}
                      >
                        {order.waiting[stage.id]}{canAdvance && ` of ${order.bundles}`}
                      </motion.strong>{' '}
                      {canAdvance ? 'bundles here' : 'bundles waiting'}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-xs text-muted">{order.code}<br />Due {shortDate(order.dueDate)}</p>
                      {order.progress !== undefined && <Ring percent={order.progress} />}
                    </div>
                    {canAdvance && (
                      <button
                        disabled={busy}
                        onClick={() => advance(order.id, stage.id)}
                        className="mt-3 w-full rounded-lg bg-white/10 py-2 text-sm disabled:opacity-50"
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
    </section>
  );
}
