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

    it('rejects missing login fields with 400 Bad Request', async () => {
      const response = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
      });

      expect(response.status).toBe(400);
    });
  });
});
