import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import {
  AdminSeedDatabase,
  getAdminSeedConfig,
  seedInitialAdministrator
} from "../src/adminSeed";

function fakeDatabase(options: { existingAdmin?: boolean; existingUser?: boolean } = {}) {
  const calls: Array<{ sql: string; values?: Array<string | number> }> = [];
  let released = false;
  const database: AdminSeedDatabase = {
    async connect() {
      return {
        async query(sql, values) {
          calls.push({ sql, values });
          if (sql.includes("SELECT id FROM users WHERE role")) {
            return options.existingAdmin
              ? { rows: [{ id: 1 }], rowCount: 1 }
              : { rows: [], rowCount: 0 };
          }
          if (sql.includes("SELECT id FROM users WHERE lower(email)")) {
            return options.existingUser
              ? { rows: [{ id: 2 }], rowCount: 1 }
              : { rows: [], rowCount: 0 };
          }
          return { rows: [], rowCount: 0 };
        },
        release() {
          released = true;
        }
      };
    }
  };
  return { database, calls, wasReleased: () => released };
}

test("admin seed config normalizes the email and uses a safe default name", () => {
  assert.deepEqual(
    getAdminSeedConfig({
      ADMIN_EMAIL: " Admin@Example.Go.Ke ",
      ADMIN_PASSWORD: "a-long-test-password"
    }),
    {
      email: "admin@example.go.ke",
      name: "System Administrator",
      password: "a-long-test-password"
    }
  );
});

test("admin seed config requires a valid email and a policy-compliant password", () => {
  assert.throws(
    () => getAdminSeedConfig({ ADMIN_EMAIL: "not-an-email", ADMIN_PASSWORD: "long-enough-password" }),
    /valid ADMIN_EMAIL/
  );
  assert.throws(
    () => getAdminSeedConfig({ ADMIN_EMAIL: "admin@example.test", ADMIN_PASSWORD: "too-short" }),
    /ADMIN_PASSWORD between 12 and 1024/
  );
});

test("admin seed config rejects an invalid configured name", () => {
  assert.throws(
    () => getAdminSeedConfig({
      ADMIN_EMAIL: "admin@example.test",
      ADMIN_PASSWORD: "long-enough-password",
      ADMIN_NAME: "A"
    }),
    /ADMIN_NAME must be between/
  );
});

test("seeding leaves an existing administrator unchanged without requiring credentials", async () => {
  const fake = fakeDatabase({ existingAdmin: true });

  assert.deepEqual(await seedInitialAdministrator({}, fake.database), { status: "exists" });
  assert.equal(fake.calls.some(({ sql }) => sql.startsWith("INSERT INTO users")), false);
  assert.equal(fake.wasReleased(), true);
});

test("seeding hashes the password and creates one administrator when none exists", async () => {
  const fake = fakeDatabase();
  const password = "a-long-test-password";

  assert.deepEqual(
    await seedInitialAdministrator({
      ADMIN_EMAIL: " Admin@Example.Go.Ke ",
      ADMIN_PASSWORD: password
    }, fake.database),
    { status: "created", email: "admin@example.go.ke" }
  );
  const insert = fake.calls.find(({ sql }) => sql.startsWith("INSERT INTO users"));
  assert.ok(insert?.values);
  assert.notEqual(insert.values[2], password);
  assert.equal(await bcrypt.compare(password, String(insert.values[2])), true);
  assert.equal(fake.wasReleased(), true);
});

test("seeding does not duplicate an existing user with the configured email", async () => {
  const fake = fakeDatabase({ existingUser: true });

  await assert.rejects(
    seedInitialAdministrator({
      ADMIN_EMAIL: "admin@example.test",
      ADMIN_PASSWORD: "a-long-test-password"
    }, fake.database),
    /an account already exists/
  );
  assert.equal(fake.calls.some(({ sql }) => sql.startsWith("INSERT INTO users")), false);
  assert.equal(fake.calls.some(({ sql }) => sql === "ROLLBACK"), true);
  assert.equal(fake.wasReleased(), true);
});
