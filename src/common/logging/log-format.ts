import { NodeEnv } from '../../config/env.validation';

/**
 * Whether logs are pretty-printed (`pino-pretty`) instead of written as JSON.
 *
 * Only for a developer watching a terminal: in development, writing to a TTY, with the default
 * destination. Anywhere else (a container, CI, a log file, the e2e capture stream) the output is
 * JSON, which log collectors such as Google Cloud Logging parse into fields. This also means a
 * production-only image, which has no `pino-pretty`, can run with `NODE_ENV=development`.
 *
 * @param nodeEnv - The app's `NODE_ENV`.
 * @param stdoutIsTty - `process.stdout.isTTY`: `true` on a terminal, `undefined` (not `false`)
 *   when piped or in a container, whatever Node's types say.
 * @param hasCustomDestination - Whether logs go to an injected stream instead of stdout.
 */
export function usePrettyLogs(
  nodeEnv: NodeEnv,
  stdoutIsTty: boolean | undefined,
  hasCustomDestination: boolean,
): boolean {
  return nodeEnv === NodeEnv.Development && stdoutIsTty === true && !hasCustomDestination;
}

/**
 * Google Cloud Logging's severity for each pino level. Cloud Logging reads a `severity` field
 * from JSON log lines; without it every line shows as "Default".
 * https://cloud.google.com/logging/docs/structured-logging
 */
const CLOUD_SEVERITY: Record<string, string> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

/**
 * pino `formatters.level` for JSON output: keeps the numeric `level` pino always writes and adds
 * Cloud Logging's `severity`.
 *
 * @param label - pino's level name, e.g. `warn`.
 * @param level - pino's level number, e.g. `40`.
 */
export function levelWithSeverity(
  label: string,
  level: number,
): { level: number; severity: string } {
  return { level, severity: CLOUD_SEVERITY[label] ?? 'DEFAULT' };
}

/**
 * pino `messageKey` for JSON output. pino writes a line's text under `msg` by default, but Cloud
 * Logging takes a JSON line's text from `message`: with `msg`, the Logs Explorer summary is empty
 * and `gcloud run services logs read` prints no text (found in 003 T038).
 * https://cloud.google.com/logging/docs/structured-logging
 */
export const CLOUD_MESSAGE_KEY = 'message';
