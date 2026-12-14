import { faker as globalFaker } from '@faker-js/faker';
import { SEED_REFERENCE_DATE } from '../seed.constants';
import { fakeTokenHash, resetFaker, seedFaker } from './faker';

/** A sample of values of each kind the factories draw: text, numbers, ids and dates. */
const draw = () => ({
  name: seedFaker.person.fullName(),
  number: seedFaker.number.int({ min: 0, max: 1_000_000 }),
  id: seedFaker.string.uuid(),
  birthdate: seedFaker.date.birthdate({ mode: 'age', min: 16, max: 80 }).toISOString(),
  recent: seedFaker.date.recent().toISOString(),
});

describe('seedFaker', () => {
  it('should repeat the same sequence after every reset', () => {
    resetFaker();
    const first = [draw(), draw()];

    resetFaker();

    expect([draw(), draw()]).toEqual(first);
  });

  it('should continue the sequence when not reset', () => {
    resetFaker();
    const first = draw();

    expect(draw()).not.toEqual(first);
  });

  it('should count dates from the reference date, not from the real clock', () => {
    resetFaker();
    const recent = new Date(draw().recent);

    expect(recent.getTime()).toBeLessThanOrEqual(SEED_REFERENCE_DATE.getTime());
    expect(SEED_REFERENCE_DATE.getTime() - recent.getTime()).toBeLessThan(2 * 24 * 60 * 60_000);
  });

  it('should not be shifted by the global faker being seeded or used', () => {
    resetFaker();
    const expected = draw();

    resetFaker();
    globalFaker.seed(1);
    globalFaker.person.fullName();

    expect(draw()).toEqual(expected);
  });

  describe('fakeTokenHash', () => {
    it('should look like a SHA-256 hex digest and differ every call', () => {
      resetFaker();
      const hashes = Array.from({ length: 100 }, fakeTokenHash);

      for (const hash of hashes) {
        expect(hash).toMatch(/^[0-9a-f]{64}$/);
      }
      expect(new Set(hashes).size).toBe(hashes.length);
    });
  });
});
