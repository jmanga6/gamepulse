# GamePulse database

Run `npm ci` and `npm run dev` from the backend directory. By default the server opens embedded PostgreSQL (PGlite) in `backend/.data/`. Use one backend process per directory. The directory is ignored by Git. Stopping the server preserves sessions, alerts and samples. The live reading cache starts empty until the agent sends fresh data.

## Hosted PostgreSQL or Supabase

For a dedicated PostgreSQL database, set `DATABASE_URL` in `backend/.env` to its PostgreSQL connection string and restart Express. For Supabase use the direct or session pooler connection string from the project's Connect panel. Use TLS with certificate verification and the provider's CA if needed. Keep database credentials on the backend. The app uses a private `gamepulse` schema. Leave it outside the Supabase Data API's exposed schemas.

The database role must be able to create the schema, tables and indexes on first startup. Startup applies [schema.sql](schema.sql) using idempotent create statements. A failed connection stops startup. Changing the URL selects a different database and does not copy existing records. Remove the setting to reopen local data.

## Storage and lifecycle

- Sessions have UUIDs and a partial unique index that allows one active session. Starting or stopping and assigning measurements to sessions are serialized in transactions. An interrupted session remains open until stopped via the API.
- Each sample and its alerts are written atomically. Samples outside a session have a null session ID. Measurement time comes from the agent. Receipt time comes from PostgreSQL.
- The API orders history by measurement time, then record ID. Session details return all retained readings in receipt order. The global insights endpoint aggregates all retained samples, excluding nulls independently for each average.
- A stopped session stores average ping in ms. The initial stability score is 100 minus the average reported rolling loss percentage, rounded to two decimals. This measures packet delivery only. It is null without loss measurements and does not reflect latency or jitter.
- At startup and every 24 hours, cleanup removes sessions stopped more than `RETENTION_DAYS` ago and unassigned readings received before the cutoff. The default is 30 days. Active sessions are exempt. Related alerts and samples are removed by foreign key cascades. Back up data before shortening the retention window.

Run `npm test` in the backend directory. Tests use disposable databases independent of the configured connection.
