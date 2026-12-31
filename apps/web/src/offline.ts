import { Dexie, type EntityTable } from 'dexie';

export interface Queued {
  id: string; // also the server's ID, so a resend is never saved twice
  userId: string;
  qrCode: string;
  stageId?: number;
  rejectedQty: number;
  scannedAt: string;
  error?: string;
}

const db = new Dexie('flowfloor') as Dexie & { scans: EntityTable<Queued, 'id'> };
db.version(1).stores({ scans: 'id, userId' });

export const queueChanged = () => window.dispatchEvent(new Event('ff-queue'));
export const listQueue = (userId: string) => db.scans.where({ userId }).sortBy('scannedAt');
export const enqueue = async (scan: Queued) => { await db.scans.put(scan); queueChanged(); };
export const discard = async (id: string) => { await db.scans.delete(id); queueChanged(); };

let running: Promise<Record<string, string>> | null = null;

// Sends waiting scans in order. Returns the server's reply for each one handled.
export function sync(userId: string) {
  running ??= (async () => {
    const replies: Record<string, string> = {};
    for (const scan of await listQueue(userId)) {
      if (scan.error) continue;
      const res = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scan),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      // No signal, server trouble or signed out: keep everything and try later.
      if (!res || res.status === 401 || res.status >= 500) break;
      const message: string = (await res.json().catch(() => null))?.message ?? 'Refused by the server';
      replies[scan.id] = message;
      if (res.ok) await db.scans.delete(scan.id);
      else await db.scans.update(scan.id, { error: message });
    }
    queueChanged();
    return replies;
  })().finally(() => { running = null; });
  return running;
}
