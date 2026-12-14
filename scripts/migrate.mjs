// Applies any new SQL files in supabase/migrations to the database.
// Runs automatically before every Vercel build (see "prebuild" in package.json).
// Each file runs once; finished ones are remembered in public._stack_migrations.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const candidates = [process.env.POSTGRES_URL_NON_POOLING, process.env.POSTGRES_URL].filter(Boolean);

if (candidates.length === 0) {
  console.log("[migrate] No POSTGRES_URL set, skipping database migrations.");
  process.exit(0);
}

function clientFor(url) {
  // Supabase requires TLS; its certificate isn't in Node's default store, so we
  // keep encryption on but don't pin the certificate chain.
  const u = new URL(url);
  u.searchParams.delete("sslmode");
  u.searchParams.delete("supa");
  return new pg.Client({ connectionString: u.toString(), ssl: { rejectUnauthorized: false } });
}

async function connect() {
  let lastError;
  for (const url of candidates) {
    const client = clientFor(url);
    try {
      await client.connect();
      return client;
    } catch (err) {
      lastError = err;
      console.warn(`[migrate] Could not connect with one database URL (${err.code || err.message}), trying the next.`);
    }
  }
  throw lastError;
}

const dir = path.join(process.cwd(), "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

const client = await connect();
try {
  await client.query(
    "create table if not exists public._stack_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  await client.query("alter table public._stack_migrations enable row level security");
  const { rows } = await client.query("select name from public._stack_migrations");
  const done = new Set(rows.map((r) => r.name));

  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    console.log(`[migrate] Applying ${file}…`);
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into public._stack_migrations (name) values ($1)", [file]);
      await client.query("commit");
    } catch (err) {
      await client.query("rollback").catch(() => {});
      console.error(`[migrate] ${file} failed: ${err.message}`);
      process.exitCode = 1;
      break;
    }
  }
  if (!process.exitCode) console.log("[migrate] Database is up to date.");
} finally {
  await client.end();
}
