/**
 * Gardes indépendantes contre un provisioning de démonstration en production.
 * Chaque condition refuse seule. Aucune n'affiche de secret.
 */
export function assertDemoSeed() {
  const url = process.env.DATABASE_URL ?? "";
  let dbName = "";
  try {
    dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, "").split("/")[0] ?? "");
  } catch {
    dbName = "";
  }
  const publicUrl = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL ?? process.env.ECOMSCHOOL_PUBLIC_URL ?? "";
  const missing: string[] = [];
  if (process.env.ALLOW_DEMO_SEED !== "1") missing.push("ALLOW_DEMO_SEED=1");
  if (process.env.CONFIRM_DEMO_SEED !== "PREPROD") missing.push("CONFIRM_DEMO_SEED=PREPROD");
  if (process.env.NODE_ENV === "production" && process.env.DEMO_ENV !== "preprod") {
    missing.push("DEMO_ENV=preprod (NODE_ENV=production)");
  }
  if (!dbName) missing.push("DATABASE_URL lisible");
  if (dbName === "ecomschool_prod" || dbName === "postgres" || dbName === "template1") {
    missing.push(`nom de base interdit (${dbName})`);
  }
  if (/prod/i.test(url) && !/preprod|verify/i.test(url)) {
    missing.push("DATABASE_URL ressemble à la production");
  }
  if (publicUrl && !/preprod|localhost|127\.0\.0\.1/i.test(publicUrl)) {
    missing.push("URL publique ni préproduction ni locale");
  }
  if (missing.length > 0) {
    throw new Error(`Provisioning démo refusé : ${missing.join(" ; ")}`);
  }
}
