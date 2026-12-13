// Netlify Database (managed Postgres). On Netlify and under `netlify dev` the connection string is provided by the
// platform; tests point it at an in-memory database from @netlify/database-dev.
import { getDatabase, type DatabaseConnection } from "@netlify/database";

let conn: DatabaseConnection | undefined;
let override: string | undefined;

export function useDatabase(connectionString: string) {
  override = connectionString;
  conn = undefined;
}

function db(): DatabaseConnection {
  if (!conn) {
    conn = getDatabase(override ? { connectionString: override } : undefined);
    // Fail fast (5 s) when every pooled connection is busy, instead of queueing requests without bound.
    const pool = conn.pool as unknown as { options?: { connectionTimeoutMillis?: number } };
    if (pool.options) pool.options.connectionTimeoutMillis = 5000;
  }
  return conn;
}

/** Parameterized query. Values are always sent as parameters, never spliced into SQL. */
export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await db().pool.query(text, params);
  return res.rows as T[];
}

export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}

type TxQuery = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

/** Runs `fn` in one transaction on one connection; rolls back if it throws. */
export async function tx<R>(fn: (q: TxQuery) => Promise<R>): Promise<R> {
  const client = (await db().pool.connect()) as unknown as {
    query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
    release: () => void;
  };
  try {
    await client.query("BEGIN");
    const out = await fn(async <T>(text: string, params: unknown[] = []) => (await client.query(text, params)).rows as T[]);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export type Actor = "student" | "system" | "bilt_mcp" | "whop" | "checkout";

/** Audit entries carry ids and outcomes only, never personal data. */
export function audit(studentId: string | null, actor: Actor, action: string, detail: Record<string, unknown> = {}) {
  return q("INSERT INTO audit_log (student_id, actor, action, detail) VALUES ($1, $2, $3, $4::jsonb)", [
    studentId,
    actor,
    action,
    JSON.stringify(detail),
  ]);
}

export async function closeDatabase() {
  await conn?.pool.end();
  conn = undefined;
}
