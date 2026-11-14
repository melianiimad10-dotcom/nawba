import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  changePasswordSchema,
  confirmPasswordResetSchema,
  loginSchema,
  type ChangePasswordInput,
  type ConfirmPasswordResetInput,
  type LoginInput,
} from '@workforce/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';
import { LoginRateLimitGuard } from './login-rate-limit.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(LoginRateLimitGuard)
  login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
  ) {
    return this.authService.login(input);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() user: AuthUser) {
    return this.authService.logout(user);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  changePassword(
    @Body(new ZodValidationPipe(changePasswordSchema))
    input: ChangePasswordInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.authService.changePassword(user, input);
  }

  @Post('password-reset/confirm')
  confirmPasswordReset(
    @Body(new ZodValidationPipe(confirmPasswordResetSchema))
    input: ConfirmPasswordResetInput,
  ) {
    return this.authService.confirmPasswordReset(input);
  }
}
