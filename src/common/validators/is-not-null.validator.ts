import { registerDecorator, type ValidationOptions } from 'class-validator';

/**
 * Fails only when the value is `null`. Every other value passes, including `undefined`, so it
 * can sit next to the field's real rules without duplicating them.
 *
 * Used on PATCH fields that may be left out but never cleared, e.g. `fullName` in
 * `UpdateProfileDto` (research P3). Pair it with `@ValidateIf((_, v) => v !== undefined)`, since
 * `@IsOptional()` would skip `null` too. The constraint is named `isNotNull`, which the
 * validation exception factory maps to `FIELD_NOT_CLEARABLE`.
 */
export function IsNotNull(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isNotNull',
      target: target.constructor,
      propertyName: String(propertyName),
      options: { message: `${String(propertyName)} cannot be cleared`, ...options },
      validator: {
        validate(value: unknown): boolean {
          return value !== null;
        },
      },
    });
  };
}
