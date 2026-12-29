// Fictional demo workshop. Safe to run twice: it does nothing if data exists.
import { randomUUID } from 'node:crypto';
import { dbOptions, hashPin } from './db.js';
import { PrismaClient, Role } from './generated/prisma/client.js';

const pin = process.env.SEED_PIN ?? '';
if (!/^\d{6}$/.test(pin)) throw new Error('SEED_PIN in apps/api/.env must be 6 digits');

const db = new PrismaClient(dbOptions());

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000);

async function seed() {
  if (await db.stage.count()) {
    console.log('Data already exists. Nothing changed.');
    return;
  }

  await db.$transaction(
    async (tx) => {
      const stages = await tx.stage.createManyAndReturn({
        data: [
          { name: 'Cutting', sequence: 1, dailyCapacity: 600 },
          { name: 'Sewing', sequence: 2, dailyCapacity: 240 },
          { name: 'Finishing', sequence: 3, dailyCapacity: 350 },
          { name: 'Packing', sequence: 4, dailyCapacity: 500 },
        ],
      });
      stages.sort((a, b) => a.sequence - b.sequence);

      const staff: [string, string, Role, number | null][] = [
        ['FF01', 'Chamari Wickramasinghe', Role.OWNER, null],
        ['FF02', 'Ruwan Jayasuriya', Role.SUPERVISOR, null],
        ['FF11', 'Nimali Perera', Role.WORKER, stages[0].id],
        ['FF12', 'Fathima Rizna', Role.WORKER, stages[1].id],
        ['FF13', 'Kavitha Selvaraj', Role.WORKER, stages[2].id],
        ['FF14', 'Tharindu Bandara', Role.WORKER, stages[3].id],
      ];
      const users = await tx.user.createManyAndReturn({
        data: staff.map(([staffCode, name, role, stageId]) => ({
          staffCode, name, role, stageId, pinHash: hashPin(pin),
        })),
      });
      const workerAt = (stageId: number) => users.find((u) => u.stageId === stageId)!.id;

      // done = how many stages each bundle has completed
      const orders = [
        { code: 'SO-2041', buyer: 'Coral Cove Resortwear', style: 'Linen wrap blouse', colour: 'Sea green', due: 6, done: [4, 3, 2, 2, 1, 1] },
        { code: 'SO-2042', buyer: 'Hillside School Outfitters', style: 'Pleated uniform skirt', colour: 'Navy', due: 3, done: [2, 1, 1, 1, 1, 0, 0, 0] },
        { code: 'SO-2043', buyer: 'Lotus Lane Boutique', style: 'Batik sundress', colour: 'Indigo', due: 14, done: [1, 1, 0, 0] },
        { code: 'SO-2044', buyer: 'Peak Trail Hotels', style: 'Staff polo shirt', colour: 'Charcoal', due: 21, done: [0, 0, 0, 0, 0] },
      ];
      const sizes = ['S', 'M', 'L', 'XL'];

      for (const { code, buyer, style, colour, due, done } of orders) {
        const order = await tx.order.create({
          data: { code, buyer, style, quantity: done.length * 20, dueDate: daysFromNow(due) },
        });
        for (const [i, completed] of done.entries()) {
          const bundle = await tx.bundle.create({
            data: {
              orderId: order.id,
              qrCode: `${code}-B${String(i + 1).padStart(2, '0')}`,
              size: sizes[i % sizes.length],
              colour,
              quantity: 20,
            },
          });
          await tx.scanEvent.createMany({
            data: stages.slice(0, completed).map((stage, n) => ({
              id: randomUUID(),
              bundleId: bundle.id,
              stageId: stage.id,
              userId: workerAt(stage.id),
              scannedAt: daysFromNow((n - completed) / 3),
            })),
          });
        }
      }
    },
    { timeout: 60_000 },
  );
  console.log('Added 4 stages, 6 staff, 4 orders and 23 bundles.');
}

try {
  await seed();
} finally {
  await db.$disconnect();
}
