-- Runs once, when the Postgres volume is first created. Local development only.
-- The API connects as certiva_app (tenant hosts) and certiva_platform (admin host).
-- Neither owns tables or has BYPASSRLS, so RLS applies. Migrations grant them table access.
CREATE ROLE certiva_app LOGIN NOBYPASSRLS PASSWORD 'certiva_app';
-- The admin host's role (service admins): platform tables, and tenant tables under RLS
CREATE ROLE certiva_platform LOGIN NOBYPASSRLS PASSWORD 'certiva_platform';

-- Second database for the API integration tests (TEST_DATABASE_URL)
CREATE DATABASE certiva_test;
