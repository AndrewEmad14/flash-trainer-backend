// @ts-check
'use strict';

/**
 * Billing kill switch for the dev server (003 T037). Google's budget sends a Pub/Sub message
 * several times a day with the month's cost so far; when the cost passes the budget, this turns
 * billing OFF for the project, which stops every paid resource in it (Cloud Run, storage...).
 * https://cloud.google.com/billing/docs/how-to/disable-billing-with-notifications
 *
 * Pure logic with injected clients, so it is unit-tested without Google (kill-switch.test.js).
 * index.js wires in the real clients.
 */

/** The permission needed to unlink a project from its billing account (Project Billing Manager). */
const DISABLE_PERMISSION = 'resourcemanager.projects.deleteBillingAssignment';

/**
 * @typedef {{ costAmount: number, budgetAmount: number, budgetDisplayName?: string }} Notification
 * @typedef {{ severity: string, message: string, [key: string]: unknown }} LogEntry
 * @typedef {{
 *   getProjectBillingInfo(request: { name: string }): Promise<[{ billingEnabled?: boolean | null }]>,
 *   updateProjectBillingInfo(request: {
 *     name: string,
 *     projectBillingInfo: { billingAccountName: string },
 *   }): Promise<unknown>,
 * }} BillingClient
 * @typedef {{
 *   testIamPermissions(request: { resource: string, permissions: string[] }):
 *     Promise<[{ permissions?: string[] | null }]>,
 * }} ProjectsClient
 */

/**
 * Reads the budget notification out of a Pub/Sub CloudEvent.
 *
 * @param {{ data?: { message?: { data?: string } } }} cloudEvent
 * @returns {Notification | null} `null` when the message isn't a usable budget notification.
 */
function parseNotification(cloudEvent) {
  const encoded = cloudEvent.data?.message?.data;
  if (!encoded) return null;
  try {
    const body = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
    const costAmount = Number(body.costAmount);
    const budgetAmount = Number(body.budgetAmount);
    if (!Number.isFinite(costAmount) || !Number.isFinite(budgetAmount)) return null;
    return { costAmount, budgetAmount, budgetDisplayName: body.budgetDisplayName };
  } catch {
    return null;
  }
}

/**
 * Builds the CloudEvent handler.
 *
 * @param {{
 *   billing: BillingClient,
 *   projects: ProjectsClient,
 *   projectId: string | undefined,
 *   dryRun: boolean,
 *   log: (entry: LogEntry) => void,
 * }} deps
 */
function createHandler({ billing, projects, projectId, dryRun, log }) {
  return async function stopBilling(/** @type {any} */ cloudEvent) {
    const notification = parseNotification(cloudEvent);
    if (!notification) {
      log({ severity: 'ERROR', message: 'Ignored: not a budget notification' });
      return 'ignored';
    }
    const { costAmount, budgetAmount } = notification;
    if (costAmount <= budgetAmount) {
      log({ severity: 'INFO', message: 'Under budget, nothing to do', costAmount, budgetAmount });
      return 'under-budget';
    }
    if (!projectId) {
      log({ severity: 'ERROR', message: 'Over budget but TARGET_PROJECT is not set' });
      return 'no-project';
    }
    const name = `projects/${projectId}`;

    if (dryRun) {
      // Prove the switch would work, without pulling it: can this identity unlink billing?
      const [granted] = await projects.testIamPermissions({
        resource: name,
        permissions: [DISABLE_PERMISSION],
      });
      const allowed = (granted.permissions ?? []).includes(DISABLE_PERMISSION);
      log({
        severity: allowed ? 'WARNING' : 'ERROR',
        message: allowed
          ? 'DRY RUN: over budget, WOULD disable billing (permission present)'
          : `DRY RUN: over budget, but ${DISABLE_PERMISSION} is MISSING`,
        project: projectId,
        costAmount,
        budgetAmount,
      });
      return allowed ? 'dry-run' : 'dry-run-missing-permission';
    }

    const [info] = await billing.getProjectBillingInfo({ name });
    if (info.billingEnabled === false) {
      log({
        severity: 'INFO',
        message: 'Over budget, billing already disabled',
        project: projectId,
      });
      return 'already-disabled';
    }
    // An empty billing account name unlinks the project: billing is disabled.
    await billing.updateProjectBillingInfo({
      name,
      projectBillingInfo: { billingAccountName: '' },
    });
    log({
      severity: 'CRITICAL',
      message: 'Over budget: billing DISABLED for the project',
      project: projectId,
      costAmount,
      budgetAmount,
    });
    return 'disabled';
  };
}

module.exports = { createHandler, parseNotification, DISABLE_PERMISSION };
