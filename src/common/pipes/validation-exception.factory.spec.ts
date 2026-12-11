import { ValidationError } from 'class-validator';
import { DetailCode, ErrorCode } from '../errors/error-codes';
import { validationExceptionFactory } from './validation-exception.factory';

const error = (
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError => Object.assign(new ValidationError(), { property, constraints, children });

describe('validationExceptionFactory', () => {
  it('should report every invalid field with its detail code', () => {
    const exception = validationExceptionFactory([
      error('email', { isEmail: 'email must be an email' }),
      error('username', { minLength: 'username is too short' }),
      error('fullName', { maxLength: 'fullName is too long' }),
      error('extra', { whitelistValidation: 'property extra should not exist' }),
      error('password', { isStrongPassword: 'password is too weak' }),
    ]);

    expect(exception.code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(exception.details).toEqual([
      { field: 'email', code: DetailCode.FIELD_INVALID_FORMAT, message: 'email must be an email' },
      { field: 'username', code: DetailCode.FIELD_TOO_SHORT, message: 'username is too short' },
      { field: 'fullName', code: DetailCode.FIELD_TOO_LONG, message: 'fullName is too long' },
      {
        field: 'extra',
        code: DetailCode.FIELD_NOT_ALLOWED,
        message: 'property extra should not exist',
      },
      {
        field: 'password',
        code: DetailCode.AUTH_PASSWORD_TOO_WEAK,
        message: 'password is too weak',
      },
    ]);
  });

  it('should map a mismatched confirmation to FIELD_CONFIRMATION_MISMATCH', () => {
    const exception = validationExceptionFactory([
      error('passwordConfirmation', { matchesField: 'must match password' }),
    ]);

    expect(exception.details).toEqual([
      {
        field: 'passwordConfirmation',
        code: DetailCode.FIELD_CONFIRMATION_MISMATCH,
        message: 'must match password',
      },
    ]);
  });

  it('should prefer FIELD_REQUIRED when a field breaks several rules', () => {
    const exception = validationExceptionFactory([
      error('email', { isEmail: 'bad format', isNotEmpty: 'email should not be empty' }),
    ]);

    expect(exception.details).toEqual([
      { field: 'email', code: DetailCode.FIELD_REQUIRED, message: 'email should not be empty' },
    ]);
  });

  describe('002 profile rules (research P8)', () => {
    it.each([
      ['isNotNull', DetailCode.FIELD_NOT_CLEARABLE],
      ['isNumber', DetailCode.FIELD_NOT_A_NUMBER],
      ['min', DetailCode.FIELD_OUT_OF_RANGE],
      ['max', DetailCode.FIELD_OUT_OF_RANGE],
      ['maxDecimalPlaces', DetailCode.FIELD_TOO_MANY_DECIMALS],
      ['isEnum', DetailCode.FIELD_INVALID_OPTION],
      ['dateNotInFuture', DetailCode.FIELD_DATE_IN_FUTURE],
      ['dateNotTooOld', DetailCode.FIELD_DATE_TOO_OLD],
    ])('should map the %s rule to %s', (rule, code) => {
      const exception = validationExceptionFactory([error('field', { [rule]: 'msg' })]);

      expect(exception.details).toEqual([{ field: 'field', code, message: 'msg' }]);
    });

    it('should map isCalendarDate to FIELD_INVALID_FORMAT (contract reuses the existing code)', () => {
      const exception = validationExceptionFactory([
        error('dateOfBirth', { isCalendarDate: 'not a real date' }),
      ]);

      expect(exception.details?.[0]?.code).toBe(DetailCode.FIELD_INVALID_FORMAT);
    });

    it('should prefer FIELD_NOT_A_NUMBER over FIELD_OUT_OF_RANGE for text in a number field', () => {
      const exception = validationExceptionFactory([
        error('heightCm', { isNumber: 'not a number', min: 'too small', max: 'too big' }),
      ]);

      expect(exception.details).toEqual([
        { field: 'heightCm', code: DetailCode.FIELD_NOT_A_NUMBER, message: 'not a number' },
      ]);
    });

    it('should prefer FIELD_OUT_OF_RANGE over FIELD_TOO_MANY_DECIMALS', () => {
      const exception = validationExceptionFactory([
        error('weightKg', { maxDecimalPlaces: 'too precise', max: 'too big' }),
      ]);

      expect(exception.details?.[0]?.code).toBe(DetailCode.FIELD_OUT_OF_RANGE);
    });

    it('should report FIELD_NOT_CLEARABLE alone when a required field is sent as null', () => {
      const exception = validationExceptionFactory([
        error('fullName', {
          isNotNull: 'fullName cannot be cleared',
          isString: 'not a string',
          isNotEmpty: 'empty',
          maxLength: 'too long',
        }),
      ]);

      expect(exception.details).toEqual([
        {
          field: 'fullName',
          code: DetailCode.FIELD_NOT_CLEARABLE,
          message: 'fullName cannot be cleared',
        },
      ]);
    });

    // Guards the PRIORITY list: a code missing from it would get index -1 and beat everything.
    it.each(['isNumber', 'min', 'maxDecimalPlaces', 'isEnum', 'dateNotInFuture', 'dateNotTooOld'])(
      'should still let FIELD_REQUIRED win over the %s rule',
      (rule) => {
        const exception = validationExceptionFactory([
          error('field', { [rule]: 'other', isNotEmpty: 'required' }),
        ]);

        expect(exception.details?.[0]?.code).toBe(DetailCode.FIELD_REQUIRED);
      },
    );
  });

  it('should build bracketed paths for nested and array fields', () => {
    const exception = validationExceptionFactory([
      error('cards', undefined, [
        error('0', undefined, [error('front', { maxLength: 'front is too long' })]),
      ]),
    ]);

    expect(exception.details).toEqual([
      { field: 'cards[0].front', code: DetailCode.FIELD_TOO_LONG, message: 'front is too long' },
    ]);
  });

  it('should skip errors that carry no constraints', () => {
    expect(validationExceptionFactory([error('x', {})]).details).toEqual([]);
  });
});
