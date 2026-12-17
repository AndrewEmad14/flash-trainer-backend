import { SEED_IN_PRODUCTION_MESSAGE, SEED_NOT_ALLOWED_MESSAGE, seedRefusal } from './seed-guard';

describe('seedRefusal', () => {
  it.each([
    ['ALLOW_DEV_SEED missing', {}],
    ['ALLOW_DEV_SEED empty', { ALLOW_DEV_SEED: '' }],
    ['ALLOW_DEV_SEED false', { ALLOW_DEV_SEED: 'false' }],
    ['ALLOW_DEV_SEED in capitals', { ALLOW_DEV_SEED: 'TRUE' }],
    ['ALLOW_DEV_SEED with spaces', { ALLOW_DEV_SEED: ' true ' }],
    ['ALLOW_DEV_SEED 1', { ALLOW_DEV_SEED: '1' }],
  ])('should refuse when %s', (_case, env) => {
    expect(seedRefusal({ NODE_ENV: 'development', ...env })).toBe(SEED_NOT_ALLOWED_MESSAGE);
  });

  it.each([
    ['opted in', { ALLOW_DEV_SEED: 'true' }],
    ['not opted in', {}],
  ])('should refuse production when %s', (_case, env) => {
    expect(seedRefusal({ NODE_ENV: 'production', ...env })).toBe(SEED_IN_PRODUCTION_MESSAGE);
  });

  it.each(['development', 'test', undefined])(
    'should allow NODE_ENV=%s when opted in',
    (nodeEnv) => {
      expect(seedRefusal({ NODE_ENV: nodeEnv, ALLOW_DEV_SEED: 'true' })).toBeNull();
    },
  );
});
