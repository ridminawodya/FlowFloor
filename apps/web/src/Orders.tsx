import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const field = 'mt-1 w-full rounded-lg border border-white/10 bg-denim px-3 py-3';
const empty = { buyer: '', style: '', colour: '', dueDate: '', bundleSize: '20' };

interface Row {
  id: string; code: string; buyer: string; style: string; quantity: number;
  dueDate: string; status: 'OPEN' | 'COMPLETED' | 'CANCELLED'; allPacked: boolean;
}

export function Orders() {
  const [form, setForm] = useState(empty);
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Row[]>([]);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState('');
  const [busy, setBusy] = useState(false);
  // Kept until the order is saved, so a retry cannot create it twice.
  const orderId = useRef(crypto.randomUUID());

  const per = Number(form.bundleSize) || 1;
  const pieces = SIZES.reduce((n, s) => n + (Number(sizes[s]) || 0), 0);
  const bundles = SIZES.reduce((n, s) => n + Math.ceil((Number(sizes[s]) || 0) / per), 0);

  const load = useCallback(async () => {
    const res = await fetch('/api/orders').catch(() => null);
    if (res?.ok) setRows(await res.json());
    else setResult({ ok: false, text: 'Could not load orders.' });
  }, []);
  useEffect(() => void load(), [load]);

  async function post(url: string, body?: object) {
    setBusy(true);
    const res = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
    }).catch(() => null);
    const data = res && res.status !== 204 ? await res.json().catch(() => null) : null;
    if (!res?.ok) setResult({ ok: false, text: data?.message ?? 'Not saved. Check your connection.' });
    await load();
    setBusy(false);
    return res?.ok ? (data ?? true) : null;
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const data = await post('/api/orders', { ...form, id: orderId.current, sizes });
    if (!data) return;
    setResult({ ok: true, text: `${data.code} created with ${data.bundles} bundles. Print them from Labels.` });
    orderId.current = crypto.randomUUID();
    setForm(empty);
    setSizes({});
  }

  async function close(id: string, action: 'complete' | 'cancel') {
    setConfirming('');
    if (await post(`/api/orders/${id}/${action}`)) setResult({ ok: true, text: 'Order updated.' });
  }

  const input = (key: keyof typeof empty, label: string, type = 'text') => (
    <label className="block">
      {label}
      <input type={type} required maxLength={60} value={form[key]} className={field}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <section className="mt-6 grid gap-6 lg:grid-cols-2">
      <form onSubmit={create} className="space-y-3 rounded-3xl border border-white/10 bg-panel p-5">
        <h2 className="font-display text-2xl">New order</h2>
        {input('buyer', 'Buyer')}
        {input('style', 'Style')}
        <div className="grid grid-cols-2 gap-3">
          {input('colour', 'Colour')}
          {input('dueDate', 'Due date', 'date')}
        </div>
        <fieldset>
          <legend>Pieces by size</legend>
          <div className="grid grid-cols-3 gap-2">
            {SIZES.map((s) => (
              <label key={s} className="block text-sm text-muted">
                {s}
                <input type="number" min="0" max="2000" inputMode="numeric" value={sizes[s] ?? ''} className={field}
                  onChange={(e) => setSizes({ ...sizes, [s]: e.target.value })} />
              </label>
            ))}
          </div>
        </fieldset>
        {input('bundleSize', 'Pieces per bundle', 'number')}
        <p className="text-muted">{pieces} pieces in {bundles} bundles</p>
        <button disabled={busy || !pieces} className="w-full rounded-xl bg-tailor py-3 font-display text-lg text-denim disabled:opacity-50">
          Create order
        </button>
      </form>

      <div>
        <div role="status">
          {result && (
            <motion.p key={result.text} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              className={`mb-3 rounded-xl p-3 text-denim ${result.ok ? 'bg-thread' : 'bg-alert'}`}>
              {result.text}
            </motion.p>
          )}
        </div>
        <ul className="space-y-2">
          {rows.map((o) => (
            <li key={o.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="font-medium">{o.code}, {o.buyer}</p>
              <p className="text-sm text-muted">{o.style}, {o.quantity} pcs, due {o.dueDate}</p>
              {o.status !== 'OPEN' ? (
                <p className="mt-1 text-sm text-muted">{o.status === 'COMPLETED' ? 'Completed' : 'Cancelled'}</p>
              ) : (
                <div className="mt-2 flex gap-2 text-sm">
                  {o.allPacked && (
                    <button disabled={busy} onClick={() => close(o.id, 'complete')} className="rounded-lg bg-thread px-4 py-2 text-denim">
                      Mark completed
                    </button>
                  )}
                  <button disabled={busy}
                    onClick={() => (confirming === o.id ? close(o.id, 'cancel') : setConfirming(o.id))}
                    className={`rounded-lg px-4 py-2 ${confirming === o.id ? 'bg-alert text-denim' : 'border border-white/20'}`}>
                    {confirming === o.id ? 'Tap again to cancel order' : 'Cancel order'}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
