import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishDate, forecast, isWorkingDay } from './forecast.js';

test('Sundays and Poya days are not working days', () => {
  assert.equal(isWorkingDay('2027-01-03'), false);
  assert.equal(isWorkingDay('2027-01-22'), false);
  assert.equal(isWorkingDay('2027-01-23'), true);
});

test('finish date skips days off', () => {
  assert.equal(finishDate('2027-01-21', 2), '2027-01-23');
  assert.equal(finishDate('2027-01-02', 1.5), '2027-01-04');
});

test('earlier orders delay later ones', () => {
  const stages = [{ name: 'Sewing', dailyCapacity: 100 }];
  const result = forecast(stages, [
    { id: 'later', dueDate: '2027-01-05', remaining: [100] },
    { id: 'first', dueDate: '2027-01-04', remaining: [200] },
  ], '2027-01-04');
  assert.deepEqual(result.map((r) => [r.id, r.finish, r.status]), [
    ['first', '2027-01-05', 'AT_RISK'],
    ['later', '2027-01-06', 'AT_RISK'],
  ]);
  assert.equal(result[0].heldAt, 'Sewing');
});

test('overdue and finished orders', () => {
  const stages = [{ name: 'Sewing', dailyCapacity: 100 }];
  const [late, done] = forecast(stages, [
    { id: 'late', dueDate: '2027-01-01', remaining: [10] },
    { id: 'done', dueDate: '2027-01-09', remaining: [0] },
  ], '2027-01-04');
  assert.equal(late.status, 'LATE');
  assert.equal(done.status, 'DONE');
});
