// Runs `prisma migrate deploy` on the server against the database in ~/resourcedata/.env.
// Uploaded with the schema and migrations to ~/resourcedata/db-tools by scripts/deploy-resourcedata-co-in.ps1.
import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig, env } from "prisma/config";

loadEnv({ path: path.resolve(import.meta.dirname, "../.env"), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: env("DATABASE_URL") },
});
