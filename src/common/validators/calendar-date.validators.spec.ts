import { validate } from 'class-validator';
import { IsCalendarDate, IsNotFutureDate, IsNotOlderThanYears } from './calendar-date.validators';

const MAX_AGE_YEARS = 120;

class Sample {
  @IsCalendarDate()
  @IsNotFutureDate()
  @IsNotOlderThanYears(MAX_AGE_YEARS)
  dateOfBirth: unknown;
}

/** The names of the rules that failed, e.g. `['dateNotInFuture']`. */
const failedRules = async (dateOfBirth: unknown): Promise<string[]> => {
  const errors = await validate(Object.assign(new Sample(), { dateOfBirth }));
  return Object.keys(errors[0]?.constraints ?? {}).sort();
};

describe('calendar date validators', () => {
  afterEach(() => jest.useRealTimers());

  describe('on 2026-12-08 at 12:00 UTC', () => {
    beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-08T12:00:00.000Z') }));

    it('should accept an ordinary date of birth', async () => {
      expect(await failedRules('2001-05-14')).toEqual([]);
    });

    it('should accept today', async () => {
      expect(await failedRules('2026-12-08')).toEqual([]);
    });

    it('should reject tomorrow with dateNotInFuture only', async () => {
      expect(await failedRules('2026-12-09')).toEqual(['dateNotInFuture']);
    });

    it('should accept exactly 120 years ago', async () => {
      expect(await failedRules('1906-12-08')).toEqual([]);
    });

    it('should reject one day more than 120 years ago with dateNotTooOld only', async () => {
      expect(await failedRules('1906-12-07')).toEqual(['dateNotTooOld']);
    });

    it.each([
      ['a day that does not exist', '2001-02-30'],
      ['a non-padded date', '2001-5-14'],
      ['a timestamp', '2001-05-14T00:00:00.000Z'],
      ['DD-MM-YYYY', '14-05-2001'],
    ])('should reject %s with isCalendarDate only', async (_case, value) => {
      expect(await failedRules(value)).toEqual(['isCalendarDate']);
    });

    it.each([
      ['a number', 20010514],
      ['null', null],
      ['a Date object', new Date('2001-05-14T00:00:00.000Z')],
    ])('should reject %s with isCalendarDate only', async (_case, value) => {
      expect(await failedRules(value)).toEqual(['isCalendarDate']);
    });

    it('should use the default messages', async () => {
      const [error] = await validate(Object.assign(new Sample(), { dateOfBirth: '2030-01-01' }));

      expect(error?.constraints).toEqual({
        dateNotInFuture: 'dateOfBirth cannot be in the future',
      });
    });
  });

  describe('around midnight UTC', () => {
    it('should still treat 2026-12-09 as the future at 23:59:59 UTC on the 8th', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-08T23:59:59.999Z') });

      expect(await failedRules('2026-12-09')).toEqual(['dateNotInFuture']);
    });

    it('should accept 2026-12-09 from 00:00 UTC on the 9th', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-09T00:00:00.000Z') });

      expect(await failedRules('2026-12-09')).toEqual([]);
    });

    it('should move the 120-year limit forward at the same moment', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-09T00:00:00.000Z') });

      expect(await failedRules('1906-12-08')).toEqual(['dateNotTooOld']);
    });
  });

  describe('on 29 February', () => {
    it('should roll the limit to 1 March when the year 120 years back has no 29 February', async () => {
      // 120 years before 2020-02-29 is 1900, which is not a leap year (divisible by 100 but
      // not by 400), so the limit becomes 1900-03-01.
      jest.useFakeTimers({ now: new Date('2020-02-29T12:00:00.000Z') });

      expect(await failedRules('1900-03-01')).toEqual([]);
      expect(await failedRules('1900-02-28')).toEqual(['dateNotTooOld']);
    });
  });
});
