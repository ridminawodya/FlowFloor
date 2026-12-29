import { motion } from 'motion/react';
import { stageColors } from './FlowLine';

const stages = ['Cutting', 'Sewing', 'Finishing', 'Packing'];

const features = [
  ['Live floor board', 'See where every order is waiting. Screens update as soon as work is recorded.'],
  ['Scan with any phone', 'Point the camera at a bundle’s QR label and save. No special scanner needed.'],
  ['Right access for each role', 'Owners and supervisors oversee and correct. Floor workers record their own stage.'],
];

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.5 },
});

export function Landing({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div>
      <header className="flex items-center justify-between">
        <p className="flex items-center gap-3 font-display text-2xl">
          <img src="/icon.svg" alt="" className="size-10" /> FlowFloor
        </p>
        <button onClick={onSignIn} className="rounded-full border border-white/15 bg-white/5 px-5 py-2">
          Sign in
        </button>
      </header>

      <section className="py-14 text-center md:py-24">
        <motion.h1 {...rise(0)} className="mx-auto max-w-3xl font-display text-5xl leading-tight md:text-7xl">
          Know where every order is, <span className="text-tailor">right now</span>
        </motion.h1>
        <motion.p {...rise(0.15)} className="mx-auto mt-5 max-w-xl text-lg text-muted">
          Production tracking for small garment workshops, from the cutting table to the packing bench.
        </motion.p>
        <motion.button {...rise(0.3)} onClick={onSignIn}
          className="mt-8 rounded-full bg-tailor px-8 py-4 font-display text-xl text-denim shadow-lg shadow-tailor/20">
          Open the workshop
        </motion.button>
      </section>

      <div className="relative">
        <div aria-hidden className="stitch absolute left-[12%] right-[12%] top-7" />
        <ol className="relative grid grid-cols-4 text-center">
          {stages.map((stage, i) => (
            <motion.li key={stage} {...rise(0.45 + i * 0.12)}>
              <span className="mx-auto grid size-14 place-items-center rounded-full border-4 bg-denim font-display text-xl"
                style={{ borderColor: stageColors[i] }}>
                {i + 1}
              </span>
              <p className="mt-2 text-sm">{stage}</p>
            </motion.li>
          ))}
        </ol>
      </div>

      <ul className="mt-14 grid gap-4 md:grid-cols-3">
        {features.map(([title, text], i) => (
          <motion.li key={title} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ delay: i * 0.1 }}
            className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <h2 className="font-display text-2xl" style={{ color: stageColors[i] }}>{title}</h2>
            <p className="mt-2 text-muted">{text}</p>
          </motion.li>
        ))}
      </ul>

      <p className="mt-12 text-center text-sm text-muted">A portfolio project. All workshop data is fictional.</p>
    </div>
  );
}
