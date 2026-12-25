import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginRateLimitGuard } from './login-rate-limit.guard';
import { LoginAttemptsService } from './login-attempts.service';
import { MfaService } from './mfa.service';
import { SecurityController } from './security.controller';
import { SessionsService } from './sessions.service';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_SECRET');

        if (
          secret.length < 32 ||
          /replace-with|development-secret|changeme/i.test(secret)
        ) {
          throw new Error(
            'JWT_SECRET must be a strong, non-placeholder value of at least 32 characters.',
          );
        }

        return {
          secret,
          signOptions: {
            expiresIn: Number(
              config.get<string>('JWT_EXPIRES_IN') ?? 3600,
            ),
          },
        };
      },
    }),
  ],
  controllers: [AuthController, SecurityController],
  providers: [
    AuthService,
    LoginRateLimitGuard,
    LoginAttemptsService,
    MfaService,
    SessionsService,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [JwtModule, JwtAuthGuard, RolesGuard, LoginAttemptsService],
})
export class AuthModule {}
