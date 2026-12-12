import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';

describe('Authentication API (/api/auth)', () => {
  const app = createApp();

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('POST /api/auth/register', () => {
    it('registers a new user, hashes password, assigns USER role, and returns JWT without passwordHash', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Alice Johnson',
        email: 'Alice@Example.com',
        password: 'Password123',
      });

      expect(response.status).toBe(201);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toEqual({
        id: expect.any(String),
        name: 'Alice Johnson',
        email: 'alice@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      });
      expect(response.body.user.passwordHash).toBeUndefined();

      const dbUser = await prisma.user.findUnique({
        where: { email: 'alice@example.com' },
      });
      expect(dbUser).not.toBeNull();
      expect(dbUser!.passwordHash).not.toBe('Password123');
      expect(await bcrypt.compare('Password123', dbUser!.passwordHash)).toBe(true);
    });

    it('never allows public registration to assign ADMIN role', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Sneaky User',
        email: 'sneaky@example.com',
        password: 'Password123',
        role: 'ADMIN',
      });

      expect(response.status).toBe(201);
      expect(response.body.user.role).toBe('USER');

      const dbUser = await prisma.user.findUnique({
        where: { email: 'sneaky@example.com' },
      });
      expect(dbUser?.role).toBe('USER');
    });

    it('rejects duplicate email with 409 Conflict', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'First User',
        email: 'dup@example.com',
        password: 'Password123',
      });

      const response = await request(app).post('/api/auth/register').send({
        name: 'Second User',
        email: 'DUP@example.com',
        password: 'Password123',
      });

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual(expect.any(String));
    });

    it('rejects invalid email format with 400 Bad Request', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Bad Email',
        email: 'not-an-email',
        password: 'Password123',
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual(expect.any(String));
    });

    it('rejects missing required fields with 400 Bad Request', async () => {
      const resMissingName = await request(app).post('/api/auth/register').send({
        email: 'a@example.com',
        password: 'Password123',
      });
      expect(resMissingName.status).toBe(400);

      const resMissingEmail = await request(app).post('/api/auth/register').send({
        name: 'Test',
        password: 'Password123',
      });
      expect(resMissingEmail.status).toBe(400);

      const resMissingPassword = await request(app).post('/api/auth/register').send({
        name: 'Test',
        email: 'a@example.com',
      });
      expect(resMissingPassword.status).toBe(400);
    });

    it('rejects weak password with 400 Bad Request', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Weak Pass',
        email: 'weak@example.com',
        password: '123',
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual(expect.any(String));
    });

    it('rejects malformed JSON body with 400 Bad Request without parser details', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send('{bad json');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Invalid JSON payload' });
    });

    it('rejects array and primitive request bodies with 400 Bad Request', async () => {
      const arrayRes = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send('[]');
      expect(arrayRes.status).toBe(400);

      const stringRes = await request(app)
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send('"hello"');
      expect(stringRes.status).toBe(400);
    });

    it('rejects oversized name, email, and password (> 72 UTF-8 bytes) with 400', async () => {
      const longNameRes = await request(app).post('/api/auth/register').send({
        name: 'A'.repeat(256),
        email: 'longname@example.com',
        password: 'Password123',
      });
      expect(longNameRes.status).toBe(400);

      const longEmailRes = await request(app).post('/api/auth/register').send({
        name: 'Long Email',
        email: `${'a'.repeat(250)}@example.com`,
        password: 'Password123',
      });
      expect(longEmailRes.status).toBe(400);

      // 70 ASCII chars + 4-byte emoji = 71 JS chars, 74 UTF-8 bytes (> 72 bytes)
      const longPasswordRes = await request(app).post('/api/auth/register').send({
        name: 'Long Pass',
        email: 'longpass@example.com',
        password: `${'a'.repeat(69)}1🚀`,
      });
      expect(longPasswordRes.status).toBe(400);
    });

    it('handles concurrent duplicate email registration safely with 201 and 409', async () => {
      const payload = {
        name: 'Concurrent User',
        email: 'race@example.com',
        password: 'Password123',
      };

      const [res1, res2] = await Promise.all([
        request(app).post('/api/auth/register').send(payload),
        request(app).post('/api/auth/register').send(payload),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const conflictRes = res1.status === 409 ? res1 : res2;
      expect(conflictRes.body.error).toBe('Resource already exists');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Bob Smith',
        email: 'bob@example.com',
        password: 'Password123',
      });
    });

    it('logs in with valid credentials and returns JWT and safe user details', async () => {
      const response = await request(app).post('/api/auth/login').send({
        email: 'BOB@example.com',
        password: 'Password123',
      });

      expect(response.status).toBe(200);
      expect(response.body.token).toEqual(expect.any(String));
      expect(response.body.user).toEqual({
        id: expect.any(String),
        name: 'Bob Smith',
        email: 'bob@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      });
      expect(response.body.user.passwordHash).toBeUndefined();
    });

    it('returns generic 401 error for incorrect password and nonexistent email', async () => {
      const wrongPasswordRes = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'WrongPassword1',
      });

      const unknownEmailRes = await request(app).post('/api/auth/login').send({
        email: 'nobody@example.com',
        password: 'Password123',
      });

      expect(wrongPasswordRes.status).toBe(401);
      expect(unknownEmailRes.status).toBe(401);
      expect(wrongPasswordRes.body.error).toBe(unknownEmailRes.body.error);
    });

    it('rejects missing login fields and invalid email with 400 Bad Request', async () => {
      const missingPassword = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
      });
      expect(missingPassword.status).toBe(400);

      const missingEmail = await request(app).post('/api/auth/login').send({
        password: 'Password123',
      });
      expect(missingEmail.status).toBe(400);

      const invalidEmail = await request(app).post('/api/auth/login').send({
        email: 'not-an-email',
        password: 'Password123',
      });
      expect(invalidEmail.status).toBe(400);
    });
  });
});
