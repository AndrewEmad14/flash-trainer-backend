import { IsString, ValidateIf, validate } from 'class-validator';
import { IsNotNull } from './is-not-null.validator';

class Sample {
  @IsNotNull()
  name: unknown;
}

/** The PATCH pattern from research P3: may be left out, may not be cleared. */
class PatchSample {
  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsNotNull()
  @IsString()
  name?: unknown;
}

const failures = async (target: Sample | PatchSample) => {
  const errors = await validate(target);
  return errors.map((e) => ({ property: e.property, constraints: e.constraints }));
};

const sample = (name: unknown): Sample => Object.assign(new Sample(), { name });

describe('@IsNotNull', () => {
  it('should fail on null with the isNotNull constraint', async () => {
    expect(await failures(sample(null))).toEqual([
      { property: 'name', constraints: { isNotNull: 'name cannot be cleared' } },
    ]);
  });

  it.each([
    ['undefined', undefined],
    ['an empty string', ''],
    ['zero', 0],
    ['false', false],
    ['a string', 'Ahmed'],
  ])('should pass on %s, leaving other checks to other rules', async (_case, value) => {
    expect(await failures(sample(value))).toEqual([]);
  });

  it('should let a caller override the message', async () => {
    class Custom {
      @IsNotNull({ message: 'custom' })
      name: unknown = null;
    }

    expect(await failures(new Custom())).toEqual([
      { property: 'name', constraints: { isNotNull: 'custom' } },
    ]);
  });

  describe('with @ValidateIf(value !== undefined), the PATCH pattern', () => {
    it('should skip every rule when the field is absent', async () => {
      expect(await failures(new PatchSample())).toEqual([]);
    });

    it('should report isNotNull when the field is sent as null', async () => {
      const errors = await failures(Object.assign(new PatchSample(), { name: null }));

      expect(errors[0]?.constraints).toHaveProperty('isNotNull', 'name cannot be cleared');
    });

    it('should pass a valid value', async () => {
      expect(await failures(Object.assign(new PatchSample(), { name: 'Ahmed' }))).toEqual([]);
    });
  });
});
