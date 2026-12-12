-- Ensure both development and test databases exist in Docker PostgreSQL
SELECT 'CREATE DATABASE event_booking_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'event_booking_test')\gexec
