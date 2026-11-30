-- Database bootstrap for a LOCAL DEVELOPMENT instance.
-- Executed once by 01-init.sh (psql variables) on an empty data directory.
-- Design reference: docs/database/core.dbml and docs/database/payment.dbml.
--
-- Knex migrations are the executable source of truth for tables. This file
-- only creates roles, databases, extensions and access boundaries.

CREATE ROLE :"core_app_role" LOGIN PASSWORD :'core_app_password';
CREATE ROLE :"payment_app_role" LOGIN PASSWORD :'payment_app_password';

CREATE DATABASE :"core_db_name" OWNER :"core_app_role";
CREATE DATABASE :"payment_db_name" OWNER :"payment_app_role";

-- Services must not read each other's databases. Superusers bypass these grants.
REVOKE ALL ON DATABASE :"core_db_name" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"core_db_name" TO :"core_app_role";
REVOKE ALL ON DATABASE :"payment_db_name" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"payment_db_name" TO :"payment_app_role";

-- A runaway query must not hold a connection forever (docs/constraint.md 3.1).
ALTER ROLE :"core_app_role" IN DATABASE :"core_db_name" SET statement_timeout = '10s';
ALTER ROLE :"payment_app_role" IN DATABASE :"payment_db_name" SET statement_timeout = '10s';

-- ---------------------------------------------------------------------------
-- cinema_core_db: pg_trgm for movie autocomplete, btree_gist for seat overlap.
-- ---------------------------------------------------------------------------
\connect :"core_db_name"

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
GRANT USAGE, CREATE ON SCHEMA public TO :"core_app_role";

-- ---------------------------------------------------------------------------
-- cinema_payment_db: no cross-service extensions or foreign keys.
-- ---------------------------------------------------------------------------
\connect :"payment_db_name"

GRANT USAGE, CREATE ON SCHEMA public TO :"payment_app_role";
