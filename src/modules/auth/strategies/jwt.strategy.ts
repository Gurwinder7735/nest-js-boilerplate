import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AUTH_COOKIE_NAMES } from '@/common/constants/app.constants';
import { ErrorCode } from '@/common/enums/error-code.enum';
import type {
  AuthenticatedUser,
  JwtAccessPayload,
} from '@/common/interfaces/authenticated-user.interface';
import { authConfig } from '@/config/auth.config';
import { setContextUserId } from '@/infrastructure/logger/request-context';
import { UsersService } from '@/modules/users/services/users.service';

function extractCookieToken(req: Request): string | null {
  const cookies = req.cookies as Record<string, string> | undefined;
  return cookies?.[AUTH_COOKIE_NAMES.ACCESS_TOKEN] ?? null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(authConfig.KEY)
    config: ConfigType<typeof authConfig>,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        extractCookieToken,
      ]),
      ignoreExpiration: false,
      secretOrKey: config.jwtAccessSecret,
    });
  }

  async validate(payload: JwtAccessPayload): Promise<AuthenticatedUser> {
    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid access token payload',
      });
    }

    const user = await this.usersService.findAuthenticatedById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'User account is inactive or no longer exists',
      });
    }

    setContextUserId(user.id);
    return user;
  }
}
