import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { ApiError } from '../../http/errors.js';
import { generateOpaqueToken, hashToken } from './auth.crypto.js';
import type { AuthMailer } from './auth.mailer.js';
import type { AccountRecord, AuthRepository, ProfileRecord } from './auth.repository.js';
import type { UpdateProfileBody } from './auth.schemas.js';
import type { AuthUser } from './auth.types.js';
import type { TokenService } from './token.service.js';

export const EMAIL_VERIFICATION_TTL_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export type AuthServiceDeps = {
  repo: AuthRepository;
  tokens: TokenService;
  mailer?: AuthMailer;
  queueEmails?: boolean;
  /** SPA origin used to build email links, e.g. http://localhost:5173. */
  appBaseUrl: string;
  refreshTtlSeconds: number;
  bcryptRounds?: number;
  /** Receives mail delivery failures. Never passed tokens or addresses. */
  onMailError?: (err: unknown, kind: 'email_verification' | 'password_reset') => void;
};

export type Session = {
  accessToken: string;
  sessionId: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
};

export type RegisteredUser = {
  id: string;
  email: string;
  emailVerified: false;
  createdAt: string;
};

function invalidCredentials(): ApiError {
  return new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
}

export function createAuthService(deps: AuthServiceDeps) {
  const rounds = deps.bcryptRounds ?? 12;
  // Compared against when the email is unknown so response time does not reveal
  // whether an account exists.
  const dummyHash = bcrypt.hashSync(generateOpaqueToken(), rounds);

  function emailLink(path: string, token: string): string {
    const url = new URL(path, deps.appBaseUrl);
    url.searchParams.set('token', token);
    return url.toString();
  }

  function sendInBackground(
    kind: 'email_verification' | 'password_reset',
    send: () => Promise<void>,
  ): void {
    // Not awaited: delivery time must not reveal whether an account exists.
    send().catch((err: unknown) => deps.onMailError?.(err, kind));
  }

  async function issueEmailVerification(userId: string, email: string): Promise<void> {
    const token = generateOpaqueToken();
    const stored = await deps.repo.replaceOneTimeToken({
      userId,
      purpose: 'email_verification',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      ...(deps.queueEmails
        ? { notification: { to: email, link: emailLink('/verify-email', token) } }
        : {}),
    });
    if (!stored) return;
    if (!deps.queueEmails)
      sendInBackground('email_verification', () =>
        deps.mailer!.sendEmailVerification(email, emailLink('/verify-email', token)),
      );
  }

  async function createSession(
    account: Pick<AccountRecord, 'userId' | 'role' | 'cinemaId'>,
    refreshToken: string,
    refreshExpiresAt: Date,
    sessionId: string,
  ): Promise<Session> {
    const user: AuthUser = {
      id: account.userId,
      role: account.role,
      cinemaId: account.cinemaId,
      sessionId,
    };
    return {
      accessToken: await deps.tokens.signAccessToken(user),
      sessionId,
      tokenType: 'Bearer',
      expiresIn: deps.tokens.accessTtlSeconds,
      refreshToken,
      refreshExpiresAt,
    };
  }

  function newRefreshExpiry(): Date {
    return new Date(Date.now() + deps.refreshTtlSeconds * 1000);
  }

  return {
    async register(input: {
      email: string;
      password: string;
      fullName?: string | null;
      phoneNumber?: string | null;
    }): Promise<RegisteredUser> {
      const passwordHash = await bcrypt.hash(input.password, rounds);
      const verificationToken = generateOpaqueToken();
      let created: { id: string; createdAt: string };
      try {
        created = await deps.repo.createCustomer({
          email: input.email,
          passwordHash,
          fullName: input.fullName ?? null,
          phoneNumber: input.phoneNumber ?? null,
          verificationTokenHash: hashToken(verificationToken),
          ...(deps.queueEmails
            ? { verificationLink: emailLink('/verify-email', verificationToken) }
            : {}),
        });
      } catch (err) {
        if ((err as { code?: string }).code === '23505') {
          throw new ApiError(
            409,
            'DUPLICATE_RESOURCE',
            'An account with this email already exists.',
            [{ field: 'email', message: 'Email is already registered.' }],
          );
        }
        throw err;
      }
      if (!deps.queueEmails)
        sendInBackground('email_verification', () =>
          deps.mailer!.sendEmailVerification(
            input.email,
            emailLink('/verify-email', verificationToken),
          ),
        );
      return {
        id: created.id,
        email: input.email,
        emailVerified: false,
        createdAt: created.createdAt,
      };
    },

    async login(email: string, password: string): Promise<Session> {
      const account = await deps.repo.findAccountByEmail(email);
      const passwordOk = await bcrypt.compare(password, account?.passwordHash ?? dummyHash);
      if (!account || !passwordOk) throw invalidCredentials();
      if (account.locked) {
        throw new ApiError(403, 'ACCOUNT_LOCKED', 'This account has been locked.');
      }
      if (!account.emailVerified) {
        throw new ApiError(
          403,
          'EMAIL_NOT_VERIFIED',
          'Verify your email address before logging in.',
        );
      }

      const refreshToken = generateOpaqueToken();
      const refreshExpiresAt = newRefreshExpiry();
      const familyId = randomUUID();
      await deps.repo.insertRefreshToken({
        userId: account.userId,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt: refreshExpiresAt,
      });
      return createSession(account, refreshToken, refreshExpiresAt, familyId);
    },

    async refresh(presented: string | undefined): Promise<Session> {
      if (!presented) {
        throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is missing or invalid.');
      }
      const refreshToken = generateOpaqueToken();
      const refreshExpiresAt = newRefreshExpiry();
      const result = await deps.repo.rotateRefreshToken(hashToken(presented), {
        tokenHash: hashToken(refreshToken),
        expiresAt: refreshExpiresAt,
      });

      switch (result.status) {
        case 'rotated':
          // Role and cinema scope are re-read on every refresh.
          return createSession(result.account, refreshToken, refreshExpiresAt, result.familyId);
        case 'reused':
          throw new ApiError(
            401,
            'TOKEN_REVOKED',
            'Refresh token has been revoked. All sessions of this login were signed out.',
          );
        case 'locked':
          throw new ApiError(401, 'TOKEN_REVOKED', 'Refresh token has been revoked.');
        default:
          throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is missing or invalid.');
      }
    },

    async logout(presented: string | undefined): Promise<void> {
      if (presented) await deps.repo.revokeFamilyByTokenHash(hashToken(presented));
    },

    async verifyEmail(token: string): Promise<void> {
      const ok = await deps.repo.verifyEmail(hashToken(token));
      if (!ok) {
        throw new ApiError(
          422,
          'INVALID_TOKEN',
          'The verification link is invalid or has expired.',
        );
      }
    },

    /** Always succeeds so the response does not reveal whether the email exists. */
    async resendVerification(email: string): Promise<void> {
      const account = await deps.repo.findAccountByEmail(email);
      if (!account || account.emailVerified || account.locked) return;
      await issueEmailVerification(account.userId, account.email);
    },

    /** Always succeeds so the response does not reveal whether the email exists. */
    async forgotPassword(email: string): Promise<void> {
      const account = await deps.repo.findAccountByEmail(email);
      if (!account || account.locked || !account.emailVerified) return;
      const token = generateOpaqueToken();
      const stored = await deps.repo.replaceOneTimeToken({
        userId: account.userId,
        purpose: 'password_reset',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
        ...(deps.queueEmails
          ? { notification: { to: account.email, link: emailLink('/reset-password', token) } }
          : {}),
      });
      if (!stored) return;
      if (!deps.queueEmails)
        sendInBackground('password_reset', () =>
          deps.mailer!.sendPasswordReset(account.email, emailLink('/reset-password', token)),
        );
    },

    async resetPassword(token: string, newPassword: string): Promise<void> {
      const passwordHash = await bcrypt.hash(newPassword, rounds);
      const ok = await deps.repo.resetPassword(hashToken(token), passwordHash);
      if (!ok) {
        throw new ApiError(422, 'INVALID_TOKEN', 'The reset link is invalid or has expired.');
      }
    },

    async changePassword(
      userId: string,
      currentPassword: string,
      newPassword: string,
    ): Promise<void> {
      const account = await deps.repo.findAccountById(userId);
      if (!account) throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required.');
      if (!(await bcrypt.compare(currentPassword, account.passwordHash))) {
        throw new ApiError(422, 'INVALID_CREDENTIALS', 'Current password is incorrect.', [
          { field: 'currentPassword', message: 'Current password is incorrect.' },
        ]);
      }
      await deps.repo.changePassword(userId, await bcrypt.hash(newPassword, rounds));
    },

    async me(userId: string): Promise<ProfileRecord> {
      const profile = await deps.repo.getProfile(userId);
      if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required.');
      return profile;
    },

    async updateProfile(userId: string, changes: UpdateProfileBody): Promise<void> {
      const account = await deps.repo.findAccountById(userId);
      if (!account || account.locked || !account.emailVerified) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Account is unavailable.');
      }
      await deps.repo.updateProfile(userId, changes);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
