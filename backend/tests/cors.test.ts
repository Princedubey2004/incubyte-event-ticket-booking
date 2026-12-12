import request from 'supertest';
import { createApp } from '../src/app';
import { getCorsOrigins } from '../src/config/env';

describe('CORS Configuration', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('defaults to http://localhost:5173 in non-production environments', async () => {
    delete process.env.CORS_ORIGIN;
    process.env.NODE_ENV = 'test';

    const app = createApp();
    const allowedRes = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');

    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const disallowedRes = await request(app)
      .get('/health')
      .set('Origin', 'https://evil.example.com');

    expect(disallowedRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('supports explicit CORS_ORIGIN values and blocks other origins', async () => {
    process.env.CORS_ORIGIN = 'https://app.example.com, https://admin.example.com';

    const app = createApp();
    const allowedRes = await request(app)
      .get('/health')
      .set('Origin', 'https://app.example.com');

    expect(allowedRes.headers['access-control-allow-origin']).toBe('https://app.example.com');

    const blockedRes = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');

    expect(blockedRes.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('requires explicit CORS_ORIGIN in production and rejects wildcard *', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.CORS_ORIGIN;
    expect(() => getCorsOrigins()).toThrow(/CORS_ORIGIN/);

    process.env.CORS_ORIGIN = '*';
    expect(() => getCorsOrigins()).toThrow(/wildcard/i);
  });
});
