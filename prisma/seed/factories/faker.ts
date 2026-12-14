import { base, en, Faker } from '@faker-js/faker';
import { SEED_FAKER_SEED, SEED_REFERENCE_DATE } from '../seed.constants';

/**
 * The one faker every factory draws from (research D3). It's a separate instance, not
 * faker's global `faker`, so nothing else that seeds or draws from the global one can shift
 * this sequence.
 */
export const seedFaker = new Faker({ locale: [en, base] });

/**
 * Puts {@link seedFaker} back at the start of its fixed sequence. Call once at the start of
 * every seed run, before any factory.
 *
 * Both settings are needed:
 * - the seed fixes the random numbers, so names, ids and choices repeat;
 * - the reference date fixes faker's "today". Without it, date helpers such as
 *   `date.birthdate` count from the real current time, and the same seed would give different
 *   birth dates on different days.
 */
export function resetFaker(): void {
  seedFaker.seed(SEED_FAKER_SEED);
  seedFaker.setDefaultRefDate(SEED_REFERENCE_DATE);
}

/**
 * A made-up token hash: 64 lowercase hex characters, the shape of the SHA-256 hex digests the
 * API stores for refresh tokens and reset links. It is random, not the hash of a real token,
 * so no token exists that matches it: seeded sessions and reset links can't be used, only
 * seen (data-model.md "Other models").
 */
export function fakeTokenHash(): string {
  return seedFaker.string.hexadecimal({ length: 64, casing: 'lower', prefix: '' });
}
