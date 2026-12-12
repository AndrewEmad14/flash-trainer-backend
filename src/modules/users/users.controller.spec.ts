import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { UsersController } from './users.controller';
import type { UsersService } from './users.service';

describe('UsersController', () => {
  const users = { getMe: jest.fn(), completeOnboarding: jest.fn(), updateProfile: jest.fn() };
  const controller = new UsersController(users as unknown as UsersService);

  describe('getMe', () => {
    it("should return the signed-in user's account", async () => {
      const account = { id: 'u1' };
      users.getMe.mockResolvedValue(account);

      await expect(controller.getMe({ userId: 'u1', sessionId: 's1' })).resolves.toBe(account);
      expect(users.getMe).toHaveBeenCalledWith('u1');
    });

    it('should be protected (not marked public)', () => {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, UsersController.prototype.getMe)).toBeUndefined();
    });
  });

  describe('completeOnboarding (002 US2)', () => {
    it("should delegate to the service with the caller's own id and the body", async () => {
      const account = { id: 'u1', isOnboarded: true };
      const dto = { gender: null, heightCm: 178.5 };
      users.completeOnboarding.mockResolvedValue(account);

      await expect(
        controller.completeOnboarding({ userId: 'u1', sessionId: 's1' }, dto),
      ).resolves.toBe(account);
      expect(users.completeOnboarding).toHaveBeenCalledWith('u1', dto);
    });

    it('should answer 200, not the POST default 201', () => {
      expect(
        Reflect.getMetadata(HTTP_CODE_METADATA, UsersController.prototype.completeOnboarding),
      ).toBe(200);
    });

    it('should be protected (not marked public)', () => {
      expect(
        Reflect.getMetadata(IS_PUBLIC_KEY, UsersController.prototype.completeOnboarding),
      ).toBeUndefined();
    });
  });

  describe('updateProfile (002 US3)', () => {
    it("should delegate to the service with the caller's own id and the body", async () => {
      const account = { id: 'u1', fullName: 'Ahmed A. Ali' };
      const dto = { fullName: 'Ahmed A. Ali', heightCm: null };
      users.updateProfile.mockResolvedValue(account);

      await expect(controller.updateProfile({ userId: 'u1', sessionId: 's1' }, dto)).resolves.toBe(
        account,
      );
      expect(users.updateProfile).toHaveBeenCalledWith('u1', dto);
    });

    it('should answer the PATCH default, 200', () => {
      expect(
        Reflect.getMetadata(HTTP_CODE_METADATA, UsersController.prototype.updateProfile),
      ).toBeUndefined();
    });

    it('should be protected (not marked public)', () => {
      expect(
        Reflect.getMetadata(IS_PUBLIC_KEY, UsersController.prototype.updateProfile),
      ).toBeUndefined();
    });
  });
});
