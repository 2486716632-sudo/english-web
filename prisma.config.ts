import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // The default CLI config supports generation and delegates seeding to the guarded script.
  // The maintenance config supplies a datasource for the project migration command.
});
