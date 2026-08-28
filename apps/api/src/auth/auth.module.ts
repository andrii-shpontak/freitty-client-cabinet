import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, type JwtModuleOptions } from '@nestjs/jwt';
import type { Env } from '../config/env.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      // JWT_ACCESS_TTL is a validated env string (e.g. "15m") but @nestjs/jwt types
      // expiresIn against a literal-pattern StringValue; cast past that mismatch.
      useFactory: (configService: ConfigService<Env, true>): JwtModuleOptions => ({
        secret: configService.get('JWT_SECRET', { infer: true }),
        signOptions: {
          expiresIn: configService.get('JWT_ACCESS_TTL', { infer: true }) as NonNullable<
            JwtModuleOptions['signOptions']
          >['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  // Exporting JwtModule lets the global AuthGuard (declared as APP_GUARD in AppModule, which
  // imports AuthModule) inject the same JwtService without a second registration.
  exports: [JwtModule],
})
export class AuthModule {}
