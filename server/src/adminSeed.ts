import bcrypt from "bcryptjs";
import { pool } from "./db";
import { isValidPassword, normalizeEmail } from "./accountAccess";

type AdminSeedConfig = {
  email: string;
  name: string;
  password: string;
};

export type AdminSeedResult =
  | { status: "created"; email: string }
  | { status: "exists" };

export type AdminSeedClient = {
  query(
    sql: string,
    values?: Array<string | number>
  ): Promise<{ rows: Array<{ id: number }>; rowCount: number | null }>;
  release(): void;
};

export type AdminSeedDatabase = {
  connect(): Promise<AdminSeedClient>;
};

export function getAdminSeedConfig(env: NodeJS.ProcessEnv = process.env): AdminSeedConfig {
  const email = normalizeEmail(env.ADMIN_EMAIL);
  const password = env.ADMIN_PASSWORD;
  const name = env.ADMIN_NAME?.trim() || "System Administrator";

  if (!email || !isValidPassword(password)) {
    throw new Error("Set a valid ADMIN_EMAIL and an ADMIN_PASSWORD between 12 and 1024 characters.");
  }
  if (name.length < 2 || name.length > 120) {
    throw new Error("ADMIN_NAME must be between 2 and 120 characters.");
  }

  return { email, name, password };
}

export async function seedInitialAdministrator(
  env: NodeJS.ProcessEnv = process.env,
  database: AdminSeedDatabase = pool
): Promise<AdminSeedResult> {
  const client = await database.connect();
  let inTransaction = false;

  try {
    await client.query("BEGIN");
    inTransaction = true;
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",
      ["legal-integrity-system:initial-administrator"]
    );

    const existingAdmin = await client.query(
      "SELECT id FROM users WHERE role = $1 LIMIT 1",
      ["Administrator"]
    );
    if (existingAdmin.rowCount) {
      await client.query("COMMIT");
      inTransaction = false;
      return { status: "exists" };
    }

    const { email, name, password } = getAdminSeedConfig(env);
    const existingUser = await client.query(
      "SELECT id FROM users WHERE lower(email) = $1 LIMIT 1",
      [email]
    );
    if (existingUser.rowCount) {
      throw new Error(`Cannot create administrator: an account already exists for ${email}.`);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)",
      [name, email, passwordHash, "Administrator"]
    );
    await client.query("COMMIT");
    inTransaction = false;
    return { status: "created", email };
  } catch (error) {
    if (inTransaction) await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
