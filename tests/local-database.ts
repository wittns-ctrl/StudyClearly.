import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A throwaway Postgres on this computer with every migration applied. It never touches Supabase.

const MIGRATIONS = join(import.meta.dirname, "../supabase/migrations");

/** The parts of Supabase that the migrations use. */
const SUPABASE = `
create role anon; create role authenticated; create role service_role bypassrls;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text,
  email_confirmed_at timestamptz, created_at timestamptz default now(), raw_user_meta_data jsonb,
  raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as
  $$ select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]);
create schema cron;
create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$;
`;

export function hasPostgres() {
  try {
    execFileSync("initdb", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function startDatabase() {
  const folder = mkdtempSync(join(tmpdir(), "sage-db-"));
  const data = join(folder, "data");
  execFileSync("initdb", ["-D", data, "-U", "postgres", "-A", "trust", "--no-sync"], {
    stdio: "ignore",
  });
  // Listens only on a socket in the temporary folder.
  execFileSync(
    "pg_ctl",
    [
      "-D",
      data,
      "-w",
      "-l",
      join(folder, "log"),
      "-o",
      `-c listen_addresses= -c fsync=off -k ${folder}`,
      "start",
    ],
    { stdio: "ignore" },
  );

  const sql = (query: string) =>
    execFileSync(
      "psql",
      ["-h", folder, "-U", "postgres", "-qAtX", "-v", "ON_ERROR_STOP=1", "-f", "-"],
      {
        input: query,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      },
    ).trim();

  sql(SUPABASE);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    sql(
      readFileSync(join(MIGRATIONS, file), "utf8").replace(
        /create extension[^;]*pg_cron[^;]*;/i,
        "",
      ),
    );
  }
  return {
    sql,
    /** Holds the socket to connect to. */
    folder,
    /** Runs a query with a learner's own access. */
    as: (userId: string, query: string) =>
      sql(`set role authenticated; set request.jwt.claim.sub = '${userId}'; ${query}`),
    server: (query: string) => sql(`set role service_role; ${query}`),
    stop() {
      execFileSync("pg_ctl", ["-D", data, "-m", "immediate", "stop"], { stdio: "ignore" });
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
