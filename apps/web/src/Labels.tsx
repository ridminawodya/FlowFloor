import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface Label {
  qrCode: string;
  size: string;
  colour: string;
  quantity: number;
  order: { buyer: string; style: string };
  image: string;
}

export function Labels() {
  const [labels, setLabels] = useState<Label[] | null>(null);
  const [error, setError] = useState('');
  const [order, setOrder] = useState('');

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/labels');
      if (!res.ok) throw new Error();
      const rows: Omit<Label, 'image'>[] = await res.json();
      setLabels(await Promise.all(rows.map(async (row) => ({
        ...row, image: await QRCode.toDataURL(row.qrCode, { margin: 2, width: 240 }),
      }))));
    })().catch(() => setError('Could not load labels.'));
  }, []);

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {['', ...new Set(labels?.map((l) => l.order.buyer))].map((buyer) => (
          <button key={buyer} onClick={() => setOrder(buyer)} aria-pressed={order === buyer}
            className={`rounded-full border px-4 py-2 text-sm ${order === buyer ? 'border-tailor bg-tailor text-denim' : 'border-white/15'}`}>
            {buyer || 'All orders'}
          </button>
        ))}
        <button onClick={() => window.print()} disabled={!labels}
          className="rounded-full bg-thread px-5 py-2 font-medium text-denim disabled:opacity-50 md:ml-auto">
          Print {order ? 'these labels' : 'all labels'}
        </button>
      </div>
      {!labels && !error && <p className="mt-4 animate-pulse text-muted">Making QR codes…</p>}
      <p role="alert" className="text-alert">{error}</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3">
        {labels?.filter((l) => !order || l.order.buyer === order).map((l) => (
          <li key={l.qrCode} className="break-inside-avoid rounded-lg border border-black/20 bg-white p-2 text-center text-xs text-black">
            <img src={l.image} alt={`QR code for ${l.qrCode}`} className="mx-auto w-full max-w-40" />
            <p className="text-sm font-semibold">{l.qrCode}</p>
            <p>{l.order.buyer}</p>
            <p>{l.order.style}, {l.colour}</p>
            <p>Size {l.size}, {l.quantity} pcs</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
