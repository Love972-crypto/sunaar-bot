import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../config.js';
import { AppError } from '../utils/errors.js';

const queryMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

function runRequireAuth(token: string, transport: 'bearer' | 'cookie' = 'bearer') {
  return new Promise<{ req: any; error: unknown }>((resolve) => {
    import('../security/auth.js').then(({ requireAuth }) => {
      const req: any = {
        header: vi.fn((name: string) => {
          if (name.toLowerCase() === 'authorization' && transport === 'bearer') return `Bearer ${token}`;
          if (name.toLowerCase() === 'cookie' && transport === 'cookie') return `sunaar_session=${token}`;
          return undefined;
        })
      };
      requireAuth(req, {} as any, (error?: unknown) => resolve({ req, error }));
    });
  });
}

describe('requireAuth', () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it('refreshes active user and role from the database instead of trusting token claims', async () => {
    queryMock.mockResolvedValue({
      rows: [
        {
          id: 'user-1',
          email: 'fresh@example.com',
          full_name: 'Fresh User',
          role: 'manager',
          access_rank: 2
        }
      ],
      rowCount: 1
    });
    const token = jwt.sign(
      { sub: 'user-1', email: 'old@example.com', role: 'super_admin', accessRank: 4, fullName: 'Old User' },
      config.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const { req, error } = await runRequireAuth(token);

    expect(error).toBeUndefined();
    expect(req.user).toEqual({
      id: 'user-1',
      email: 'fresh@example.com',
      fullName: 'Fresh User',
      role: 'manager',
      accessRank: 2
    });
  });

  it('rejects valid JWTs when the user has been revoked or deactivated', async () => {
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    const token = jwt.sign({ sub: 'user-1', email: 'old@example.com' }, config.JWT_SECRET, { expiresIn: '1h' });

    const { error } = await runRequireAuth(token);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).statusCode).toBe(401);
  });

  it('accepts the signed session from the HttpOnly cookie transport', async () => {
    queryMock.mockResolvedValue({
      rows: [
        {
          id: 'user-1',
          email: 'admin@example.com',
          full_name: 'Admin User',
          role: 'super_admin',
          access_rank: 4
        }
      ],
      rowCount: 1
    });
    const token = jwt.sign({ sub: 'user-1' }, config.JWT_SECRET, { expiresIn: '1h' });

    const { req, error } = await runRequireAuth(token, 'cookie');

    expect(error).toBeUndefined();
    expect(req.user).toEqual(
      expect.objectContaining({ id: 'user-1', email: 'admin@example.com', role: 'super_admin', accessRank: 4 })
    );
  });
});

describe('session lifecycle', () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it('sets a protected cookie and does not expose the reusable JWT in the login JSON', async () => {
    const password = 'StrongLocalPassword!42';
    queryMock.mockResolvedValue({
      rows: [
        {
          id: 'user-1',
          email: 'admin@example.com',
          password_hash: await bcrypt.hash(password, 4),
          full_name: 'Admin User',
          role: 'super_admin',
          access_rank: 4
        }
      ],
      rowCount: 1
    });
    const cookie = vi.fn();
    const json = vi.fn();
    const { login, SESSION_COOKIE_NAME } = await import('../security/auth.js');

    await login({ body: { email: 'admin@example.com', password } } as any, { cookie, json } as any);

    expect(cookie).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/api', maxAge: 43_200_000 })
    );
    const payload = json.mock.calls[0][0];
    expect(payload).toEqual({
      user: {
        id: 'user-1',
        email: 'admin@example.com',
        fullName: 'Admin User',
        role: 'super_admin',
        accessRank: 4
      }
    });
    expect(payload).not.toHaveProperty('token');
  });

  it('clears the same session cookie during logout', async () => {
    const clearCookie = vi.fn();
    const send = vi.fn();
    const response: any = { clearCookie, send };
    response.status = vi.fn(() => response);
    const { logout, SESSION_COOKIE_NAME } = await import('../security/auth.js');

    logout({} as any, response);

    expect(clearCookie).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/api' })
    );
    expect(response.status).toHaveBeenCalledWith(204);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
