import { prisma } from "@/lib/db/prisma";
import type { NotificationType } from "@prisma/client";
import { enqueueUserEmails } from "@/lib/services/comm/email/enqueue";

/**
 * Notifications internes persistées, scopées par établissement.
 * Conçues pour supporter ultérieurement des canaux externes (email/SMS/WhatsApp) :
 * aucune donnée scolaire sensible n'est transmise à un tiers ici.
 */
export async function notifyUsers(input: {
  schoolId: string | null;
  userIds: string[];
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}) {
  const ids = [...new Set(input.userIds)].filter(Boolean);
  if (ids.length === 0) return 0;
  await prisma.notification.createMany({
    data: ids.map((userId) => ({
      schoolId: input.schoolId,
      userId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      link: input.link ?? null,
    })),
  });
  return ids.length;
}

/** M5 : filtre tenant — notifications de l'école + globales (schoolId null),
 *  jamais celles d'un autre établissement dont le user serait aussi membre. */
const schoolScope = (schoolId?: string | null) =>
  schoolId ? { OR: [{ schoolId }, { schoolId: null }] } : {};

export async function listNotifications(
  userId: string,
  opts: { take?: number; unreadOnly?: boolean; type?: NotificationType; schoolId?: string } = {},
) {
  return prisma.notification.findMany({
    where: {
      userId,
      ...schoolScope(opts.schoolId),
      ...(opts.unreadOnly ? { readAt: null } : {}),
      ...(opts.type ? { type: opts.type } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 20,
    select: {
      id: true,
      type: true,
      title: true,
      body: true,
      link: true,
      readAt: true,
      createdAt: true,
    },
  });
}

export async function unreadCount(userId: string, schoolId?: string) {
  return prisma.notification.count({ where: { userId, readAt: null, ...schoolScope(schoolId) } });
}

export async function markNotificationRead(userId: string, id: string, schoolId?: string) {
  await prisma.notification.updateMany({
    where: { id, userId, readAt: null, ...schoolScope(schoolId) },
    data: { readAt: new Date() },
  });
}

export async function markAllRead(userId: string, schoolId?: string) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null, ...schoolScope(schoolId) },
    data: { readAt: new Date() },
  });
}

// ---------- Émissions métier ----------

/** Comptes utilisateurs liés à un élève (compte élève + comptes des tuteurs actifs). */
async function accountUserIdsForStudent(schoolId: string, studentId: string) {
  const [student, links] = await Promise.all([
    prisma.student.findFirst({
      where: { id: studentId, schoolId },
      select: { user: { select: { id: true, status: true } } },
    }),
    prisma.studentGuardian.findMany({
      where: { schoolId, studentId },
      select: { guardian: { select: { user: { select: { id: true, status: true } } } } },
    }),
  ]);
  const ids: string[] = [];
  if (student?.user?.status === "ACTIVE") ids.push(student.user.id);
  for (const l of links) {
    if (l.guardian.user?.status === "ACTIVE") ids.push(l.guardian.user.id);
  }
  return ids;
}

export async function notifyResultsPublished(input: {
  schoolId: string;
  classroomId: string;
  periodName: string;
}) {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      schoolId: input.schoolId,
      classroomId: input.classroomId,
      status: "ENROLLED",
    },
    select: { studentId: true },
  });
  const userIds = new Set<string>();
  for (const e of enrollments) {
    for (const id of await accountUserIdsForStudent(input.schoolId, e.studentId)) {
      userIds.add(id);
    }
  }
  return notifyUsers({
    schoolId: input.schoolId,
    userIds: [...userIds],
    type: "REPORT_CARD_PUBLISHED",
    title: `Résultats publiés — ${input.periodName}`,
    body: "Les résultats et bulletins de la période sont disponibles.",
    link: "/parent",
  }).then(async (n) => {
    await enqueueUserEmails({
      schoolId: input.schoolId,
      userIds: [...userIds],
      code: "RESULTS_PUBLISHED",
      vars: {
        subject: `Résultats publiés — ${input.periodName}`,
        body: "Les résultats et bulletins de la période sont disponibles.",
      },
      dedupKey: `results:${input.schoolId}:${input.classroomId}:${input.periodName}`,
    });
    return n;
  });
}

export async function notifyAbsenceUnjustified(input: {
  schoolId: string;
  studentId: string;
  date: Date;
}) {
  const ids = await accountUserIdsForStudent(input.schoolId, input.studentId);
  const body = `Une absence a été enregistrée le ${input.date.toLocaleDateString("fr-FR")}.`;
  await enqueueUserEmails({
    schoolId: input.schoolId,
    userIds: ids,
    code: "ABSENCE",
    vars: { body },
    dedupKey: `absence:${input.studentId}:${input.date.toISOString().slice(0, 10)}`,
  });
  return notifyUsers({
    schoolId: input.schoolId,
    userIds: ids,
    type: "ABSENCE_UNJUSTIFIED",
    title: "Absence non justifiée",
    body,
    link: "/parent",
  });
}

export async function notifyLateness(input: {
  schoolId: string;
  studentId: string;
  date: Date;
}) {
  const ids = await accountUserIdsForStudent(input.schoolId, input.studentId);
  const body = `Un retard a été enregistré le ${input.date.toLocaleDateString("fr-FR")}.`;
  await enqueueUserEmails({
    schoolId: input.schoolId,
    userIds: ids,
    code: "LATENESS",
    vars: { body },
    dedupKey: `late:${input.studentId}:${input.date.toISOString().slice(0, 10)}`,
  });
  return notifyUsers({
    schoolId: input.schoolId,
    userIds: ids,
    type: "LATENESS",
    title: "Retard enregistré",
    body,
    link: "/parent",
  });
}
