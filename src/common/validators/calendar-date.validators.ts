import { registerDecorator, type ValidationOptions } from 'class-validator';
import { parseCalendarDate } from '../utils/calendar-date.util';

/**
 * Today's calendar day in UTC, as a `Date` at 00:00 UTC. Read from `new Date()` on every call,
 * so Jest fake timers can freeze it in tests (research P7).
 *
 * @param yearsBack - Move this many years back, keeping the month and day.
 */
function utcToday(yearsBack = 0): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear() - yearsBack, now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Parses the value as a calendar date, or `undefined` if it isn't one. The range rules use it
 * to pass input that `@IsCalendarDate` already rejects, so a malformed date reports only
 * `FIELD_INVALID_FORMAT` (research P7).
 */
function asCalendarDate(value: unknown): Date | undefined {
  return typeof value === 'string' ? (parseCalendarDate(value) ?? undefined) : undefined;
}

/**
 * Requires a string in strict `YYYY-MM-DD` form that is a real day (`2001-02-30` fails, and so
 * does a timestamp). The constraint is named `isCalendarDate`. The validation exception factory
 * deliberately leaves it unmapped, so it reports the existing `FIELD_INVALID_FORMAT`.
 */
export function IsCalendarDate(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName: String(propertyName),
      options: {
        message: `${String(propertyName)} must be a real date in YYYY-MM-DD format`,
        ...options,
      },
      validator: {
        validate: (value: unknown): boolean => asCalendarDate(value) !== undefined,
      },
    });
  };
}

/**
 * Requires a calendar date that is not after today in UTC. Today itself passes. Input that
 * isn't a calendar date passes, because `@IsCalendarDate` reports it. The constraint is named
 * `dateNotInFuture`, which maps to `FIELD_DATE_IN_FUTURE`.
 */
export function IsNotFutureDate(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'dateNotInFuture',
      target: target.constructor,
      propertyName: String(propertyName),
      options: { message: `${String(propertyName)} cannot be in the future`, ...options },
      validator: {
        validate(value: unknown): boolean {
          const date = asCalendarDate(value);
          return date === undefined || date.getTime() <= utcToday().getTime();
        },
      },
    });
  };
}

/**
 * Requires a calendar date no more than `years` years before today in UTC. Exactly `years`
 * years ago passes, one day earlier fails. Input that isn't a calendar date passes, because
 * `@IsCalendarDate` reports it. The constraint is named `dateNotTooOld`, which maps to
 * `FIELD_DATE_TOO_OLD`.
 *
 * On 29 February, if the year `years` back has no 29 February, the limit rolls to 1 March of
 * that year (how `Date.UTC` handles the overflow), so the limit is one day stricter that day.
 *
 * @param years - How many years back the oldest allowed date is (`PROFILE_LIMITS`, T012).
 */
export function IsNotOlderThanYears(years: number, options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'dateNotTooOld',
      target: target.constructor,
      propertyName: String(propertyName),
      constraints: [years],
      options: {
        message: `${String(propertyName)} cannot be more than ${String(years)} years ago`,
        ...options,
      },
      validator: {
        validate(value: unknown): boolean {
          const date = asCalendarDate(value);
          return date === undefined || date.getTime() >= utcToday(years).getTime();
        },
      },
    });
  };
}
