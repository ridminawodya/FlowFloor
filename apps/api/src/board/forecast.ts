// Workshop days off: Sundays, and Poya days from Gazette 2493/05 (with the day after Vesak).
// Add each new year's dates when they are gazetted.
const POYA = new Set([
  '2027-01-22', '2027-02-20', '2027-03-22', '2027-04-20', '2027-05-19', '2027-05-20', '2027-06-18',
  '2027-07-18', '2027-08-16', '2027-09-15', '2027-10-15', '2027-11-13', '2027-12-13',
]);

export const isWorkingDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).getUTCDay() !== 0 && !POYA.has(date);

// The date on which the given number of working days, counted from today, is used up.
export function finishDate(today: string, workDays: number) {
  const day = new Date(`${today}T00:00:00Z`);
  let left = Math.max(1, Math.ceil(workDays - 1e-9));
  for (;;) {
    const date = day.toISOString().slice(0, 10);
    if (isWorkingDay(date) && --left === 0) return date;
    day.setUTCDate(day.getUTCDate() + 1);
  }
}

export interface Stage { name: string; dailyCapacity: number }
export interface Order { id: string; dueDate: string; remaining: number[] } // pieces left, per stage

// Orders are worked earliest due date first. Each stage takes one order at a time,
// and an order moves on only when its previous stage is finished (a cautious estimate).
export function forecast(stages: Stage[], orders: Order[], today: string) {
  const freeAt = stages.map(() => 0);
  return [...orders]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((order) => {
      let done = 0;
      let slowest = '';
      let longest = 0;
      stages.forEach((stage, i) => {
        const pieces = order.remaining[i];
        if (!pieces) return;
        const finish = Math.max(freeAt[i], done) + pieces / stage.dailyCapacity;
        if (finish - done > longest) {
          longest = finish - done;
          slowest = stage.name;
        }
        freeAt[i] = done = finish;
      });
      const finish = done ? finishDate(today, done) : today;
      const status = !done ? 'DONE' : order.dueDate < today ? 'LATE'
        : finish > order.dueDate ? 'AT_RISK' : 'ON_TRACK';
      return { id: order.id, finish, status, heldAt: slowest };
    });
}
