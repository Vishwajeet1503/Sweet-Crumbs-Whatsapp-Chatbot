const storage = require("../src/services/postgres.storage");

async function check() {
  try {
    console.log("Connecting to Neon PostgreSQL...");

    await storage.init();

    const healthy = await storage.healthCheck();

    if (!healthy) {
      throw new Error("Database health check failed");
    }

    console.log("SUCCESS: PostgreSQL connection is working.");
    console.log("SUCCESS: All required tables initialized.");
  } catch (error) {
    console.error("POSTGRESQL ERROR:", error.message);
    process.exitCode = 1;
  } finally {
    await storage.close();
  }
}

check();
