import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import type { User } from './App';
import { discard, enqueue, listQueue, sync, type Queued } from './offline';

// Serve the QR decoder from this app, not a CDN, ready for offline use.
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
});

interface Recent { id: string; code: string; stage: string; by: string }

export function Scan({ user }: { user: User }) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState('');
  const [rejected, setRejected] = useState('0');
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  // One ID per scanned bundle, reused if Save is retried.
  const scanId = useRef('');
  const canUndo = user.role !== 'WORKER';
  const [queue, setQueue] = useState<Queued[]>([]);
  const [stageId, setStageId] = useState('');
  const [stages] = useState<{ id: number; name: string }[]>(
    () => JSON.parse(localStorage.getItem('ff_board') ?? 'null')?.board.stages ?? [],
  );

  useEffect(() => {
    const read = () => void listQueue(user.id).then(setQueue);
    read();
    window.addEventListener('ff-queue', read);
    return () => window.removeEventListener('ff-queue', read);
  }, [user.id]);

  // Every scan is stored on the phone first, then sent.
  async function save() {
    if (canUndo && !stageId && !navigator.onLine) {
      return setResult({ ok: false, message: 'Offline: choose the stage first.' });
    }
    setBusy(true);
    const id = scanId.current || crypto.randomUUID();
    try {
      await enqueue({
        id, userId: user.id, qrCode: code.trim().toUpperCase(), rejectedQty: Number(rejected),
        stageId: Number(stageId) || undefined, scannedAt: new Date().toISOString(),
      });
      await sync(user.id);
      // A sync already running may have missed this scan, so run once more.
      await sync(user.id);
      const left = (await listQueue(user.id)).find((s) => s.id === id);
      setResult(left?.error ? { ok: false, message: left.error }
        : { ok: true, message: left ? 'Saved on this phone. It will sync when you are online.' : 'Synced with the server.' });
      setCode('');
      scanId.current = '';
      await loadRecent();
    } catch {
      setResult({ ok: false, message: 'This phone could not store the scan. Try again.' });
    }
    setBusy(false);
  }

  const found = useCallback((value: string) => {
    scanId.current = crypto.randomUUID();
    setCode(value);
    setRejected('0');
    setResult(null);
    setCamera(false);
    navigator.vibrate?.(80);
  }, []);

  useEffect(() => {
    if (!camera) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const detector = new BarcodeDetector({ formats: ['qr_code'] });

    async function look() {
      try {
        const [hit] = await detector.detect(video.current!);
        if (hit && !stopped) return found(hit.rawValue);
      } catch {
        // The video has no frame yet.
      }
      if (!stopped) timer = window.setTimeout(look, 200);
    }

    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      video.current!.srcObject = stream;
      await video.current!.play();
      void look();
    })().catch(() => {
      if (stopped) return;
      setCamera(false);
      setResult({ ok: false, message: 'Camera not available. Allow camera access or type the code.' });
    });

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera, found]);

  const loadRecent = useCallback(async () => {
    if (!canUndo) return;
    const res = await fetch('/api/scans/recent').catch(() => null);
    if (res?.ok) setRecent(await res.json());
  }, [canUndo]);

  useEffect(() => void loadRecent(), [loadRecent]);

  async function send(url: string, body?: object) {
    setBusy(true);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    }).catch(() => null);
    const data = res && res.status !== 204 ? await res.json().catch(() => null) : null;
    setResult({
      ok: !!res?.ok,
      message: data?.message ?? (res?.ok ? 'Scan undone' : 'Not saved. Check your connection.'),
    });
    if (res?.ok && body) setCode('');
    await loadRecent();
    setBusy(false);
  }

  return (
    <section className="mx-auto mt-6 max-w-md">
      <button onClick={() => setCamera(!camera)} className="w-full rounded-xl bg-tailor py-5 font-display text-2xl text-denim">
        {camera ? 'Stop camera' : 'Scan a bundle'}
      </button>
      {camera && (
        <div className="relative mt-3 overflow-hidden rounded-3xl">
          <video ref={video} muted playsInline className="w-full" />
          <div aria-hidden className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-tailor/80 shadow-[0_0_0_999px_rgb(0_0_0/0.35)]" />
          <div aria-hidden className="scanline absolute inset-x-10 h-0.5 bg-thread shadow-[0_0_12px_2px_#4fc3b5]" />
        </div>
      )}

      <label className="mt-4 block">
        Bundle code
        <input value={code} autoCapitalize="characters" placeholder="SO-2042-B01"
          onChange={(e) => { scanId.current = crypto.randomUUID(); setCode(e.target.value); }}
          className="mt-1 w-full rounded-lg bg-panel px-4 py-3 text-lg" />
      </label>
      <label className="mt-3 block">
        Rejected pieces
        <input value={rejected} type="number" min="0" inputMode="numeric"
          onChange={(e) => setRejected(e.target.value)}
          className="mt-1 w-full rounded-lg bg-panel px-4 py-3 text-lg" />
      </label>
      {canUndo && (
        <label className="mt-3 block">
          Stage
          <select value={stageId} onChange={(e) => setStageId(e.target.value)} className="mt-1 w-full rounded-lg bg-panel px-4 py-3">
            <option value="">Next waiting (online only)</option>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      <button disabled={busy || !code.trim()} onClick={save}
        className="mt-4 w-full rounded-xl border-2 border-thread py-4 text-lg disabled:opacity-40">
        {user.stage ? `Save: ${user.stage.name} done` : 'Save as done'}
      </button>

      <div role="status" className="mt-4">
        {result && (
          <motion.p key={result.message} initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            className={`rounded-lg p-4 text-denim ${result.ok ? 'bg-thread' : 'bg-alert'}`}>
            {result.ok && (
              <svg viewBox="0 0 24 24" className="mx-auto mb-2 size-14" aria-hidden>
                <motion.path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4 }} />
              </svg>
            )}
            {result.message}
          </motion.p>
        )}
      </div>

      {queue.length > 0 && (
        <>
          <h2 className="mt-6 font-display text-xl">On this phone ({queue.length})</h2>
          <ul className="divide-y divide-white/10">
            {queue.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                <span>{s.qrCode}<br />
                  <small className={s.error ? 'text-alert' : 'text-tailor'}>{s.error ?? 'Waiting to sync'}</small>
                </span>
                {s.error && (
                  <button onClick={() => discard(s.id)} className="rounded-md border border-white/20 px-4 py-2">Dismiss</button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="mt-8 font-display text-xl">Latest scans</h2>
          <ul className="divide-y divide-white/10">
            {recent.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                <span>{s.code}, {s.stage}<br /><small className="text-muted">{s.by}</small></span>
                <button disabled={busy} onClick={() => send(`/api/scans/${s.id}/undo`)}
                  className="rounded-md border border-white/20 px-4 py-2">Undo</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
