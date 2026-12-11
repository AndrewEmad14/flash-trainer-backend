import { Gender as PrismaGender } from '../../generated/prisma/client';
import { Gender } from './gender.enum';

describe('Gender', () => {
  it('should offer exactly the three values from data-model.md', () => {
    expect(Object.values(Gender)).toEqual(['MALE', 'FEMALE', 'PREFER_NOT_TO_SAY']);
  });

  it('should hold the same values as the Prisma enum at runtime', () => {
    expect([...Object.values(Gender)].sort()).toEqual([...Object.values(PrismaGender)].sort());
  });

  it('should use each name as its own value, so the wire value is readable', () => {
    for (const [name, value] of Object.entries(Gender)) {
      expect(value).toBe(name);
    }
  });
});
