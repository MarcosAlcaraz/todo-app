import cookie from '@fastify/cookie';
import type {
  FastifyPluginCallback,
  FastifyReply,
  FastifyRequest,
  preHandlerAsyncHookHandler,
} from 'fastify';
import type { AppConfig } from '../../config.js';
import type { Database } from '../../db/client.js';
import type { SessionDto } from '@todo/shared';
import { deviceOf } from '../../lib/device.js';
import { isUuid } from '../../lib/http.js';
import * as repo from './repository.js';
import { createAuthService, type AuthFailure, type PublicUser } from './service.js';
import type { TurnstileVerifier } from './turnstile.js';

export const SESSION_COOKIE = 'todo_session';
export const ADMIN_SESSION_COOKIE = 'todo_admin_session';
const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `authenticate` once the request carries a valid session or access token. */
    user?: PublicUser;
    /** Id of the session that authenticated the request. */
    sessionId?: string;
  }
  interface FastifyInstance {
    authenticate: preHandlerAsyncHookHandler;
    /** `adminCookie` also accepts the admin panel cookie (used by `/admin/*`). */
    requireRole: (
      role: PublicUser['role'],
      options?: { adminCookie?: boolean },
    ) => preHandlerAsyncHookHandler;
  }
  interface FastifyContextConfig {
    /** Route stays usable while the account must change its password (A-017). */
    allowMustChangePassword?: boolean;
  }
}

export interface AuthPluginOptions {
  db: Database;
  config: AppConfig;
  verifyTurnstile: TurnstileVerifier;
}

function fail(reply: FastifyReply, status: number, error: string, message: string) {
  return reply.code(status).send({ error, message });
}

/** Maps a service failure to its HTTP answer. 401 is deliberately generic. */
function sendFailure(reply: FastifyReply, failure: AuthFailure) {
  switch (failure.code) {
    case 'invalid_input':
      return fail(reply, 422, 'invalid_input', failure.detail);
    case 'username_taken':
      return fail(reply, 409, 'username_taken', 'That username is already taken');
    case 'email_taken':
      return fail(reply, 409, 'email_taken', 'Another account uses that email');
    case 'invalid_credentials':
      return fail(reply, 401, 'invalid_credentials', 'Invalid username or password');
    case 'account_disabled':
      return fail(reply, 403, 'account_disabled', 'This account is disabled');
    case 'forbidden':
      return fail(reply, 403, 'forbidden', 'Insufficient role');
    case 'password_change_required':
      return fail(reply, 403, 'password_change_required', 'The password must be changed first');
    case 'too_many_attempts':
      reply.header('Retry-After', String(failure.retryAfterSeconds));
      return fail(reply, 429, 'too_many_attempts', 'Too many failed attempts, try again later');
  }
}

const bodyOf = (request: FastifyRequest): Record<string, unknown> =>
  request.body && typeof request.body === 'object' ? (request.body as Record<string, unknown>) : {};

/**
 * Auth routes (`/auth/*`, `/me`) plus the `authenticate` / `requireRole` guards other modules use.
 * Skips Fastify's encapsulation (what fastify-plugin does) so the guards decorate the `/api/v1` scope.
 */
export const authPlugin: FastifyPluginCallback<AuthPluginOptions> = (api, options, done) => {
  const { db, config, verifyTurnstile } = options;
  const service = createAuthService({ db, config });
  const allowedOrigins = new Set(config.publicOrigins);

  api.register(cookie, { secret: config.sessionSecret });
  api.decorateRequest('user', undefined);

  const setSessionCookie = (reply: FastifyReply, token: string, expires: Date) =>
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      path: '/',
      signed: true,
      expires,
    });

  const setAdminCookie = (reply: FastifyReply, token: string, expires: Date) =>
    reply.setCookie(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      path: '/',
      signed: true,
      expires,
    });

  // A-016: browsers attach the cookie on cross-site form posts too; require a known Origin.
  api.addHook('onRequest', async (request, reply) => {
    const hasCookie = request.cookies?.[SESSION_COOKIE] || request.cookies?.[ADMIN_SESSION_COOKIE];
    if (!STATE_CHANGING.has(request.method) || !hasCookie) return;
    const origin = request.headers.origin;
    if (!origin || !allowedOrigins.has(origin)) {
      return fail(reply, 403, 'forbidden_origin', 'Origin not allowed');
    }
  });

  const bearerOf = (request: FastifyRequest) =>
    /^Bearer\s+(\S+)$/i.exec(request.headers.authorization ?? '')?.[1];

  const cookieTokenOf = (request: FastifyRequest, name = SESSION_COOKIE) => {
    const raw = request.cookies?.[name];
    const unsigned = raw ? request.unsignCookie(raw) : undefined;
    return unsigned?.valid ? (unsigned.value ?? undefined) : undefined;
  };

  /**
   * Resolves the caller's session or access token (renewing the web cookie); `null` if none.
   * With `adminCookie`, the admin panel cookie is tried first (fixed 8 h, never renewed).
   */
  const currentCaller = async (
    request: FastifyRequest,
    reply: FastifyReply,
    adminCookie = false,
  ) => {
    const bearer = bearerOf(request);
    if (!bearer && adminCookie) {
      const adminToken = cookieTokenOf(request, ADMIN_SESSION_COOKIE);
      const found = adminToken ? await service.resolveSession(adminToken, 'admin') : null;
      if (found) return found;
    }
    const cookieToken = bearer ? undefined : cookieTokenOf(request);
    const token = bearer ?? cookieToken;
    const found = token ? await service.resolveSession(token, bearer ? 'mobile' : 'web') : null;
    if (!found) return null;
    if (cookieToken) {
      const renewed = await service.renewWebSession(found.session);
      if (renewed) setSessionCookie(reply, cookieToken, renewed);
    }
    return found;
  };

  const currentUser = async (request: FastifyRequest, reply: FastifyReply) => {
    const found = await currentCaller(request, reply);
    return found ? service.toPublicUser(found.user) : null;
  };

  const buildAuthenticate =
    (adminCookie: boolean): preHandlerAsyncHookHandler =>
    async (request, reply) => {
      const found = await currentCaller(request, reply, adminCookie);
      if (!found) return fail(reply, 401, 'unauthorized', 'Authentication required');
      const user = service.toPublicUser(found.user);
      if (user.mustChangePassword && !request.routeOptions.config.allowMustChangePassword) {
        return fail(reply, 403, 'password_change_required', 'The password must be changed first');
      }
      request.user = user;
      request.sessionId = found.session.id;
    };

  const authenticate = buildAuthenticate(false);

  const requireRole = (
    role: PublicUser['role'],
    options: { adminCookie?: boolean } = {},
  ): preHandlerAsyncHookHandler => {
    const authn = buildAuthenticate(options.adminCookie ?? false);
    return async function (this: unknown, request, reply) {
      await authn.call(this as never, request, reply);
      if (reply.sent) return reply;
      if (request.user?.role !== role) return fail(reply, 403, 'forbidden', 'Insufficient role');
    };
  };

  api.decorate('authenticate', authenticate);
  api.decorate('requireRole', requireRole);

  api.post('/auth/register', async (request, reply) => {
    const body = bodyOf(request);
    const token = typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined;
    if (!(await verifyTurnstile(token, request.ip))) {
      return fail(reply, 400, 'turnstile_failed', 'Turnstile verification failed');
    }
    const result = await service.register(
      body.username,
      body.password,
      deviceOf(request),
      body.email,
    );
    if (!result.ok) return sendFailure(reply, result);
    setSessionCookie(reply, result.session.token, result.session.expiresAt);
    return reply.code(201).send({ user: result.user });
  });

  api.post('/auth/login', async (request, reply) => {
    const { username, password } = bodyOf(request);
    const result = await service.login(username, password, deviceOf(request));
    if (!result.ok) return sendFailure(reply, result);
    setSessionCookie(reply, result.session.token, result.session.expiresAt);
    return { user: result.user };
  });

  api.post('/auth/logout', async (request, reply) => {
    const token = bearerOf(request) ?? cookieTokenOf(request);
    if (token) await service.logout(token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.code(204).send();
  });

  api.post('/auth/token', async (request, reply) => {
    const { username, password } = bodyOf(request);
    const result = await service.issueTokens(username, password, deviceOf(request));
    if (!result.ok) return sendFailure(reply, result);
    return result.tokens;
  });

  api.post('/auth/refresh', async (request, reply) => {
    const result = await service.refresh(bodyOf(request).refreshToken);
    if (!result.ok) return fail(reply, 401, 'invalid_refresh_token', 'Invalid refresh token');
    return result.tokens;
  });

  api.get(
    '/me',
    { preHandler: authenticate, config: { allowMustChangePassword: true } },
    async (request) => ({ user: request.user }),
  );

  api.post(
    '/auth/change-password',
    { preHandler: authenticate, config: { allowMustChangePassword: true } },
    async (request, reply) => {
      const { currentPassword, newPassword } = bodyOf(request);
      const result = await service.changePassword(
        request.user!,
        request.sessionId,
        currentPassword,
        newPassword,
      );
      if (!result.ok) return sendFailure(reply, result);
      return reply.code(204).send();
    },
  );

  api.post('/auth/change-username', { preHandler: authenticate }, async (request, reply) => {
    const { username, currentPassword } = bodyOf(request);
    const result = await service.changeUsername(request.user!, username, currentPassword);
    if (!result.ok) return sendFailure(reply, result);
    return { user: result.user };
  });

  api.post('/auth/admin/login', async (request, reply) => {
    const { username, password } = bodyOf(request);
    const result = await service.adminLogin(username, password);
    if (!result.ok) return sendFailure(reply, result);
    setAdminCookie(reply, result.session.token, result.session.expiresAt);
    return { user: result.user };
  });

  api.post('/auth/admin/logout', async (request, reply) => {
    const token = cookieTokenOf(request, ADMIN_SESSION_COOKIE);
    if (token) await service.logout(token);
    reply.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    return reply.code(204).send();
  });

  // Like /auth/session: 200 with `user: null` when signed out, so the panel logs no 401.
  api.get('/auth/admin/session', async (request) => {
    const token = cookieTokenOf(request, ADMIN_SESSION_COOKIE);
    const found = token ? await service.resolveSession(token, 'admin') : null;
    return { user: found?.user.role === 'admin' ? service.toPublicUser(found.user) : null };
  });

  api.post('/me/welcome/dismiss', { preHandler: authenticate }, async (request, reply) => {
    const user = await service.dismissWelcome(request.user!.id);
    if (!user) return fail(reply, 401, 'unauthorized', 'Authentication required');
    return { user };
  });

  // account-sessions: the devices signed in to the account.
  api.get('/me/sessions', { preHandler: authenticate }, async (request) => {
    const rows = await repo.listUserSessions(db, request.user!.id);
    const list: SessionDto[] = rows.map((row) => ({
      id: row.id,
      kind: row.kind as SessionDto['kind'],
      device: row.device,
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt.toISOString(),
      current: row.id === request.sessionId,
    }));
    return { sessions: list };
  });

  api.delete<{ Params: { id: string } }>(
    '/me/sessions/:id',
    { preHandler: authenticate },
    async (request, reply) => {
      const { id } = request.params;
      // This device signs out with /auth/logout, which also clears its cookie.
      if (id === request.sessionId) {
        return fail(reply, 422, 'current_session', 'Use logout to end the current session');
      }
      if (!isUuid(id) || !(await repo.deleteUserSession(db, request.user!.id, id))) {
        return fail(reply, 404, 'not_found', 'Not found');
      }
      return reply.code(204).send();
    },
  );

  api.post('/me/sessions/revoke-others', { preHandler: authenticate }, async (request) => ({
    revoked: await repo.deleteOtherUserSessions(db, request.user!.id, request.sessionId!),
  }));

  // Anonymous-friendly session probe for the web bootstrap: 200 with `user: null` when signed out,
  // so a logged-out page load does not log a 401 in the browser console (AC-10.1.3).
  api.get('/auth/session', async (request, reply) => ({
    user: await currentUser(request, reply),
  }));

  done();
};
(authPlugin as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;
