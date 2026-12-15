"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformPermission } from "@/lib/permissions/guard";
import { logAudit } from "@/lib/services/audit";
import { emailSettings } from "@/lib/services/comm/email/config";
import { normalizeRecipient } from "@/lib/services/comm/email/policy";
import { renderBuiltin } from "@/lib/services/comm/email/templates";
import { sendTransactionalEmail, setSendingEnabled, verifySmtpConnection } from "@/lib/services/comm/email/smtp";
import { prisma } from "@/lib/db/prisma";

export async function toggleMessagingAction(fd: FormData) {
  const ctx = await requirePlatformPermission("platform.monitoring.manage");
  const enabled = fd.get("enabled") === "1";
  await setSendingEnabled(enabled, ctx.userId);
  await logAudit({
    actorId: ctx.userId,
    schoolId: null,
    action: enabled ? "messaging.enable" : "messaging.disable",
    entity: "EmailRuntimeConfig",
    entityId: "default",
  });
  revalidatePath("/platform/messaging");
}

export async function testSmtpConnectionAction() {
  const ctx = await requirePlatformPermission("platform.monitoring.manage");
  const result = await verifySmtpConnection();
  await logAudit({
    actorId: ctx.userId,
    schoolId: null,
    action: "messaging.connection_test",
    entity: "EmailRuntimeConfig",
    entityId: "default",
    metadata: { ok: result.ok, error: result.ok ? null : result.error },
  });
  revalidatePath("/platform/messaging");
}

export async function sendTestEmailAction(fd: FormData) {
  const ctx = await requirePlatformPermission("platform.monitoring.manage");
  const to = normalizeRecipient(String(fd.get("to") ?? ""));
  const allow = emailSettings().allowlist;
  if (!to || !allow.includes(to)) {
    await logAudit({
      actorId: ctx.userId,
      schoolId: null,
      action: "messaging.test_send_refused",
      entity: "MessageDelivery",
      metadata: { reason: "ALLOWLIST" },
    });
    revalidatePath("/platform/messaging");
    return;
  }
  const tpl = renderBuiltin("SMTP_TEST", {});
  if (!tpl) return;
  const result = await sendTransactionalEmail({ to, subject: tpl.subject, body: tpl.text, html: tpl.html });
  await prisma.messageDelivery.create({
    data: {
      channel: "EMAIL",
      address: to,
      status: result.ok ? "SENT" : "FAILED",
      providerRef: result.ok ? result.providerRef : null,
      lastError: result.ok ? null : result.error,
      sentAt: result.ok ? new Date() : null,
      dedupKey: `smtp-test:${ctx.userId}:${Date.now()}`,
    },
  });
  await logAudit({
    actorId: ctx.userId,
    schoolId: null,
    action: "messaging.test_send",
    entity: "MessageDelivery",
    metadata: { ok: result.ok, error: result.ok ? null : result.error },
  });
  revalidatePath("/platform/messaging");
}
