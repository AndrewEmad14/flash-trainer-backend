import { validate } from 'class-validator';
import { countDecimalPlaces, MaxDecimalPlaces } from './max-decimal-places.validator';

class Sample {
  @MaxDecimalPlaces(1)
  weightKg: unknown;
}

const failures = async (weightKg: unknown) => {
  const errors = await validate(Object.assign(new Sample(), { weightKg }));
  return errors.map((e) => ({ property: e.property, constraints: e.constraints }));
};

describe('countDecimalPlaces', () => {
  it.each([
    [72, 0],
    [72.3, 1],
    [72.25, 2],
    [-0.5, 1],
    [0.1 + 0.2, 17],
    [1e-7, 7],
    [1.5e-7, 8],
    [1e21, 0],
  ])('should count %p as %p decimal places', (value, expected) => {
    expect(countDecimalPlaces(value)).toBe(expected);
  });
});

describe('@MaxDecimalPlaces(1)', () => {
  it.each([72, 72.3, 272, 20.0])('should pass %p', async (value) => {
    expect(await failures(value)).toEqual([]);
  });

  it('should fail 72.25 with the maxDecimalPlaces constraint', async () => {
    expect(await failures(72.25)).toEqual([
      {
        property: 'weightKg',
        constraints: { maxDecimalPlaces: 'weightKg must have at most 1 decimal place' },
      },
    ]);
  });

  it('should fail a float-error result such as 0.1 + 0.2, which really has 17 decimals', async () => {
    expect(await failures(0.1 + 0.2)).toHaveLength(1);
  });

  it.each([
    ['a numeric string', '72.25'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['null', null],
    ['undefined', undefined],
    ['a boolean', true],
  ])('should pass %s and leave it to @IsNumber', async (_case, value) => {
    expect(await failures(value)).toEqual([]);
  });

  it('should pluralise the message when more than one decimal is allowed', async () => {
    class Two {
      @MaxDecimalPlaces(2)
      price: unknown = 1.234;
    }

    const errors = await validate(new Two());

    expect(errors[0]?.constraints).toEqual({
      maxDecimalPlaces: 'price must have at most 2 decimal places',
    });
  });
});
