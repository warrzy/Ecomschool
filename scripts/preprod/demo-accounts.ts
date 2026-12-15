/**
 * Comptes de démonstration — préproduction uniquement.
 * Crée une école « ÉCOLE DÉMO VALIDATION » + 6 comptes cloisonnés :
 *   demo-admin / demo-compta / demo-rh / demo-paie / demo-enseignant / demo-parent
 *   @demo.ecomschool.test
 * Séparation des fonctions : compta ≠ RH ≠ paie (confidentialité des salaires),
 * portails enseignant (/teacher) et parent (/parent) avec leurs fiches liées.
 * Les noms de rôle TEACHER et PARENT sont exigés par les layouts des portails
 * (redirection /app → /parent, garde /teacher).
 * Idempotent (upserts). Exécution : npx tsx scripts/preprod/demo-accounts.ts
 */
import "dotenv/config";
import { prisma } from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth/password";
import { assertDemoSeed } from "./demo-guard";

const SCHOOL = { name: "ÉCOLE DÉMO VALIDATION", code: "DEMO-VAL", slug: "demo-validation" };
const SCHOOL_B = { name: "ÉCOLE TÉMOIN ISOLATION", code: "DEMO-ISO", slug: "demo-isolation" };

// M6 : les mots de passe démo ne sont plus commités — ils proviennent de
// l'environnement (DEMO_<LABEL>_PASSWORD ou DEMO_SEED_PASSWORD global).
// La garde ci-dessous interdit toute exécution hors préproduction.
function demoPassword(envSuffix: string): string {
  const v = process.env[`DEMO_${envSuffix}_PASSWORD`] ?? process.env.DEMO_SEED_PASSWORD;
  if (!v || v.length < 12)
    throw new Error(`Mot de passe démo absent/faible : définir DEMO_${envSuffix}_PASSWORD ou DEMO_SEED_PASSWORD (≥12 car.)`);
  return v;
}

const ACCOUNTS: { email: string; envSuffix: string; perms: string[]; label: string }[] = [
  { email: "demo-compta@demo.ecomschool.test", envSuffix: "COMPTA", label: "COMPTABLE_DEMO",
    perms: ["accounting.read", "accounting.manage", "accounting.export", "expenses.read", "treasury.read"] },
  { email: "demo-rh@demo.ecomschool.test", envSuffix: "RH", label: "RH_DEMO",
    perms: ["hr.read", "hr.manage"] },
  { email: "demo-paie@demo.ecomschool.test", envSuffix: "PAIE", label: "PAIE_DEMO",
    perms: ["payroll.read", "payroll.manage", "hr.read"] },
  // Administrateur d'établissement = super-admin de l'école : toutes les
  // permissions du catalogue (le rôle reste scopé SCHOOL — aucun droit
  // plateforme ne peut en découler).
  { email: "demo-admin@demo.ecomschool.test", envSuffix: "ADMIN", label: "DEMO_ADMIN",
    perms: ["__ALL__"] },
  // Portail enseignant : le layout /teacher exige roleName === "TEACHER"
  // et une fiche Teacher reliée (créée par demo-data.ts).
  { email: "demo-enseignant@demo.ecomschool.test", envSuffix: "ENSEIGNANT", label: "TEACHER",
    perms: ["schedules.read", "sessions.read", "attendance.read", "grades.read", "assessments.read", "results.read"] },
  // Portail parent : le layout /app redirige roleName === "PARENT" vers /parent,
  // qui exige la permission portal.parent + une fiche Guardian reliée.
  { email: "demo-parent@demo.ecomschool.test", envSuffix: "PARENT", label: "PARENT",
    perms: ["portal.parent", "notifications.read"] },
  // Secrétariat / scolarité : gestion administrative des élèves et inscriptions,
  // sans accès aux finances ni à la comptabilité.
  { email: "demo-secretaire@demo.ecomschool.test", envSuffix: "SECRETAIRE", label: "SECRETAIRE_DEMO",
    perms: [
      "academic.read", "student.read", "student.create", "student.manage",
      "guardian.read", "guardian.manage", "enrollment.read", "enrollment.create", "enrollment.manage",
      "classroom.read", "teacher.read", "admissions.read", "admissions.review", "admissions.decide",
      "reenrollments.read", "reenrollments.review", "attendance.read", "attendance.manage",
      "administrative-requests.manage", "announcements.read", "documents.read",
    ] },
  // Caissier : guichet d'inscription et encaissements uniquement.
  { email: "demo-caissier@demo.ecomschool.test", envSuffix: "CAISSIER", label: "CAISSIER_DEMO",
    perms: [
      "enrollment.read", "enrollment.create", "finance.read",
      "finance.payments.create", "finance.receipts.read", "finance.receipts.print",
      "treasury.read", "student.read",
    ] },
  // Portail élève : le layout /app redirige roleName === "STUDENT" vers /student,
  // qui exige portal.student + une fiche Student reliée (demo-data.ts).
  { email: "demo-eleve@demo.ecomschool.test", envSuffix: "ELEVE", label: "STUDENT",
    perms: ["portal.student", "notifications.read"] },
];

async function main() {
  assertDemoSeed();
  const resetPasswords = process.env.DEMO_RESET_PASSWORDS === "1";
  const school = await prisma.school.upsert({
    where: { slug: SCHOOL.slug },
    update: {},
    create: { ...SCHOOL, status: "ACTIVE" },
  });
  const schoolB = await prisma.school.upsert({
    where: { slug: SCHOOL_B.slug },
    update: {},
    create: { ...SCHOOL_B, status: "ACTIVE" },
  });
  console.log(`École A : ${school.name} (${school.id})`);
  console.log(`École B : ${schoolB.name} (${schoolB.id})`);

  for (const acc of ACCOUNTS) {
    await schoolAccount({
      email: acc.email,
      envSuffix: acc.envSuffix,
      label: acc.label,
      perms: acc.perms,
      schoolId: school.id,
      resetPasswords,
    });
  }
  await schoolAccount({
    email: "demo-admin-b@demo.ecomschool.test",
    envSuffix: "ADMIN_B",
    label: "DEMO_ADMIN",
    perms: ["__ALL__"],
    schoolId: schoolB.id,
    resetPasswords,
    firstName: "Démo",
    lastName: "Isolation",
  });

  // Rôles globaux déjà seedés. S'ils sont absents, on ne les invente pas.
  const seeded: { email: string; role: string; scope: "SCHOOL" | "PLATFORM"; schoolId?: string; first: string; last: string }[] = [
    { email: "demo-finance@demo.ecomschool.test", role: "FINANCE_MANAGER", scope: "SCHOOL", schoolId: school.id, first: "Awa", last: "Démo Finance" },
    { email: "demo-bursar@demo.ecomschool.test", role: "BURSAR", scope: "SCHOOL", schoolId: school.id, first: "Issa", last: "Démo Compta" },
    { email: "demo-rh-manager@demo.ecomschool.test", role: "HR_MANAGER", scope: "SCHOOL", schoolId: school.id, first: "Ramatou", last: "Démo RH" },
    { email: "demo-cashier@demo.ecomschool.test", role: "CASHIER", scope: "SCHOOL", schoolId: school.id, first: "Paul", last: "Démo Caisse" },
    { email: "demo-admin-ecole@demo.ecomschool.test", role: "ADMIN_SCHOOL", scope: "SCHOOL", schoolId: school.id, first: "Hamidou", last: "Démo Admin" },
    { email: "recette-superadmin@demo.ecomschool.test", role: "PLATFORM_OWNER", scope: "PLATFORM", first: "Recette", last: "Plateforme" },
    { email: "recette-commercial@demo.ecomschool.test", role: "PLATFORM_SALES", scope: "PLATFORM", first: "Recette", last: "Commercial" },
  ];
  for (const row of seeded) {
    await attachSeededRole(row, resetPasswords);
  }

  console.log("Comptes de démonstration prêts.");
  console.log("Mots de passe : variables DEMO_*_PASSWORD ou DEMO_SEED_PASSWORD — non affichés.");
  console.log("Fiche : docs/recette/COMPTES_RECETTE.md");
}

async function schoolAccount(input: {
  email: string;
  envSuffix: string;
  label: string;
  perms: string[];
  schoolId: string;
  resetPasswords: boolean;
  firstName?: string;
  lastName?: string;
}) {
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  const passwordHash = await hashPassword(demoPassword(input.envSuffix));
  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: input.resetPasswords ? { passwordHash } : {},
        select: { id: true },
      })
    : await prisma.user.create({
        data: {
          email: input.email,
          firstName: input.firstName ?? "Démo",
          lastName: input.lastName ?? input.label.replace(/_/g, " "),
          passwordHash,
          status: "ACTIVE",
        },
        select: { id: true },
      });
  const role = (await prisma.role.findFirst({
    where: { scope: "SCHOOL", schoolId: input.schoolId, name: input.label },
  })) ?? (await prisma.role.create({
    data: { name: input.label, scope: "SCHOOL", schoolId: input.schoolId },
  }));
  const catalog = await prisma.permission.findMany({ select: { id: true, key: true } });
  const schoolKeys = new Set(catalog.filter((p) => !p.key.startsWith("platform.")).map((p) => p.key));
  const perms = input.perms.includes("__ALL__")
    ? catalog.filter((p) => schoolKeys.has(p.key))
    : catalog.filter((p) => input.perms.includes(p.key));
  const missing = input.perms.filter((k) => k !== "__ALL__" && !perms.some((p) => p.key === k));
  if (missing.length) console.warn(`  permissions absentes : ${missing.join(", ")} (bootstrap requis)`);
  await prisma.rolePermission.createMany({
    data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
    skipDuplicates: true,
  });
  const membership = await prisma.schoolMembership.findFirst({ where: { userId: user.id, schoolId: input.schoolId } });
  if (!membership) {
    await prisma.schoolMembership.create({ data: { userId: user.id, schoolId: input.schoolId, roleId: role.id, status: "ACTIVE" } });
  } else if (membership.roleId !== role.id && input.resetPasswords) {
    await prisma.schoolMembership.update({ where: { id: membership.id }, data: { roleId: role.id, status: "ACTIVE" } });
  }
  console.log(`  ${input.email} → rôle ${input.label} sur ${input.schoolId.slice(0, 6)} (${perms.length} permissions)${existing ? " [compte existant conservé]" : ""}`);
}

async function attachSeededRole(input: {
  email: string;
  role: string;
  scope: "SCHOOL" | "PLATFORM";
  schoolId?: string;
  first: string;
  last: string;
}, resetPasswords: boolean) {
  const role = await prisma.role.findFirst({
    where: { name: input.role, scope: input.scope, schoolId: null },
    select: { id: true },
  });
  if (!role) {
    console.warn(`  rôle seedé ${input.role} absent — ${input.email} non créé`);
    return;
  }
  const suffix = input.role;
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  const passwordHash = await hashPassword(demoPassword(suffix));
  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: resetPasswords ? { passwordHash } : {},
        select: { id: true },
      })
    : await prisma.user.create({
        data: { email: input.email, firstName: input.first, lastName: input.last, passwordHash, status: "ACTIVE" },
        select: { id: true },
      });
  if (input.scope === "PLATFORM") {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      create: { userId: user.id, roleId: role.id },
      update: {},
    });
  } else if (input.schoolId) {
    const membership = await prisma.schoolMembership.findFirst({ where: { userId: user.id, schoolId: input.schoolId } });
    if (!membership) {
      await prisma.schoolMembership.create({
        data: { userId: user.id, schoolId: input.schoolId, roleId: role.id, status: "ACTIVE" },
      });
    }
  }
  console.log(`  ${input.email} → rôle seedé ${input.role}${existing ? " [compte existant conservé]" : ""}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
