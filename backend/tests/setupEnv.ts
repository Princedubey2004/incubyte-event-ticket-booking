import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL must be defined for Jest tests.');
}

let parsedUrl: URL;
try {
  parsedUrl = new URL(testDatabaseUrl);
} catch {
  throw new Error(`TEST_DATABASE_URL is not a valid URL: ${testDatabaseUrl}`);
}

const databaseName = parsedUrl.pathname.replace(/^\//, '');
if (databaseName !== 'event_booking_test') {
  throw new Error(
    `Unsafe TEST_DATABASE_URL: expected database "event_booking_test", got "${databaseName}". Refusing to run tests.`
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = 'test';
