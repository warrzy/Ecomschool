/** Vérifie que les gardes de démonstration refusent sans les opt-in, sans base. */
import { assertDemoSeed } from "./demo-guard";

function refuses(label: string, env: NodeJS.ProcessEnv) {
  const saved = { ...process.env };
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, env);
  let threw = false;
  try {
    assertDemoSeed();
  } catch {
    threw = true;
  }
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, saved);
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

{
  const saved = { ...process.env };
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, local);
  try {
    assertDemoSeed();
    console.log("PASS jeu local accepté");
  } catch (e) {
    console.error("FAIL jeu local", e);
    process.exitCode = 1;
  }
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, saved);
}

if (process.exitCode) process.exit(process.exitCode);
