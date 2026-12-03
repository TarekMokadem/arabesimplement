/** Charger .env avant DATABASE_URL (sinon le seed / tsx crée le Pool sans identifiants). */
import "dotenv/config";

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * `pg` traite encore sslmode=require comme verify-full et affiche un
 * avertissement. verify-full garde la vérification du certificat.
 */
function pgConnectionString(raw: string): string {
  return raw.replace(
    /([?&])sslmode=(?:prefer|require|verify-ca)(?=&|$)/gi,
    "$1sslmode=verify-full"
  );
}

function createPrismaClient(): PrismaClient {
  const connectionString = pgConnectionString(
    process.env.DATABASE_URL ??
      "postgresql://placeholder:placeholder@localhost:5432/placeholder"
  );

  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 30_000,
    idleTimeoutMillis: 60_000,
    allowExitOnIdle: true,
  });
  const adapter = new PrismaPg(pool);

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error"] : ["error"],
  });
}

export const prisma =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
