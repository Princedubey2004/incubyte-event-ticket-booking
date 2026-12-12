import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { authenticate, authorize } from '../src/middleware/authMiddleware';
import { errorHandler } from '../src/middleware/errorHandler';
import { signAccessToken } from '../src/utils/jwt';

function buildProtectedTestApp() {
  const app = express();
  app.use(express.json());

  app.get('/protected', authenticate, (req: Request, res: Response) => {
    res.status(200).json({ user: req.user });
  });

  app.get('/admin-only', authenticate, authorize('ADMIN'), (req: Request, res: Response) => {
    res.status(200).json({ ok: true, user: req.user });
  });

  app.use(errorHandler);
  return app;
}

describe('Authentication & Authorization Middleware', () => {
  const app = buildProtectedTestApp();

  it('allows access to protected route with valid JWT', async () => {
    const token = signAccessToken({
      userId: 'user-123',
      email: 'alice@example.com',
      role: 'USER',
    });

    const response = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      userId: 'user-123',
      email: 'alice@example.com',
      role: 'USER',
    });
  });

  it('rejects missing JWT with 401 Unauthorized', async () => {
    const response = await request(app).get('/protected');
    expect(response.status).toBe(401);
  });

  it('rejects invalid JWT with 401 Unauthorized', async () => {
    const response = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer invalid.jwt.token');

    expect(response.status).toBe(401);
  });

  it('rejects expired JWT with 401 Unauthorized', async () => {
    const expiredToken = jwt.sign(
      { userId: 'user-123', email: 'alice@example.com', role: 'USER' },
      process.env.JWT_SECRET!,
      { expiresIn: -10 }
    );

    const response = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
  });

  it('rejects USER role on ADMIN-only route with 403 Forbidden and allows ADMIN', async () => {
    const userToken = signAccessToken({
      userId: 'user-1',
      email: 'user@example.com',
      role: 'USER',
    });
    const adminToken = signAccessToken({
      userId: 'admin-1',
      email: 'admin@example.com',
      role: 'ADMIN',
    });

    const userRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userRes.status).toBe(403);

    const adminRes = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.ok).toBe(true);
  });
});
