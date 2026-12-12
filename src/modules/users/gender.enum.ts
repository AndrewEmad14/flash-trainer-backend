import type { Gender as PrismaGender } from '../../generated/prisma/client';

/**
 * A member's gender as the API accepts and returns it (data-model.md: Gender). `null` (not
 * this enum) means "not answered"; `PREFER_NOT_TO_SAY` is an answer.
 *
 * Declared here rather than reusing Prisma's enum, so DTOs and Swagger don't depend on
 * database types (constitution §VIII, research P5). {@link GenderMatchesPrisma} keeps the two
 * identical.
 */
export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY',
}

/** `true` only when `A` and `B` are the same set of values, checked in both directions. */
type Equals<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** Accepts only `true`, so passing `false` is a compile error. */
type AssertTrue<T extends true> = T;

/**
 * Compile-time guard: `pnpm typecheck` fails if a value is added to, removed from or renamed in
 * either enum without the other. `${Gender}` turns the enum into the union of its string
 * values, which is the shape of Prisma's enum type. Exported only so it isn't flagged as unused.
 */
export type GenderMatchesPrisma = AssertTrue<Equals<`${Gender}`, PrismaGender>>;

/**
 * Description of the shared `Gender` schema in OpenAPI. Pass it as `enumSchema` on every
 * property that uses the enum: otherwise Swagger copies the first property's description
 * (e.g. "…or null…") onto the enum itself, which can never be null.
 */
export const GENDER_ENUM_SCHEMA = {
  description: "A member's gender. PREFER_NOT_TO_SAY is an answer, unlike a missing value.",
} as const;
