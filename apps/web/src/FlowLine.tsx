import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useEffect } from 'react';

export const stageColors = ['#f2cf5b', '#4fc3b5', '#8fa8ff', '#f59ac0'];

export function CountUp({ value }: { value: number }) {
  const current = useMotionValue(0);
  const shown = useTransform(current, (n) => Math.round(n));
  useEffect(() => animate(current, value, { duration: 0.6 }).stop, [current, value]);
  return <motion.span>{shown}</motion.span>;
}

export function Ring({ percent }: { percent: number }) {
  return (
    <div className="relative size-12 shrink-0" role="progressbar" aria-label="Order progress" aria-valuenow={percent}>
      <svg viewBox="0 0 40 40" className="-rotate-90">
        <circle cx="20" cy="20" r="17" fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="4" />
        <motion.circle cx="20" cy="20" r="17" fill="none" stroke="#4fc3b5" strokeWidth="4" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: percent / 100 }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[11px]">{percent}%</span>
    </div>
  );
}

// The whole workshop at a glance: how much work is waiting at each station.
export function FlowLine({ stages }: { stages: { name: string; waiting: number }[] }) {
  const most = Math.max(1, ...stages.map((s) => s.waiting));
  return (
    <div className="relative mb-4 rounded-3xl border border-white/10 bg-white/5 p-4">
      <div aria-hidden className="stitch absolute left-[12%] right-[12%] top-11" />
      <ol className="relative grid grid-cols-4 text-center">
        {stages.map((stage, i) => (
          <li key={stage.name}>
            <div className="mx-auto grid size-14 place-items-center rounded-full border-4 bg-denim font-display text-2xl"
              style={{ borderColor: stageColors[i % 4] }}>
              <CountUp value={stage.waiting} />
            </div>
            <p className="mt-2 text-sm">{stage.name}</p>
            <div className="mx-auto mt-2 h-1.5 w-3/4 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full" style={{ background: stageColors[i % 4] }}
                initial={{ width: 0 }} animate={{ width: `${(stage.waiting / most) * 100}%` }} />
            </div>
            <p className="mt-1 h-4 text-xs text-muted">{stage.waiting === most ? 'Most waiting' : ''}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
