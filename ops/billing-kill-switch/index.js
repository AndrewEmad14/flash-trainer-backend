// @ts-check
'use strict';

// Entry point deployed to Cloud Run functions (entry point `stopBilling`). See kill-switch.js.
const functions = require('@google-cloud/functions-framework');
const { CloudBillingClient } = require('@google-cloud/billing');
const { ProjectsClient } = require('@google-cloud/resource-manager');
const { createHandler } = require('./kill-switch');

functions.cloudEvent(
  'stopBilling',
  createHandler({
    billing: new CloudBillingClient(),
    projects: new ProjectsClient(),
    projectId: process.env.TARGET_PROJECT,
    // Anything but the exact string "false" keeps it in dry-run: a typo can't arm it by accident.
    dryRun: process.env.DRY_RUN !== 'false',
    // Cloud Logging reads JSON lines on stdout; `severity` sets the log level.
    log: (entry) => console.log(JSON.stringify(entry)),
  }),
);
