import { NodeEnv } from '../../config/env.validation';
import { levelWithSeverity, usePrettyLogs } from './log-format';

describe('usePrettyLogs', () => {
  it('should pretty-print only in development, on a terminal, to stdout', () => {
    expect(usePrettyLogs(NodeEnv.Development, true, false)).toBe(true);
  });

  it.each([
    ['not a terminal (container, CI, piped)', NodeEnv.Development, undefined, false],
    ['isTTY is false', NodeEnv.Development, false, false],
    ['a custom destination (e2e capture)', NodeEnv.Development, true, true],
    ['test', NodeEnv.Test, true, false],
    ['production', NodeEnv.Production, true, false],
  ])('should write JSON when %s', (_case, nodeEnv, isTty, hasDestination) => {
    expect(usePrettyLogs(nodeEnv, isTty, hasDestination)).toBe(false);
  });
});

describe('levelWithSeverity', () => {
  it.each([
    ['trace', 10, 'DEBUG'],
    ['debug', 20, 'DEBUG'],
    ['info', 30, 'INFO'],
    ['warn', 40, 'WARNING'],
    ['error', 50, 'ERROR'],
    ['fatal', 60, 'CRITICAL'],
  ])('should map %s to %s and keep the level number', (label, level, severity) => {
    expect(levelWithSeverity(label, level)).toEqual({ level, severity });
  });

  it('should fall back to DEFAULT for an unknown level', () => {
    expect(levelWithSeverity('custom', 35)).toEqual({ level: 35, severity: 'DEFAULT' });
  });
});
