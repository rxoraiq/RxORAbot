import test from 'node:test';
import assert from 'node:assert/strict';

import { claimPendingReminder } from '../tgcloud/lib/reminder-delivery.js';
import {
  dispatchDueReminders,
  recoverStaleSendingReminders
} from '../tgcloud/lib/reminder-dispatcher.js';

const schema = {
  id: 'id',
  status: 'status',
  dueAt: 'dueAt',
  sendingAt: 'sendingAt'
};

const operators = {
  eq: (column, value) => ({ op: 'eq', column, value }),
  lte: (column, value) => ({ op: 'lte', column, value }),
  and: (...conditions) => ({ op: 'and', conditions })
};

function matches(row, condition) {
  if (!condition) return true;

  if (condition.op === 'and') {
    return condition.conditions.every((item) => matches(row, item));
  }

  if (condition.op === 'eq') {
    return row[condition.column] === condition.value;
  }

  if (condition.op === 'lte') {
    return row[condition.column] <= condition.value;
  }

  throw new Error(`Unknown condition: ${condition.op}`);
}

function createDb(initialRows, options = {}) {
  const rows = initialRows.map((row) => ({
    sendingAt: 0,
    ...row
  }));

  const db = {
    select() {
      let condition;
      let limit = Infinity;

      return {
        from() { return this; },
        where(value) {
          condition = value;
          return this;
        },
        limit(value) {
          limit = value;
          return this;
        },
        async all() {
          return rows
            .filter((row) => matches(row, condition))
            .slice(0, limit)
            .map((row) => ({ ...row }));
        }
      };
    },

    update() {
      let values;
      let condition;

      return {
        set(next) {
          values = next;
          return this;
        },
        where(next) {
          condition = next;
          return this;
        },
        returning() {
          return this;
        },
        async run() {
          if (options.failUpdate?.(values, condition)) {
            throw new Error('simulated database failure');
          }

          const matched = rows.filter((row) =>
            matches(row, condition)
          );

          for (const row of matched) {
            Object.assign(row, values);
          }

          return matched.map((row) => ({ id: row.id }));
        }
      };
    }
  };

  return { db, rows };
}

function dependencies(db, extra = {}) {
  return {
    api: { async sendMessage() {} },
    db,
    reminders: schema,
    ...operators,
    hasGranted: async () => true,
    now: 5000,
    ...extra
  };
}

test('claim writes sending status and its lease timestamp atomically', async () => {
  const { db, rows } = createDb([{
    id: 1,
    status: 'pending'
  }]);

  const claimed = await claimPendingReminder(
    { db, reminders: schema, ...operators },
    1,
    4000
  );

  assert.equal(claimed, true);
  assert.equal(rows[0].status, 'sending');
  assert.equal(rows[0].sendingAt, 4000);
});

test('expired sending attempts become delivery_unknown, never pending', async () => {
  const { db, rows } = createDb([{
    id: 1,
    status: 'sending',
    sendingAt: 1000,
    dueAt: 900,
    tgId: 123
  }]);

  let sends = 0;
  const result = await dispatchDueReminders(
    dependencies(db, {
      api: { async sendMessage() { sends += 1; } },
      now: 5000,
      leaseSeconds: 900
    })
  );

  assert.equal(result.recovered, 1);
  assert.equal(result.sent, 0);
  assert.equal(sends, 0);
  assert.equal(rows[0].status, 'delivery_unknown');
  assert.equal(rows[0].sendingAt, 0);
});

test('active sending attempts are not recovered before lease expiry', async () => {
  const { db, rows } = createDb([{
    id: 2,
    status: 'sending',
    sendingAt: 4500
  }]);

  const recovered = await recoverStaleSendingReminders({
    db,
    reminders: schema,
    ...operators,
    now: 5000,
    leaseSeconds: 900
  });

  assert.equal(recovered, 0);
  assert.equal(rows[0].status, 'sending');
});

test('legacy sending rows with the default zero lease are recovered', async () => {
  const { db, rows } = createDb([{
    id: 3,
    status: 'sending'
  }]);

  const recovered = await recoverStaleSendingReminders({
    db,
    reminders: schema,
    ...operators,
    now: 5000,
    leaseSeconds: 900
  });

  assert.equal(recovered, 1);
  assert.equal(rows[0].status, 'delivery_unknown');
});

test('ambiguous Telegram send errors are never automatically retried', async () => {
  const { db, rows } = createDb([{
    id: 4,
    status: 'pending',
    dueAt: 4000,
    tgId: 123
  }]);

  let sends = 0;
  const api = {
    async sendMessage() {
      sends += 1;
      throw new Error('network connection lost');
    }
  };

  const result = await dispatchDueReminders(
    dependencies(db, { api })
  );

  assert.equal(result.uncertain, 1);
  assert.equal(rows[0].status, 'delivery_unknown');

  const next = await dispatchDueReminders(
    dependencies(db, { api, now: 6000 })
  );

  assert.equal(next.sent, 0);
  assert.equal(sends, 1);
});

test('DB finalization failure after Telegram success is recovered as uncertain', async () => {
  let failSentUpdate = true;

  const { db, rows } = createDb([{
    id: 5,
    status: 'pending',
    dueAt: 4000,
    tgId: 123
  }], {
    failUpdate(values) {
      if (values.status === 'sent' && failSentUpdate) {
        failSentUpdate = false;
        return true;
      }
      return false;
    }
  });

  let sends = 0;
  const api = {
    async sendMessage() {
      sends += 1;
    }
  };

  await assert.rejects(
    dispatchDueReminders(
      dependencies(db, { api, now: 5000 })
    ),
    /simulated database failure/
  );

  assert.equal(rows[0].status, 'sending');
  assert.equal(sends, 1);

  const recovery = await dispatchDueReminders(
    dependencies(db, {
      api,
      now: 7000,
      leaseSeconds: 900
    })
  );

  assert.equal(recovery.recovered, 1);
  assert.equal(rows[0].status, 'delivery_unknown');
  assert.equal(sends, 1);
});

test('overlapping dispatchers send one message for the same pending reminder', async () => {
  const { db, rows } = createDb([{
    id: 6,
    status: 'pending',
    dueAt: 4000,
    tgId: 123
  }]);

  let sends = 0;
  const api = {
    async sendMessage() {
      sends += 1;
    }
  };

  const deps = dependencies(db, { api });

  const results = await Promise.all([
    dispatchDueReminders(deps),
    dispatchDueReminders(deps)
  ]);

  assert.equal(sends, 1);
  assert.equal(rows[0].status, 'sent');
  assert.equal(results.reduce((sum, item) => sum + item.sent, 0), 1);
});

test('invalid lease configuration is rejected', async () => {
  const { db } = createDb([]);

  await assert.rejects(
    recoverStaleSendingReminders({
      db,
      reminders: schema,
      ...operators,
      now: 5000,
      leaseSeconds: 10
    }),
    /at least 60 seconds/
  );
});


test('a reminder claimed after consent withdrawal is cancelled without Telegram delivery', async () => {
  const { db, rows } = createDb([{ id: 7, status: 'pending', dueAt: 4000, tgId: 123 }]);
  let sends = 0;
  const result = await dispatchDueReminders(dependencies(db, {
    api: { async sendMessage() { sends += 1; } },
    now: 5000,
    hasGranted: async () => false
  }));
  assert.equal(sends, 0);
  assert.equal(rows[0].status, 'cancelled');
  assert.equal(result.sent, 0);
});

test('dispatcher refuses to run without a consent verifier', async () => {
  const { db, rows } = createDb([{
    id: 8,
    status: 'pending',
    dueAt: 4000,
    tgId: 123
  }]);

  let sends = 0;
  const deps = dependencies(db, {
    api: { async sendMessage() { sends += 1; } }
  });
  delete deps.hasGranted;

  await assert.rejects(
    dispatchDueReminders(deps),
    /consent verifier is required/i
  );

  assert.equal(rows[0].status, 'pending');
  assert.equal(sends, 0);
});

test('consent lookup failure prevents Telegram delivery and stale claim is quarantined', async () => {
  const { db, rows } = createDb([{
    id: 9,
    status: 'pending',
    dueAt: 4000,
    tgId: 123
  }]);

  let sends = 0;
  const api = {
    async sendMessage() { sends += 1; }
  };

  await assert.rejects(
    dispatchDueReminders(dependencies(db, {
      api,
      now: 5000,
      hasGranted: async () => {
        throw new Error('consent store unavailable');
      }
    })),
    /consent store unavailable/
  );

  assert.equal(sends, 0);
  assert.equal(rows[0].status, 'sending');

  const recovery = await dispatchDueReminders(dependencies(db, {
    api,
    now: 6000,
    leaseSeconds: 900
  }));

  assert.equal(recovery.recovered, 1);
  assert.equal(rows[0].status, 'delivery_unknown');
  assert.equal(sends, 0);
});
