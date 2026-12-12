-- CreateEnum
CREATE TYPE "gender" AS ENUM ('MALE', 'FEMALE', 'PREFER_NOT_TO_SAY');



ALTER TABLE "users"
-- Limits must match PROFILE_LIMITS in src/modules/users/profile.constants.ts
-- (data-model.md User.heightCm, User.weightKg). To change one: update the constant
-- AND add a new migration. Never edit this file once applied.
-- AlterTable
ADD COLUMN     "date_of_birth" DATE,
ADD COLUMN     "gender" "gender",
ADD COLUMN     "height_cm" DECIMAL(4,1),
ADD COLUMN     "weight_kg" DECIMAL(4,1),
ADD COLUMN     "onboarding_completed_at" TIMESTAMPTZ(3),
ADD CONSTRAINT "users_height_cm_range" CHECK (height_cm BETWEEN 50 AND 272),
ADD CONSTRAINT "users_weight_kg_range" CHECK (weight_kg BETWEEN 20 AND 500);
