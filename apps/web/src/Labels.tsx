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
      <button onClick={() => window.print()} className="rounded-lg border border-white/20 px-4 py-2 print:hidden">
        Print labels
      </button>
      <p role="alert" className="text-alert">{error}</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3">
        {labels?.map((l) => (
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
