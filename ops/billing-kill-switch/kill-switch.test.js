// @ts-check
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHandler, parseNotification, DISABLE_PERMISSION } = require('./kill-switch');

/** A Pub/Sub CloudEvent carrying `body` as the message, like Eventarc delivers it. */
const event = (/** @type {unknown} */ body) => ({
  data: { message: { data: Buffer.from(JSON.stringify(body)).toString('base64') } },
});

/** Fake clients that record what the handler asked Google to do. */
function setup({ dryRun = false, billingEnabled = true, granted = [DISABLE_PERMISSION] } = {}) {
  /** @type {unknown[]} */
  const updates = [];
  /** @type {{ severity: string, message: string }[]} */
  const logs = [];
  const handler = createHandler({
    billing: {
      getProjectBillingInfo: async () => [{ billingEnabled }],
      updateProjectBillingInfo: async (request) => {
        updates.push(request);
        return [{}];
      },
    },
    projects: { testIamPermissions: async () => [{ permissions: granted }] },
    projectId: 'flash-trainer-dev',
    dryRun,
    log: (entry) => void logs.push(entry),
  });
  return { handler, updates, logs };
}

test('reads cost and budget from the base64 Pub/Sub message', () => {
  assert.deepEqual(parseNotification(event({ costAmount: 0.4, budgetAmount: 1 })), {
    costAmount: 0.4,
    budgetAmount: 1,
    budgetDisplayName: undefined,
  });
});

test('ignores messages that are not budget notifications', async () => {
  const { handler, updates } = setup();
  assert.equal(parseNotification({}), null);
  assert.equal(parseNotification({ data: { message: { data: 'not base64 json' } } }), null);
  assert.equal(await handler(event({ costAmount: 'lots', budgetAmount: 1 })), 'ignored');
  assert.equal(updates.length, 0);
});

test('does nothing while the cost is at or under the budget', async () => {
  const { handler, updates } = setup();
  assert.equal(await handler(event({ costAmount: 0.99, budgetAmount: 1 })), 'under-budget');
  assert.equal(await handler(event({ costAmount: 1, budgetAmount: 1 })), 'under-budget');
  assert.equal(updates.length, 0);
});

test('over budget: unlinks the billing account with the correct request', async () => {
  const { handler, updates, logs } = setup();
  assert.equal(await handler(event({ costAmount: 1.2, budgetAmount: 1 })), 'disabled');
  assert.deepEqual(updates, [
    { name: 'projects/flash-trainer-dev', projectBillingInfo: { billingAccountName: '' } },
  ]);
  assert.equal(logs.at(-1)?.severity, 'CRITICAL');
});

test('over budget but billing already off: does not call Google again', async () => {
  const { handler, updates } = setup({ billingEnabled: false });
  assert.equal(await handler(event({ costAmount: 5, budgetAmount: 1 })), 'already-disabled');
  assert.equal(updates.length, 0);
});

test('dry run: never disables, but reports whether it could', async () => {
  const ready = setup({ dryRun: true });
  assert.equal(await ready.handler(event({ costAmount: 5, budgetAmount: 1 })), 'dry-run');
  assert.equal(ready.updates.length, 0);

  const missing = setup({ dryRun: true, granted: [] });
  assert.equal(
    await missing.handler(event({ costAmount: 5, budgetAmount: 1 })),
    'dry-run-missing-permission',
  );
  assert.equal(missing.logs.at(-1)?.severity, 'ERROR');
});
