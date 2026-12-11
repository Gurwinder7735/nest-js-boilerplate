import { Injectable } from '@nestjs/common';
import { Prisma, type AuthActionTokenType } from '@prisma/client';
import { DatabaseService } from '@/database/database.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly db: DatabaseService) {}

  createRefreshToken(data: {
    userId: string;
    tokenHash: string;
    familyId: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return this.db.refreshToken.create({ data });
  }

  findRefreshTokenByHash(tokenHash: string) {
    return this.db.refreshToken.findUnique({ where: { tokenHash } });
  }

  async rotateRefreshToken(params: {
    currentTokenId: string;
    newTokenHash: string;
    userId: string;
    familyId: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const createNewToken = () => ({
      userId: params.userId,
      tokenHash: params.newTokenHash,
      familyId: params.familyId,
      expiresAt: params.expiresAt,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    const useTransaction = (process.env.DATABASE_URL ?? '').includes('replicaSet=');
    if (!useTransaction) {
      await this.db.refreshToken.update({
        where: { id: params.currentTokenId },
        data: {
          revokedAt: new Date(),
          replacedByTokenHash: params.newTokenHash,
        },
      });
      return this.db.refreshToken.create({
        data: createNewToken(),
      });
    }

    try {
      return await this.db.$transaction(async (tx) => {
        await tx.refreshToken.update({
          where: { id: params.currentTokenId },
          data: {
            revokedAt: new Date(),
            replacedByTokenHash: params.newTokenHash,
          },
        });
        return tx.refreshToken.create({
          data: createNewToken(),
        });
      });
    } catch (error) {
      if (
        process.env.NODE_ENV !== 'production' &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2031'
      ) {
        await this.db.refreshToken.update({
          where: { id: params.currentTokenId },
          data: {
            revokedAt: new Date(),
            replacedByTokenHash: params.newTokenHash,
          },
        });
        return this.db.refreshToken.create({
          data: createNewToken(),
        });
      }
      throw error;
    }
  }

  revokeRefreshTokenByHash(tokenHash: string) {
    return this.db.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  revokeTokenFamily(familyId: string) {
    return this.db.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  revokeAllUserRefreshTokens(userId: string) {
    return this.db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  listActiveSessions(userId: string) {
    return this.db.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  revokeSessionById(userId: string, sessionId: string) {
    return this.db.refreshToken.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  createActionToken(data: {
    userId: string;
    tokenHash: string;
    type: AuthActionTokenType;
    expiresAt: Date;
  }) {
    return this.db.authActionToken.create({ data });
  }

  findValidActionToken(tokenHash: string, type: AuthActionTokenType) {
    return this.db.authActionToken.findFirst({
      where: {
        tokenHash,
        type,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
  }

  markActionTokenUsed(id: string) {
    return this.db.authActionToken.update({
      where: { id },
      data: { usedAt: new Date() },
    });
  }
}
