/**
 * How long the health check waits for the database ping, in milliseconds. Terminus' default is
 * 1000, too short for the dev server's first request after a long idle: the Neon database is
 * also asleep and has to wake before it answers, and that once returned a 503 (003 T038). Five
 * seconds covers the wake while still failing fast when the database is really down.
 */
export const HEALTH_DB_PING_TIMEOUT_MS = 5000;
