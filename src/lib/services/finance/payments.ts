import { prisma } from "@/lib/db/prisma";
import { monthlySeries } from "@/lib/services/platform/dashboard";
import { logAudit } from "@/lib/services/audit";
import { notifyUsers } from "@/lib/services/notifications";
import type { PaymentMethod, PaymentStatus } from "@prisma/client";
import { randomUUID, createHash } from "node:crypto";

export type PaymentsError =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "CLOSED_DAY"
  | "ALREADY_CANCELLED"
  | "OVERPAYMENT"
  | "UNALLOCATED_AMOUNT"
  | "REFUNDED"
  | "IDEMPOTENCY_CONFLICT"
  | "CREATE_FAILED";

export type PaymentsResult<T = undefined> =
  | { ok: true; result: T }
  | { ok: false; error: PaymentsError };

type SchoolCtx = { userId: string; schoolId: string };

function dayBounds(d: Date) {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

/** Empreinte déterministe du payload métier d'un encaissement (M1).
 *  `allocations` = répartition EXPLICITE uniquement (null en FIFO) —
 *  un retry FIFO ne diverge jamais des allocations matérialisées. */
function paymentPayloadHash(p: {
  studentId: string; academicYearId: string; amount: number;
  method: string; reference?: string | null;
  allocations: { installmentId: string; amount: number }[] | null;
}) {
  return createHash("sha256").update(JSON.stringify({
    s: p.studentId, y: p.academicYearId, a: p.amount, m: p.method,
    r: p.reference ?? null,
    al: p.allocations
      ? [...p.allocations].map((a) => [a.installmentId, a.amount]).sort()
      : null,
  })).digest("hex");
}

// ---------- Encaissements ----------

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Moteur de comptabilisation d'un encaissement — numéro de reçu
 * séquentiel, contrôle de surpaiement (solde élève + plafond par
 * échéance), répartition FIFO ou explicite, snapshot de reçu immuable
 * et création des allocations. S'exécute dans la transaction
 * sérialisable appelante.
 *
 * Deux modes : création directe (`recordPayment`, paiements de guichet
 * et encaissements vérifiés par prestataire) ou comptabilisation d'un
 * paiement `PENDING` existant (`validateManualPayment` — la ligne
 * devient VALIDATED avec `verifiedById`/`verifiedAt`). Le snapshot est
 * identique dans les deux cas, plus `snapshotExtras` éventuels.
 */
export async function postPaymentTx(
  tx: Tx,
  args: {
    ctx: SchoolCtx;
    studentId: string;
    academicYearId: string;
    amount: number;
    paidAt: Date;
    method: PaymentMethod;
    reference?: string | null;
    observation?: string | null;
    idempotencyKey?: string;
    idempotencyHash?: string;
    explicitAllocations?: { installmentId: string; amount: number }[];
    student: {
      matricule: string;
      firstName: string;
      lastName: string;
      enrollments: { classroom: { name: string } | null }[];
    };
    yearName: string;
    school: {
      name: string;
      logoUrl: string | null;
      address: string | null;
      city: string | null;
      phone: string | null;
      currency: string | null;
    } | null;
    agent: { firstName: string | null; lastName: string | null; email: string } | null;
    snapshotExtras?: Record<string, unknown>;
    paymentId?: string;
    verifiedById?: string;
  },
): Promise<{ id: string; receiptNumber: string }> {
  const { ctx, input } = { ctx: args.ctx, input: args };
  const seq = await tx.payment.count({
    where: { schoolId: ctx.schoolId, receiptNumber: { not: null } },
  });
  const receiptNumber = `REC-${input.paidAt.getUTCFullYear()}-${String(seq + 1).padStart(5, "0")}`;

  // Solde après paiement (snapshot reçu)
  const [chargesSum, paidSum] = await Promise.all([
    tx.studentFeeCharge.aggregate({
      where: {
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        academicYearId: input.academicYearId,
        status: "ACTIVE",
      },
      _sum: { amount: true },
    }),
    tx.payment.aggregate({
      where: {
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        academicYearId: input.academicYearId,
        status: "VALIDATED",
      },
      _sum: { amount: true },
    }),
  ]);
  const discounts = await tx.feeDiscount.findMany({
    where: {
      schoolId: ctx.schoolId,
      studentId: input.studentId,
      academicYearId: input.academicYearId,
      status: "ACTIVE",
    },
    select: { type: true, value: true },
  });
  const total = chargesSum._sum.amount ?? 0;
  const disc = discounts.reduce(
    (s, d) =>
      s + (d.type === "PERCENT" ? Math.floor((total * d.value) / 100) : d.type === "EXEMPTION" ? total : d.value),
    0,
  );
  const due = Math.max(0, total - disc);
  const alreadyPaid = paidSum._sum.amount ?? 0;
  const remainingDue = Math.max(0, due - alreadyPaid);
  // Aucun mécanisme d'avance n'existe : un encaissement ne peut pas
  // dépasser le solde restant dû. Vérifié dans la transaction, donc
  // atomique face aux paiements concurrents.
  if (input.amount > remainingDue) {
    throw new Error("OVERPAYMENT");
  }
  // G3-D : répartition calculée dans la transaction (FIFO relue à
  // chaque retry sérialisable — jamais de répartition périmée),
  // puis plafond par échéance vérifié au moment de l'écriture.
  const allocations: { installmentId: string; amount: number }[] = [
    ...(input.explicitAllocations ?? []),
  ];
  if (allocations.length === 0) {
    const open = await tx.feeInstallment.findMany({
      where: {
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        academicYearId: input.academicYearId,
        status: "ACTIVE",
        charge: { status: "ACTIVE" },
      },
      include: {
        allocations: {
          where: { payment: { status: "VALIDATED" } },
          select: { amount: true },
        },
      },
      orderBy: { dueDate: "asc" },
    });
    let remaining = input.amount;
    for (const inst of open) {
      const instPaid = inst.allocations.reduce((s, a) => s + a.amount, 0);
      const instDue = Math.max(0, inst.amount - instPaid);
      if (instDue <= 0 || remaining <= 0) continue;
      const part = Math.min(instDue, remaining);
      allocations.push({ installmentId: inst.id, amount: part });
      remaining -= part;
    }
    // Σ allocations DOIT égaler le montant — sinon l'écriture D5xx/C411
    // générée serait déséquilibrée et bloquerait tout le batch (B2).
    // Arrive quand l'échéancier ne couvre pas la créance (ex. échéance
    // réduite sous le déjà-facturé) : le paiement est refusé plutôt que
    // d'enregistrer un encaissement comptablement incohérent.
    if (remaining > 0) throw new Error("UNALLOCATED_AMOUNT");
  }
  // Le contrôle global ci-dessus garantit le solde de l'élève, mais
  // une allocation explicite peut encore dépasser le reste à payer
  // de SON échéance — ex. guichet et Mobile Money simultanés sur la
  // même ligne. SSI + retry forcent la seconde écriture à relire
  // les allocations fraîches.
  for (const a of allocations) {
    const inst = await tx.feeInstallment.findFirst({
      where: { id: a.installmentId, schoolId: ctx.schoolId, status: "ACTIVE" },
      select: {
        amount: true,
        allocations: {
          where: { payment: { status: "VALIDATED" } },
          select: { amount: true },
        },
      },
    });
    const instPaid = inst?.allocations.reduce((s, x) => s + x.amount, 0) ?? 0;
    if (!inst || a.amount > inst.amount - instPaid) {
      throw new Error("OVERPAYMENT");
    }
  }
  const balanceAfter = remainingDue - input.amount;

  const receiptSnapshot = {
    receiptNumber,
    issuedAt: input.paidAt.toISOString(),
    school: input.school ?? null,
    student: {
      matricule: input.student.matricule,
      firstName: input.student.firstName,
      lastName: input.student.lastName,
      classroomName: input.student.enrollments[0]?.classroom?.name ?? null,
    },
    academicYear: input.yearName,
    amount: input.amount,
    currency: input.school?.currency ?? "XOF",
    method: input.method,
    reference: input.reference?.trim() || null,
    observation: input.observation?.trim() || null,
    agent: input.agent
      ? `${input.agent.firstName ?? ""} ${input.agent.lastName ?? ""}`.trim() || input.agent.email
      : null,
    balanceAfter,
    allocations: allocations.map((a) => ({
      installmentId: a.installmentId,
      amount: a.amount,
    })),
    ...(input.snapshotExtras ?? {}),
  };

  if (input.paymentId) {
    // Validation d'un encaissement manuel PENDING : la ligne existe
    // déjà — on la bascule VALIDATED avec reçu et allocations. Le
    // updateMany conditionnel protège contre une double validation.
    const guarded = await tx.payment.updateMany({
      where: { id: input.paymentId, schoolId: ctx.schoolId, status: "PENDING" },
      data: {
        status: "VALIDATED",
        receiptNumber,
        receiptSnapshot,
        verifiedById: input.verifiedById ?? null,
        verifiedAt: new Date(),
      },
    });
    if (guarded.count === 0) throw new Error("NOT_PENDING");
    await tx.paymentAllocation.createMany({
      data: allocations.map((a) => ({
        paymentId: input.paymentId!,
        installmentId: a.installmentId,
        amount: a.amount,
      })),
    });
    return { id: input.paymentId, receiptNumber };
  }

  const p = await tx.payment.create({
    data: {
      schoolId: ctx.schoolId,
      studentId: input.studentId,
      academicYearId: input.academicYearId,
      amount: input.amount,
      currency: input.school?.currency ?? "XOF",
      paidAt: input.paidAt,
      method: input.method,
      reference: input.reference?.trim() || null,
      observation: input.observation?.trim() || null,
      receivedById: ctx.userId,
      receiptNumber,
      idempotencyKey: input.idempotencyKey,
      idempotencyHash: input.idempotencyHash,
      receiptSnapshot,
      allocations: {
        create: allocations.map((a) => ({
          installmentId: a.installmentId,
          amount: a.amount,
        })),
      },
    },
    select: { id: true, receiptNumber: true },
  });
  return { id: p.id, receiptNumber: p.receiptNumber! };
}

/**
 * Enregistre un encaissement avec répartition sur les échéances.
 * - Idempotent via `idempotencyKey` (unique par école) : un appel répété
 *   renvoie le paiement existant sans doublon.
 * - Refusé si le jour est clôturé (CashClosure).
 * - Répartition par défaut : FIFO sur les échéances non soldées.
 * - Le reçu est un snapshot immuable (receiptSnapshot) — numéro unique REC-YYYY-####.
 */
export async function recordPayment(
  ctx: SchoolCtx,
  input: {
    studentId: string;
    academicYearId: string;
    amount: number;
    method: PaymentMethod;
    paidAt?: Date;
    reference?: string;
    observation?: string;
    allocations?: { installmentId: string; amount: number }[];
    idempotencyKey?: string;
  },
): Promise<PaymentsResult<{ id: string; receiptNumber: string }>> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    return { ok: false, error: "INVALID_INPUT" };
  }
  const student = await prisma.student.findFirst({
    where: { id: input.studentId, schoolId: ctx.schoolId },
    select: {
      id: true,
      matricule: true,
      firstName: true,
      lastName: true,
      enrollments: {
        where: { academicYearId: input.academicYearId, status: "ENROLLED" },
        select: { classroom: { select: { name: true } } },
        take: 1,
      },
    },
  });
  const year = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, schoolId: ctx.schoolId },
    select: { id: true, name: true },
  });
  if (!student || !year) return { ok: false, error: "NOT_FOUND" };

  const paidAt = input.paidAt ?? new Date();
  const { start, end } = dayBounds(paidAt);

  // Répartition explicite : la somme doit égaler le montant (vérifiée
  // aussi en transaction pour la cohérence comptable).
  const explicitAllocations = input.allocations ?? [];
  if (explicitAllocations.length > 0) {
    const sum = explicitAllocations.reduce((s, a) => s + a.amount, 0);
    if (sum !== input.amount) return { ok: false, error: "INVALID_INPUT" };
  }

  // Idempotence : une clé déjà consommée renvoie le paiement existant
  // SI et seulement si le payload est identique (M1) — même clé +
  // paramètres différents = IDEMPOTENCY_CONFLICT, jamais un faux succès.
  const idempotencyKey = input.idempotencyKey ?? randomUUID();
  const payloadHash = paymentPayloadHash({
    studentId: input.studentId,
    academicYearId: input.academicYearId,
    amount: input.amount,
    method: input.method,
    reference: input.reference?.trim() || null,
    allocations: explicitAllocations.length > 0 ? explicitAllocations : null,
  });
  const idemSelect = {
    id: true, receiptNumber: true, idempotencyHash: true,
    studentId: true, academicYearId: true, amount: true,
    method: true, reference: true,
  } as const;
  // Les paiements antérieurs à M1 n'ont pas d'empreinte : comparaison
  // sur les champs stockés (les allocations FIFO ne sont pas dans le
  // hash explicite — la comparaison de champs suffit).
  const conflicts = (p: {
    idempotencyHash: string | null; studentId: string;
    academicYearId: string; amount: number; method: string;
    reference: string | null;
  }) => p.idempotencyHash !== null
    ? p.idempotencyHash !== payloadHash
    : p.studentId !== input.studentId
      || p.academicYearId !== input.academicYearId
      || p.amount !== input.amount
      || p.method !== input.method
      || p.reference !== (input.reference?.trim() || null);
  if (input.idempotencyKey) {
    const existing = await prisma.payment.findFirst({
      where: { schoolId: ctx.schoolId, idempotencyKey: input.idempotencyKey },
      select: idemSelect,
    });
    if (existing?.receiptNumber) {
      if (conflicts(existing)) return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
      return { ok: true, result: { id: existing.id, receiptNumber: existing.receiptNumber } };
    }
  }

  const closure = await prisma.cashClosure.findFirst({
    where: { schoolId: ctx.schoolId, date: { gte: start, lt: end } },
    select: { id: true },
  });
  if (closure) return { ok: false, error: "CLOSED_DAY" };

  // Répartition : explicite (somme = montant) ou FIFO sur les échéances
  // dues — la FIFO est recalculée DANS la transaction sérialisable pour
  // qu'aucun encaissement ne se base sur une répartition périmée.
  if (explicitAllocations.length > 0) {
    const instIds = explicitAllocations.map((a) => a.installmentId);
    const count = await prisma.feeInstallment.count({
      where: {
        id: { in: instIds },
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        status: "ACTIVE",
      },
    });
    if (count !== instIds.length) return { ok: false, error: "NOT_FOUND" };
  }

  const school = await prisma.school.findUnique({
    where: { id: ctx.schoolId },
    select: { name: true, logoUrl: true, address: true, city: true, phone: true, currency: true },
  });
  const agent = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { firstName: true, lastName: true, email: true },
  });

  const runTransaction = () =>
    prisma.$transaction(
      (tx) =>
        postPaymentTx(tx, {
          ctx,
          studentId: input.studentId,
          academicYearId: input.academicYearId,
          amount: input.amount,
          paidAt,
          method: input.method,
          reference: input.reference,
          observation: input.observation,
          idempotencyKey,
          idempotencyHash: payloadHash,
          explicitAllocations,
          student,
          yearName: year.name,
          school: school ?? null,
          agent: agent ?? null,
        }),
      { isolationLevel: "Serializable" },
    );

  try {
    // Retry sur les conflits de sérialisation (encaissements simultanés).
    let payment: { id: string; receiptNumber: string | null } | null = null;
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 4 && !payment; attempt++) {
      try {
        payment = await runTransaction();
      } catch (e) {
        lastError = e;
        const code = (e as { code?: string })?.code;
        if (code === "P2002") {
          // Course sur la même clé d'idempotence → le paiement concurrent a gagné
          const existing = await prisma.payment.findFirst({
            where: { schoolId: ctx.schoolId, idempotencyKey },
            select: idemSelect,
          });
          if (existing?.receiptNumber) {
            if (conflicts(existing)) return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
            payment = { id: existing.id, receiptNumber: existing.receiptNumber };
            break;
          }
          continue; // conflit de numéro de reçu → nouvelle tentative
        }
        // P2034 = échec de sérialisation → nouvelle tentative
        if (code !== "P2034") throw e;
      }
    }
    if (!payment) {
      // Garde "commité malgré l'erreur" : timeout/coupure ou P2034 au commit —
      // la tentative a pu réussir côté serveur. Un paiement réellement
      // enregistré ne doit JAMAIS être présenté comme échoué : on vérifie la
      // clé d'idempotence avant de propager l'échec.
      const committed = await prisma.payment.findFirst({
        where: { schoolId: ctx.schoolId, idempotencyKey },
        select: idemSelect,
      });
      if (committed?.receiptNumber) {
        if (conflicts(committed)) return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
        payment = { id: committed.id, receiptNumber: committed.receiptNumber };
      } else {
        throw lastError;
      }
    }

    await logAudit({
      actorId: ctx.userId,
      schoolId: ctx.schoolId,
      action: "finance.payment.create",
      entity: "Payment",
      entityId: payment.id,
      metadata: {
        amount: input.amount,
        method: input.method,
        receiptNumber: payment.receiptNumber,
      },
    });
    try {
      const { enqueueUserEmails } = await import("@/lib/services/comm/email/enqueue");
      const links = await prisma.studentGuardian.findMany({
        where: { schoolId: ctx.schoolId, studentId: input.studentId },
        select: { guardian: { select: { user: { select: { id: true, status: true } } } } },
      });
      const studentUser = await prisma.student.findFirst({
        where: { id: input.studentId, schoolId: ctx.schoolId },
        select: { user: { select: { id: true, status: true } } },
      });
      const userIds = links
        .map((l) => l.guardian.user)
        .concat(studentUser?.user ? [studentUser.user] : [])
        .flatMap((u) => (u && u.status === "ACTIVE" ? [u.id] : []));
      await enqueueUserEmails({
        schoolId: ctx.schoolId,
        userIds,
        code: "RECEIPT",
        vars: { receipt: payment.receiptNumber ?? "", amount: String(input.amount) },
        dedupKey: `receipt:${payment.id}`,
      });
    } catch {
      /* le reçu métier est déjà enregistré */
    }
    return { ok: true, result: { id: payment.id, receiptNumber: payment.receiptNumber! } };
  } catch (e) {
    if ((e as Error)?.message === "OVERPAYMENT") {
      return { ok: false, error: "OVERPAYMENT" };
    }
    if ((e as Error)?.message === "UNALLOCATED_AMOUNT") {
      return { ok: false, error: "UNALLOCATED_AMOUNT" };
    }
    // Dernier filet : une erreur non retriable (timeout, coupure réseau…) peut
    // survenir APRÈS le commit côté serveur. Si le paiement existe réellement
    // sous cette clé d'idempotence, on le renvoie — jamais de faux échec.
    const committed = await prisma.payment.findFirst({
      where: { schoolId: ctx.schoolId, idempotencyKey },
      select: idemSelect,
    });
    if (committed?.receiptNumber) {
      if (conflicts(committed)) return { ok: false, error: "IDEMPOTENCY_CONFLICT" };
      return { ok: true, result: { id: committed.id, receiptNumber: committed.receiptNumber } };
    }
    return { ok: false, error: "CREATE_FAILED" };
  }
}

/** Annulation auditée — jamais de suppression physique. */
export async function cancelPayment(
  ctx: SchoolCtx,
  input: { paymentId: string; reason: string },
): Promise<PaymentsResult> {
  if (!input.reason.trim()) return { ok: false, error: "INVALID_INPUT" };
  const p = await prisma.payment.findFirst({
    where: { id: input.paymentId, schoolId: ctx.schoolId },
    select: { id: true, status: true, paidAt: true },
  });
  if (!p) return { ok: false, error: "NOT_FOUND" };
  if (p.status === "CANCELLED") return { ok: false, error: "ALREADY_CANCELLED" };
  // Refus d'annuler un paiement ayant un remboursement CONFIRMÉ : la
  // contre-passation d'annulation reprendrait la totalité du produit
  // alors qu'une partie a déjà été restituée → produit net négatif.
  const confirmedRefund = await prisma.paymentRefund.count({
    where: { schoolId: ctx.schoolId, paymentId: p.id, status: "CONFIRMED" },
  });
  if (confirmedRefund > 0) return { ok: false, error: "REFUNDED" };

  const { start, end } = dayBounds(p.paidAt);
  const closure = await prisma.cashClosure.findFirst({
    where: { schoolId: ctx.schoolId, date: { gte: start, lt: end } },
    select: { id: true },
  });
  if (closure) return { ok: false, error: "CLOSED_DAY" };

  await prisma.payment.update({
    where: { id: p.id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelledById: ctx.userId,
      cancelReason: input.reason.trim(),
    },
  });
  await logAudit({
    actorId: ctx.userId,
    schoolId: ctx.schoolId,
    action: "finance.payment.cancel",
    entity: "Payment",
    entityId: p.id,
    metadata: { reason: input.reason },
  });
  return { ok: true, result: undefined };
}

// ---------- Journal et caisse ----------

type PaymentsFilters = {
  academicYearId?: string;
  from?: Date;
  to?: Date;
  method?: PaymentMethod;
  classroomId?: string;
  studentId?: string;
  status?: PaymentStatus;
  receivedById?: string;
  includeCancelled?: boolean;
  query?: string;
};

function paymentsWhere(ctx: SchoolCtx, filters: PaymentsFilters) {
  const q = filters.query?.trim();
  return {
    schoolId: ctx.schoolId,
    ...(filters.academicYearId ? { academicYearId: filters.academicYearId } : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q, mode: "insensitive" as const } },
            { receiptNumber: { contains: q, mode: "insensitive" as const } },
            { student: { matricule: { contains: q, mode: "insensitive" as const } } },
            { student: { firstName: { contains: q, mode: "insensitive" as const } } },
            { student: { lastName: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {}),
    ...(filters.from || filters.to
      ? {
          paidAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lt: filters.to } : {}),
          },
        }
      : {}),
    ...(filters.method ? { method: filters.method } : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.status
      ? { status: filters.status }
      : filters.includeCancelled
        ? {}
        : { status: "VALIDATED" as const }),
    ...(filters.receivedById ? { receivedById: filters.receivedById } : {}),
    ...(filters.classroomId
      ? {
          student: {
            enrollments: {
              some: {
                classroomId: filters.classroomId,
                academicYearId: filters.academicYearId ?? undefined,
              },
            },
          },
        }
      : {}),
  };
}

export async function listPayments(
  ctx: SchoolCtx,
  filters: PaymentsFilters = {},
  opts: { take?: number; skip?: number; cursor?: string } = {},
) {
  return prisma.payment.findMany({
    where: paymentsWhere(ctx, filters),
    include: {
      student: { select: { matricule: true, firstName: true, lastName: true } },
    },
    // Tri déterministe (tiebreaker id) requis pour la pagination.
    orderBy: [{ paidAt: "desc" }, { id: "asc" }],
    take: opts.take ?? 500,
    ...(opts.cursor
      ? { cursor: { id: opts.cursor }, skip: 1 }
      : opts.skip
        ? { skip: opts.skip }
        : {}),
  });
}

/**
 * Totaux fiables en base sur l'ensemble des résultats filtrés — utilisés
 * par les journaux paginés pour que les totaux ne dépendent pas de la
 * fenêtre chargée. `validatedTotal` = recettes effectives (hors annulés).
 */
export async function paymentsStats(
  ctx: SchoolCtx,
  filters: PaymentsFilters = {},
): Promise<{ count: number; validatedTotal: number; validatedCount: number; cancelledCount: number }> {
  const groups = await prisma.payment.groupBy({
    by: ["status"],
    where: paymentsWhere(ctx, filters),
    _count: true,
    _sum: { amount: true },
  });
  const v = groups.find((g) => g.status === "VALIDATED");
  const x = groups.find((g) => g.status === "CANCELLED");
  return {
    count: groups.reduce((s, g) => s + g._count, 0),
    validatedTotal: v?._sum.amount ?? 0,
    validatedCount: v?._count ?? 0,
    cancelledCount: x?._count ?? 0,
  };
}

/** Clôture une journée de caisse : total figé, blocage des encaissements ultérieurs. */
export async function closeCashDay(
  ctx: SchoolCtx,
  date: Date,
): Promise<PaymentsResult<{ id: string; totalAmount: number }>> {
  const { start, end } = dayBounds(date);
  const existing = await prisma.cashClosure.findFirst({
    where: { schoolId: ctx.schoolId, date: { gte: start, lt: end } },
    select: { id: true },
  });
  if (existing) return { ok: false, error: "INVALID_INPUT" };

  const agg = await prisma.payment.aggregate({
    where: {
      schoolId: ctx.schoolId,
      status: "VALIDATED",
      paidAt: { gte: start, lt: end },
    },
    _sum: { amount: true },
    _count: true,
  });
  try {
    const c = await prisma.cashClosure.create({
      data: {
        schoolId: ctx.schoolId,
        date: start,
        totalAmount: agg._sum.amount ?? 0,
        paymentsCount: agg._count,
        closedById: ctx.userId,
      },
      select: { id: true },
    });
    await logAudit({
      actorId: ctx.userId,
      schoolId: ctx.schoolId,
      action: "finance.cash.close",
      entity: "CashClosure",
      entityId: c.id,
      metadata: { date: start.toISOString().slice(0, 10), total: agg._sum.amount },
    });
    return { ok: true, result: { id: c.id, totalAmount: agg._sum.amount ?? 0 } };
  } catch {
    return { ok: false, error: "CREATE_FAILED" };
  }
}

export async function listCashClosures(ctx: SchoolCtx) {
  return prisma.cashClosure.findMany({
    where: { schoolId: ctx.schoolId },
    orderBy: { date: "desc" },
    take: 90,
  });
}

// ---------- Impayés ----------

/**
 * Soldes restants par échéance.
 * - Les réductions/exonérations sont déduites des échéances les plus
 *   anciennes (même règle que la répartition FIFO des paiements).
 * - `exigible` distingue les échéances échues des échéances futures.
 */
export async function listUnpaid(
  ctx: SchoolCtx,
  input: { academicYearId: string; classroomId?: string },
) {
  const today = new Date();
  const [installments, discounts] = await Promise.all([
    prisma.feeInstallment.findMany({
      where: {
        schoolId: ctx.schoolId,
        academicYearId: input.academicYearId,
        status: "ACTIVE",
        charge: { status: "ACTIVE" },
        ...(input.classroomId
          ? {
              student: {
                enrollments: {
                  some: {
                    academicYearId: input.academicYearId,
                    classroomId: input.classroomId,
                    status: "ENROLLED",
                  },
                },
              },
            }
          : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            matricule: true,
            firstName: true,
            lastName: true,
            enrollments: {
              where: { academicYearId: input.academicYearId, status: "ENROLLED" },
              select: { classroom: { select: { name: true, level: { select: { name: true } } } } },
              take: 1,
            },
          },
        },
        charge: { select: { category: { select: { label: true } } } },
        allocations: {
          where: { payment: { status: "VALIDATED" } },
          select: { amount: true },
        },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.feeDiscount.findMany({
      where: {
        schoolId: ctx.schoolId,
        academicYearId: input.academicYearId,
        status: "ACTIVE",
      },
      select: { studentId: true, type: true, value: true },
    }),
  ]);

  // Total des charges par élève (base des remises en %)
  const totalByStudent = new Map<string, number>();
  for (const i of installments) {
    totalByStudent.set(i.student.id, (totalByStudent.get(i.student.id) ?? 0) + i.amount);
  }
  // Enveloppe de réduction restante par élève, consommée FIFO
  const discountPool = new Map<string, number>();
  for (const d of discounts) {
    const total = totalByStudent.get(d.studentId) ?? 0;
    const amount =
      d.type === "EXEMPTION"
        ? total
        : d.type === "PERCENT"
          ? Math.floor((total * d.value) / 100)
          : d.value;
    discountPool.set(d.studentId, (discountPool.get(d.studentId) ?? 0) + amount);
  }

  return installments
    .map((i) => {
      const paid = i.allocations.reduce((s, a) => s + a.amount, 0);
      let remaining = Math.max(0, i.amount - paid);
      // Consommation de l'enveloppe de réduction de l'élève (FIFO)
      const pool = discountPool.get(i.student.id) ?? 0;
      if (pool > 0 && remaining > 0) {
        const applied = Math.min(pool, remaining);
        remaining -= applied;
        discountPool.set(i.student.id, pool - applied);
      }
      const daysLate = Math.max(
        0,
        Math.floor((today.getTime() - i.dueDate.getTime()) / 86400000),
      );
      return {
        id: i.id,
        student: i.student,
        classroomName: i.student.enrollments[0]?.classroom.name ?? null,
        levelName: i.student.enrollments[0]?.classroom.level?.name ?? null,
        category: i.charge.category.label,
        label: i.label,
        dueDate: i.dueDate,
        amount: i.amount,
        paid,
        remaining,
        daysLate,
        exigible: i.dueDate < today,
        late: i.dueDate < today && remaining > 0,
      };
    })
    .filter((i) => i.remaining > 0);
}

/** Relance interne (notification aux comptes élève + tuteurs) — aucun envoi externe. */
export async function remindUnpaid(
  ctx: SchoolCtx,
  input: { studentId: string; installmentId?: string; note: string },
): Promise<PaymentsResult> {
  if (!input.note.trim()) return { ok: false, error: "INVALID_INPUT" };
  const student = await prisma.student.findFirst({
    where: { id: input.studentId, schoolId: ctx.schoolId },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!student) return { ok: false, error: "NOT_FOUND" };

  await prisma.feeReminder.create({
    data: {
      schoolId: ctx.schoolId,
      studentId: input.studentId,
      installmentId: input.installmentId ?? null,
      note: input.note.trim(),
      createdById: ctx.userId,
    },
  });

  const links = await prisma.studentGuardian.findMany({
    where: { schoolId: ctx.schoolId, studentId: input.studentId },
    select: { guardian: { select: { user: { select: { id: true, status: true } } } } },
  });
  const studentUser = await prisma.student.findUnique({
    where: { id: input.studentId },
    select: { user: { select: { id: true, status: true } } },
  });
  const userIds = links
    .map((l) => l.guardian.user)
    .concat(studentUser?.user ? [studentUser.user] : [])
    .flatMap((u) => (u !== null && u.status === "ACTIVE" ? [u.id] : []));

  await notifyUsers({
    schoolId: ctx.schoolId,
    userIds,
    type: "FINANCE_REMINDER",
    title: "Rappel de paiement",
    body: input.note.trim(),
    link: "/parent?tab=finances",
  });
  const { enqueueUserEmails } = await import("@/lib/services/comm/email/enqueue");
  await enqueueUserEmails({
    schoolId: ctx.schoolId,
    userIds,
    code: "UNPAID",
    vars: { body: input.note.trim() },
    dedupKey: `unpaid:${input.studentId}:${input.installmentId ?? "all"}:${new Date().toISOString().slice(0, 10)}`,
  });
  await logAudit({
    actorId: ctx.userId,
    schoolId: ctx.schoolId,
    action: "finance.reminder.create",
    entity: "FeeReminder",
    entityId: input.studentId,
    metadata: { installmentId: input.installmentId },
  });
  return { ok: true, result: undefined };
}

export async function listReminders(ctx: SchoolCtx, studentId?: string) {
  return prisma.feeReminder.findMany({
    where: { schoolId: ctx.schoolId, ...(studentId ? { studentId } : {}) },
    include: {
      student: { select: { matricule: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

// ---------- Dashboard ----------

export async function financeDashboard(
  ctx: SchoolCtx,
  input: { academicYearId: string },
) {
  const year = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, schoolId: ctx.schoolId },
    select: { id: true },
  });
  if (!year) return null;

  const [charges, discounts, payments] = await Promise.all([
    prisma.studentFeeCharge.groupBy({
      by: ["categoryId"],
      where: { schoolId: ctx.schoolId, academicYearId: year.id, status: "ACTIVE" },
      _sum: { amount: true },
    }),
    prisma.feeDiscount.findMany({
      where: { schoolId: ctx.schoolId, academicYearId: year.id, status: "ACTIVE" },
      select: { type: true, value: true },
    }),
    prisma.payment.groupBy({
      by: ["method"],
      where: { schoolId: ctx.schoolId, academicYearId: year.id, status: "VALIDATED" },
      _sum: { amount: true },
    }),
  ]);

  const totalCharges = charges.reduce((s, c) => s + (c._sum.amount ?? 0), 0);
  const discountAmount = discounts.reduce(
    (s, d) =>
      s + (d.type === "PERCENT" ? Math.floor((totalCharges * d.value) / 100) : d.type === "EXEMPTION" ? totalCharges : d.value),
    0,
  );
  const totalPaid = payments.reduce((s, p) => s + (p._sum.amount ?? 0), 0);

  const today = new Date();
  const { start: dayStart, end: dayEnd } = dayBounds(today);
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const sixMonthsAgo = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1),
  );
  const [todaySum, monthSum, lateInstallments, paidDates] = await Promise.all([
    prisma.payment.aggregate({
      where: {
        schoolId: ctx.schoolId,
        academicYearId: year.id,
        status: "VALIDATED",
        paidAt: { gte: dayStart, lt: dayEnd },
      },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        schoolId: ctx.schoolId,
        academicYearId: year.id,
        status: "VALIDATED",
        paidAt: { gte: monthStart },
      },
      _sum: { amount: true },
    }),
    prisma.feeInstallment.findMany({
      where: {
        schoolId: ctx.schoolId,
        academicYearId: year.id,
        status: "ACTIVE",
        charge: { status: "ACTIVE" },
        dueDate: { lt: today },
      },
      include: {
        allocations: {
          where: { payment: { status: "VALIDATED" } },
          select: { amount: true },
        },
      },
    }),
    prisma.payment.findMany({
      where: {
        schoolId: ctx.schoolId,
        academicYearId: year.id,
        status: "VALIDATED",
        paidAt: { gte: sixMonthsAgo },
      },
      select: { paidAt: true, amount: true },
    }),
  ]);
  const lateAmount = lateInstallments.reduce(
    (s, i) => s + Math.max(0, i.amount - i.allocations.reduce((x, a) => x + a.amount, 0)),
    0,
  );

  const categories = await prisma.feeCategory.findMany({
    where: { id: { in: charges.map((c) => c.categoryId) } },
    select: { id: true, label: true },
  });
  const catById = new Map(categories.map((c) => [c.id, c.label]));

  return {
    totalCharges,
    discounts: discountAmount,
    due: Math.max(0, totalCharges - discountAmount),
    paid: totalPaid,
    balance: Math.max(0, totalCharges - discountAmount) - totalPaid,
    paidToday: todaySum._sum.amount ?? 0,
    paidThisMonth: monthSum._sum.amount ?? 0,
    lateAmount,
    lateCount: lateInstallments.filter(
      (i) => i.amount - i.allocations.reduce((x, a) => x + a.amount, 0) > 0,
    ).length,
    byCategory: charges.map((c) => ({
      label: catById.get(c.categoryId) ?? c.categoryId,
      amount: c._sum.amount ?? 0,
    })),
    byMethod: payments.map((p) => ({
      method: p.method,
      amount: p._sum.amount ?? 0,
    })),
    paidByMonth: monthlySeries(
      paidDates.map((p) => ({ date: p.paidAt, value: p.amount })),
    ),
  };
}
