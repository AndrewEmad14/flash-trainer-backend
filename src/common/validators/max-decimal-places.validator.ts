import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

/** Splits a number's shortest string form into its digits and an optional exponent. */
const NUMBER_TEXT_PATTERN = /^-?\d+(?:\.(\d+))?(?:e([+-]\d+))?$/;

/**
 * Counts the decimal places a finite number is written with, using its shortest string form
 * (`String(value)`), never `value * 10`, which suffers float error (research P6). Handles the
 * exponent form JavaScript uses for very small or very large numbers: `1.5e-7` has 8 decimals.
 *
 * @param value - A finite number.
 * @returns The number of digits after the decimal point.
 */
export function countDecimalPlaces(value: number): number {
  const match = NUMBER_TEXT_PATTERN.exec(String(value));
  if (!match) return 0;
  const fractionDigits = match[1]?.length ?? 0;
  const exponent = match[2] ? Number(match[2]) : 0;
  return Math.max(0, fractionDigits - exponent);
}

/**
 * Requires a number to have at most `max` decimal places, e.g. `72.3` passes and `72.25`
 * fails for `max = 1`. Non-numbers, `NaN` and infinities pass, because `@IsNumber` reports
 * those as `FIELD_NOT_A_NUMBER`. The constraint is named `maxDecimalPlaces`, which the
 * validation exception factory maps to `FIELD_TOO_MANY_DECIMALS`.
 *
 * It exists instead of `@IsNumber({ maxDecimalPlaces })`, which reports both problems under the
 * one name `isNumber`, so the app couldn't tell them apart (research P6).
 *
 * @param max - The most decimal places allowed.
 */
export function MaxDecimalPlaces(max: number, options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'maxDecimalPlaces',
      target: target.constructor,
      propertyName: String(propertyName),
      constraints: [max],
      options: {
        message: (args: ValidationArguments) =>
          `${args.property} must have at most ${String(max)} decimal place${max === 1 ? '' : 's'}`,
        ...options,
      },
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'number' || !Number.isFinite(value)) return true;
          return countDecimalPlaces(value) <= max;
        },
      },
    });
  };
}
