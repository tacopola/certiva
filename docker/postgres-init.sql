-- Runs once, when the Postgres volume is first created. Local development only.
-- The app connects as certiva_app (no table ownership, no BYPASSRLS), so RLS applies.
-- Migrations grant it table access.
CREATE ROLE certiva_app LOGIN NOBYPASSRLS PASSWORD 'certiva_app';

-- Second database for the API integration tests (TEST_DATABASE_URL)
CREATE DATABASE certiva_test;
