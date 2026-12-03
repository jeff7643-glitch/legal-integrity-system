import "./loadEnv";
import { seedInitialAdministrator } from "./adminSeed";
import { migrate, pool } from "./db";

async function main() {
  try {
    if (!process.env.DATABASE_URL?.trim()) {
      throw new Error("DATABASE_URL must be configured before running the admin seed command.");
    }
    await migrate();
    const result = await seedInitialAdministrator();
    if (result.status === "created") {
      console.log(`Initial administrator created for ${result.email}.`);
    } else {
      console.log("An administrator already exists; no changes were made.");
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("Failed to seed the initial administrator", error);
  process.exitCode = 1;
});
