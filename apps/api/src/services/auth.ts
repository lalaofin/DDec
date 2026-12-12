import type { FastifyReply, FastifyRequest } from "fastify";
import { DAY, type Language, type PublicUser, type UserRole } from "@ddec/shared";
import type { Db } from "../db";
import { getDummyHash, hashPassword, hmac, randomToken, verifyPassword } from "../lib/crypto";
import { HttpError, unauthorized, forbidden } from "../lib/errors";
import { audit } from "../lib/audit";

export const SESSION_COOKIE = "ddec_session";
const SESSION_TTL_MS = 30 * DAY;
const RECOVERY_TTL_MS = 30 * 60_000;

/** Account-recovery mail transport. Implementations must not log the token or email. */
export interface Mailer {
  sendRecoveryEmail(to: string, token: string): Promise<void>;
}

/** Development mailer: sends nothing. Keeps the last message in memory for tests only. */
export class DevMailer implements Mailer {
  last: { to: string; token: string } | null = null;
  async sendRecoveryEmail(to: string, token: string) {
    this.last = { to, token };
  }
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  role: UserRole;
  region_id: string | null;
  language: Language;
  created_at: Date;
}

export function toPublicUser(r: UserRow): PublicUser {
  return {
    id: r.id,
    email: r.email,
    role: r.role,
    regionId: r.region_id,
    language: r.language,
    createdAt: r.created_at.toISOString(),
  };
}

export interface AuthContext {
  user: PublicUser;
  sessionId: string;
  via: "cookie" | "bearer";
}

declare module "fastify" {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

export class AuthService {
  constructor(
    private db: Db,
    private pepper: string,
    private mailer: Mailer,
  ) {}

  private hashToken(token: string) {
    return hmac(this.pepper, token);
  }

  async register(email: string, password: string): Promise<PublicUser> {
    const hash = await hashPassword(password);
    const res = await this.db.query<UserRow>(
      "INSERT INTO users (email, password_hash) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING RETURNING *",
      [email, hash],
    );
    const row = res.rows[0];
    if (!row) throw new HttpError(409, "account_unavailable", "An account cannot be created with these details.");
    await audit(this.db, row.id, "account.created", "user", row.id);
    return toPublicUser(row);
  }

  async login(email: string, password: string): Promise<PublicUser> {
    const res = await this.db.query<UserRow>("SELECT * FROM users WHERE email=$1", [email]);
    const row = res.rows[0];
    const ok = await verifyPassword(password, row?.password_hash ?? (await getDummyHash()));
    if (!row || !ok) throw new HttpError(401, "invalid_credentials", "Email or password is incorrect.");
    return toPublicUser(row);
  }

  async createSession(userId: string, kind: "cookie" | "bearer") {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.db.query("INSERT INTO sessions (user_id, token_hash, kind, expires_at) VALUES ($1,$2,$3,$4)", [
      userId,
      this.hashToken(token),
      kind,
      expiresAt,
    ]);
    await audit(this.db, userId, "session.created", "user", userId);
    return { token, expiresAt };
  }

  async resolveSession(token: string): Promise<{ user: PublicUser; sessionId: string } | null> {
    const res = await this.db.query<UserRow & { session_id: string }>(
      `SELECT u.*, s.id AS session_id FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash=$1 AND s.expires_at > now()`,
      [this.hashToken(token)],
    );
    const row = res.rows[0];
    return row ? { user: toPublicUser(row), sessionId: row.session_id } : null;
  }

  async revokeSession(sessionId: string) {
    await this.db.query("DELETE FROM sessions WHERE id=$1", [sessionId]);
  }

  async revokeAllSessions(userId: string) {
    await this.db.query("DELETE FROM sessions WHERE user_id=$1", [userId]);
  }

  /** Always resolves the same way whether or not the email exists. */
  async requestRecovery(email: string): Promise<void> {
    const res = await this.db.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [email]);
    const user = res.rows[0];
    if (!user) return;
    const token = randomToken();
    await this.db.query("DELETE FROM recovery_tokens WHERE user_id=$1", [user.id]);
    await this.db.query("INSERT INTO recovery_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)", [
      user.id,
      this.hashToken(token),
      new Date(Date.now() + RECOVERY_TTL_MS),
    ]);
    await audit(this.db, user.id, "account.recovery_requested", "user", user.id);
    try {
      await this.mailer.sendRecoveryEmail(email, token);
    } catch {
      // Delivery failures are not revealed to the requester.
    }
  }

  async confirmRecovery(token: string, newPassword: string): Promise<void> {
    const res = await this.db.query<{ id: string; user_id: string }>(
      "SELECT id, user_id FROM recovery_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now()",
      [this.hashToken(token)],
    );
    const row = res.rows[0];
    if (!row) throw new HttpError(400, "invalid_token", "This recovery link is invalid or has expired.");
    await this.db.query("UPDATE users SET password_hash=$2, updated_at=now() WHERE id=$1", [
      row.user_id,
      await hashPassword(newPassword),
    ]);
    await this.db.query("UPDATE recovery_tokens SET used_at=now() WHERE id=$1", [row.id]);
    await this.revokeAllSessions(row.user_id);
    await audit(this.db, row.user_id, "account.password_reset", "user", row.user_id);
  }

  /** Reads the session from the httpOnly cookie (web) or Authorization header (native). */
  async authenticate(req: FastifyRequest): Promise<AuthContext | null> {
    const header = req.headers.authorization;
    if (header?.startsWith("Bearer ")) {
      const s = await this.resolveSession(header.slice(7).trim());
      return s ? { ...s, via: "bearer" } : null;
    }
    const cookie = req.cookies?.[SESSION_COOKIE];
    if (cookie) {
      const s = await this.resolveSession(cookie);
      return s ? { ...s, via: "cookie" } : null;
    }
    return null;
  }
}

export function requireAuth(req: FastifyRequest): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

export function requireRole(req: FastifyRequest, ...roles: UserRole[]): AuthContext {
  const auth = requireAuth(req);
  if (!roles.includes(auth.user.role)) throw forbidden();
  return auth;
}

export function setSessionCookie(reply: FastifyReply, token: string, expiresAt: Date, secure: boolean) {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}
