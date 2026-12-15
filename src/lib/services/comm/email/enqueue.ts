import { prisma } from "@/lib/db/prisma";
import { emailSettings } from "@/lib/services/comm/email/config";
import { renderBuiltin } from "@/lib/services/comm/email/templates";
import { createDelivery } from "@/lib/services/comm/deliver";

/**
 * Met un e-mail transactionnel en file. Une panne SMTP ou un fournisseur
 * éteint ne remonte pas à l'appelant : l'opération métier a déjà réussi.
 */
export async function enqueueUserEmails(input: {
  schoolId?: string | null;
  userIds: string[];
  code: string;
  vars: Record<string, string>;
  dedupKey: string;
}) {
  try {
    if (!emailSettings().enabledByEnv) return;
    const tpl = renderBuiltin(input.code, input.vars);
    if (!tpl) return;
    const ids = [...new Set(input.userIds)].filter(Boolean);
    if (ids.length === 0) return;
    const users = await prisma.user.findMany({
      where: { id: { in: ids }, status: "ACTIVE", email: { not: "" } },
      select: { id: true, email: true },
    });
    for (const user of users) {
      await createDelivery({
        schoolId: input.schoolId,
        channel: "EMAIL",
        userId: user.id,
        address: user.email,
        topic: "TRANSACTIONAL",
        subject: tpl.subject,
        body: tpl.text,
        html: tpl.html,
        dedupKey: `${input.dedupKey}:${user.id}`,
      });
    }
  } catch {
    /* la messagerie ne bloque pas le métier */
  }
}
