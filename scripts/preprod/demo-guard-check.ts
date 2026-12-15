/** Vérifie que les gardes de démonstration refusent sans les opt-in, sans base. */
import { assertDemoSeed } from "./demo-guard";

function refuses(label: string, env: Record<string, string | undefined>) {
  const keys = ["ALLOW_DEMO_SEED", "CONFIRM_DEMO_SEED", "DATABASE_URL", "NEXTAUTH_URL", "NODE_ENV", "DEMO_ENV"];
  const saved: Record<string, string | undefined> = {};
  for (const k of keys) saved[k] = process.env[k];
  for (const k of keys) delete process.env[k];
  for (const [k, v] of Object.entries(env)) {
    if (v) process.env[k] = v;
  }
  let threw = false;
  try {
    assertDemoSeed();
  } catch {
    threw = true;
  }
  for (const k of keys) delete process.env[k];
  for (const [k, v] of Object.entries(saved)) {
    if (v !== undefined) process.env[k] = v;
  }
  if (!threw) {
    console.error(`FAIL ${label} — la garde a laissé passer`);
    process.exitCode = 1;
  } else {
    console.log(`PASS ${label}`);
  }
}

const local = {
  ALLOW_DEMO_SEED: "1",
  CONFIRM_DEMO_SEED: "PREPROD",
  DATABASE_URL: "postgresql://u:secret@127.0.0.1:5432/ecomschool_demo",
  NEXTAUTH_URL: "http://127.0.0.1:3000",
};

refuses("sans ALLOW_DEMO_SEED", { ...local, ALLOW_DEMO_SEED: "" });
refuses("sans confirmation explicite", { ...local, CONFIRM_DEMO_SEED: "oui" });
refuses("base de production", { ...local, DATABASE_URL: "postgresql://u:x@127.0.0.1:5432/ecomschool_prod" });
refuses("URL publique de production", { ...local, NEXTAUTH_URL: "https://ecomschool.fr" });
refuses("NODE_ENV=production sans DEMO_ENV", { ...local, NODE_ENV: "production" });

const keys = ["ALLOW_DEMO_SEED", "CONFIRM_DEMO_SEED", "DATABASE_URL", "NEXTAUTH_URL", "NODE_ENV", "DEMO_ENV"];
const saved: Record<string, string | undefined> = {};
for (const k of keys) saved[k] = process.env[k];
for (const k of keys) delete process.env[k];
for (const [k, v] of Object.entries(local)) process.env[k] = v;
try {
  assertDemoSeed();
  console.log("PASS jeu local accepté");
} catch (e) {
  console.error("FAIL jeu local", e);
  process.exitCode = 1;
}
for (const k of keys) delete process.env[k];
for (const [k, v] of Object.entries(saved)) {
  if (v !== undefined) process.env[k] = v;
}

if (process.exitCode) process.exit(process.exitCode);
