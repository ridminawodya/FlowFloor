import { motion, MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';

const stages = ['Cutting', 'Sewing', 'Finishing', 'Packing'];

type Status = 'checking' | 'online' | 'offline';

const statusText: Record<Status, string> = {
  checking: 'Connecting to the server…',
  online: 'Server connected',
  offline: 'Server not reachable',
};

const statusColor: Record<Status, string> = {
  checking: 'bg-tailor',
  online: 'bg-thread',
  offline: 'bg-alert',
};

export function App() {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => setStatus(res.ok ? 'online' : 'offline'))
      .catch(() => setStatus('offline'));
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto max-w-4xl px-5 py-10">
        <h1 className="font-display text-4xl">FlowFloor</h1>
        <p role="status" className="mt-2 flex items-center gap-2 text-muted">
          <span className={`size-2.5 rounded-full ${statusColor[status]}`} />
          {statusText[status]}
        </p>

        {/* A stitched thread joins the four stations in the order work moves. */}
        <ol className="mt-10 flex flex-col md:flex-row">
          {stages.map((stage, i) => (
            <li key={stage} className="flex flex-1 flex-col md:flex-row md:items-center">
              <div className="rounded-lg bg-panel px-4 py-5 md:flex-1">
                <h2 className="font-display text-xl">{stage}</h2>
                <p className="text-sm text-muted">No orders yet</p>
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
      </main>
    </MotionConfig>
  );
}
