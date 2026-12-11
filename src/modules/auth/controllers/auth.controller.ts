import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AUTH_COOKIE_NAMES } from '@/common/constants/app.constants';
import { CurrentUser, Public } from '@/common/decorators/auth.decorators';
import type { AuthenticatedUser } from '@/common/interfaces/authenticated-user.interface';
import { ParseObjectIdPipe } from '@/common/pipes/validation.pipe';
import { successResponse } from '@/common/utils/response.util';
import { authConfig } from '@/config/auth.config';
import {
  ForgotPasswordDto,
  LoginDto,
  LogoutDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '../dto/auth.dto';
import { AuthService, type AuthTokenPair } from '../services/auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(authConfig.KEY)
    private readonly authCfg: ConfigType<typeof authConfig>,
  ) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new user account' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, result.tokens);
    return successResponse(
      {
        user: result.user,
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
      },
      'Registration successful',
    );
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, result.tokens);
    return successResponse(
      {
        user: result.user,
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
      },
      'Login successful',
    );
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue fresh token pair' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string> | undefined;
    const token = dto.refreshToken ?? cookies?.[AUTH_COOKIE_NAMES.REFRESH_TOKEN] ?? '';
    const tokens = await this.authService.refreshTokens(token, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setAuthCookies(res, tokens);
    return successResponse(
      {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
      'Tokens refreshed successfully',
    );
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token and clear auth cookies' })
  async logout(
    @Body() dto: LogoutDto,
    @Req() req: Request & { user?: AuthenticatedUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string> | undefined;
    const token = dto.refreshToken ?? cookies?.[AUTH_COOKIE_NAMES.REFRESH_TOKEN];
    await this.authService.logout(token, req.user?.id, Boolean(dto.allSessions));
    this.clearAuthCookies(res);
    return successResponse({ loggedOut: true }, 'Logged out successfully');
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user claims and permissions' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return successResponse(user, 'Current user retrieved successfully');
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active refresh sessions for current user' })
  async sessions(@CurrentUser('id') userId: string) {
    return successResponse(
      await this.authService.getActiveSessions(userId),
      'Active sessions retrieved successfully',
    );
  }

  @Delete('sessions/:sessionId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific refresh session' })
  async revokeSession(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseObjectIdPipe) sessionId: string,
  ) {
    return successResponse(
      await this.authService.revokeSession(userId, sessionId),
      'Session revoked successfully',
    );
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Request password reset instructions' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.authService.forgotPassword(dto.email);
    return successResponse(
      { requested: true },
      'If an account matches that email, password reset instructions have been sent.',
    );
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using a valid reset token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto);
    return successResponse({ reset: true }, 'Password reset successfully');
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify user email address with token' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    await this.authService.verifyEmail(dto.token);
    return successResponse({ verified: true }, 'Email verified successfully');
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resend email verification link for current user' })
  async resendVerification(@CurrentUser('id') userId: string) {
    await this.authService.resendVerification(userId);
    return successResponse({ sent: true }, 'Verification email sent');
  }

  private setAuthCookies(res: Response, tokens: AuthTokenPair): void {
    const baseOptions = {
      secure: this.authCfg.cookieSecure,
      sameSite: this.authCfg.cookieSameSite,
      path: '/',
    } as const;

    res.cookie(AUTH_COOKIE_NAMES.ACCESS_TOKEN, tokens.accessToken, {
      ...baseOptions,
      httpOnly: true,
      maxAge: 15 * 60 * 1000,
    });
    res.cookie(AUTH_COOKIE_NAMES.REFRESH_TOKEN, tokens.refreshToken, {
      ...baseOptions,
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.cookie(AUTH_COOKIE_NAMES.CSRF_TOKEN, tokens.csrfToken, {
      ...baseOptions,
      httpOnly: false,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private clearAuthCookies(res: Response): void {
    const baseOptions = {
      secure: this.authCfg.cookieSecure,
      sameSite: this.authCfg.cookieSameSite,
      path: '/',
    } as const;

    res.clearCookie(AUTH_COOKIE_NAMES.ACCESS_TOKEN, { ...baseOptions, httpOnly: true });
    res.clearCookie(AUTH_COOKIE_NAMES.REFRESH_TOKEN, { ...baseOptions, httpOnly: true });
    res.clearCookie(AUTH_COOKIE_NAMES.CSRF_TOKEN, { ...baseOptions, httpOnly: false });
  }
}
