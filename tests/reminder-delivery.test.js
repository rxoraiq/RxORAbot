import test from 'node:test';
import assert from 'node:assert/strict';
import { claimPendingReminder } from '../tgcloud/lib/reminder-delivery.js';

const reminders = {
  id: 'reminders.id',
  status: 'reminders.status'
};

function createDb(returnedRows) {
  const calls = {};

  const db = {
    update(table) {
      calls.table = table;
      return {
        set(values) {
          calls.values = values;
          return this;
        },
        where(condition) {
          calls.condition = condition;
          return this;
        },
        returning(selection) {
          calls.selection = selection;
          return this;
        },
        async run() {
          calls.run = true;
          return returnedRows;
        }
      };
    }
  };

  return { db, calls };
}

const operators = {
  eq: (column, value) => ({ op: 'eq', column, value }),
  and: (...conditions) => ({ op: 'and', conditions })
};

test('claims a pending reminder only when UPDATE RETURNING returns its ID', async () => {
  const reminderId = 42;
  const { db, calls } = createDb([{ id: reminderId }]);

  const result = await claimPendingReminder(
    { db, reminders, ...operators },
    reminderId
  );

  assert.equal(result, true);
  assert.equal(calls.table, reminders);
  assert.deepEqual(calls.values, { status: 'sending' });
  assert.deepEqual(calls.condition, {
    op: 'and',
    conditions: [
      { op: 'eq', column: reminders.id, value: reminderId },
      { op: 'eq', column: reminders.status, value: 'pending' }
    ]
  });
  assert.deepEqual(calls.selection, { id: reminders.id });
  assert.equal(calls.run, true);
});

test('does not claim or send when another invocation already claimed the reminder', async () => {
  const { db } = createDb([]);

  const result = await claimPendingReminder(
    { db, reminders, ...operators },
    42
  );

  assert.equal(result, false);
});

test('rejects a returned row that does not match the requested reminder ID', async () => {
  const { db } = createDb([{ id: 99 }]);

  const result = await claimPendingReminder(
    { db, reminders, ...operators },
    42
  );

  assert.equal(result, false);
});

test('propagates database claim errors instead of attempting delivery', async () => {
  const db = {
    update() {
      return {
        set() { return this; },
        where() { return this; },
        returning() { return this; },
        async run() {
          throw new Error('database unavailable');
        }
      };
    }
  };

  await assert.rejects(
    claimPendingReminder({ db, reminders, ...operators }, 42),
    /database unavailable/
  );
});

import { dispatchDueReminders } from '../tgcloud/lib/reminder-dispatcher.js';

function createSharedReminderDb(initialRows, schema) {
  const rows = initialRows.map((row) => ({ ...row }));

  const db = {
    select() {
      return {
        from() { return this; },
        where() { return this; },
        limit() { return this; },
        async all() {
          return rows
            .filter((row) => row.status === 'pending' && row.dueAt <= 1000)
            .map((row) => ({ ...row }));
        }
      };
    },

    update() {
      let values;
      let condition;

      return {
        set(nextValues) {
          values = nextValues;
          return this;
        },
        where(nextCondition) {
          condition = nextCondition;
          return this;
        },
        returning() {
          return this;
        },
        async run() {
          const conditions = condition?.conditions || [condition];
          const idCondition = conditions.find((item) => item?.column === schema.id);
          const statusCondition = conditions.find((item) => item?.column === schema.status);

          const row = rows.find((item) =>
            item[schema.id] === idCondition?.value &&
            (!statusCondition || item[schema.status] === statusCondition.value)
          );

          if (!row) return [];

          Object.assign(row, values);
          return [{ id: row.id }];
        }
      };
    }
  };

  return { db, rows };
}

const integrationReminders = {
  id: 'id',
  status: 'status',
  dueAt: 'dueAt'
};

const integrationOperators = {
  eq: (column, value) => ({ column, value }),
  lte: (column, value) => ({ column, value }),
  and: (...conditions) => ({ conditions })
};

test('overlapping dispatchers send one Telegram message for the same reminder', async () => {
  const { db, rows } = createSharedReminderDb([{
    id: 42,
    tgId: 123,
    dueAt: 900,
    status: 'pending'
  }], integrationReminders);

  let sendCount = 0;

  const api = {
    async sendMessage() {
      sendCount += 1;
    }
  };

  const dependencies = {
    api,
    db,
    reminders: integrationReminders,
    ...integrationOperators,
    now: 1000
  };

  const results = await Promise.all([
    dispatchDueReminders(dependencies),
    dispatchDueReminders(dependencies)
  ]);

  assert.equal(sendCount, 1);
  assert.equal(rows[0].status, 'sent');
  assert.equal(results.reduce((sum, result) => sum + result.sent, 0), 1);
  assert.equal(results.reduce((sum, result) => sum + result.failed, 0), 0);
});
