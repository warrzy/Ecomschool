import nodemailer from "nodemailer";
import { prisma } from "@/lib/db/prisma";
import { emailSettings, transportKind } from "@/lib/services/comm/email/config";
import {
  checkAttachment,
  hasHeaderInjection,
  normalizeRecipient,
  redactSecrets,
  resetRateWindow,
  sandboxDecision,
  takeRateToken,
} from "@/lib/services/comm/email/policy";

export type SmtpSendResult =
  | { ok: true; providerRef?: string }
  | { ok: false; error: string; retryable?: boolean };

export type OutboundAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

export type OutboundMail = {
  to: string;
  subject?: string;
  body: string;
  html?: string;
  attachments?: OutboundAttachment[];
};

async function sendingEnabled() {
  if (!emailSettings().enabledByEnv) return false;
  const row = await prisma.emailRuntimeConfig.findUnique({ where: { id: "default" } });
  return row?.sendingEnabled === true;
}

async function underQuota(limit: number) {
  if (limit <= 0) return true;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const n = await prisma.messageDelivery.count({
    where: { channel: "EMAIL", status: "SENT", sentAt: { gte: start } },
  });
  return n < limit;
}

function transport() {
  const host = process.env.SMTP_HOST!;
  const port = emailSettings().port;
  const secure = emailSettings().secure;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass: pass ?? "" } : undefined,
    tls: { rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "0" },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

/** Envoi SMTP. N'écrit jamais le mot de passe dans le résultat. */
export async function sendTransactionalEmail(input: OutboundMail): Promise<SmtpSendResult> {
  const settings = emailSettings();
  if (transportKind() !== "smtp") return { ok: false, error: "PROVIDER_NOT_CONFIGURED" };
  const to = normalizeRecipient(input.to);
  if (!to) return { ok: false, error: "INVALID_RECIPIENT" };
  const subject = input.subject ?? "ECOM-SCHOOL";
  if (hasHeaderInjection(subject) || hasHeaderInjection(settings.from) || hasHeaderInjection(settings.fromName)) {
    return { ok: false, error: "INVALID_HEADER" };
  }
  for (const file of input.attachments ?? []) {
    const problem = checkAttachment({ filename: file.filename, contentType: file.contentType, size: file.content.length });
    if (problem) return { ok: false, error: problem };
  }
  const gate = sandboxDecision(to, settings.sandbox, settings.allowlist);
  if (!gate.allowed) return { ok: false, error: gate.error };
  try {
    if (!(await sendingEnabled())) return { ok: false, error: "DISABLED" };
    if (!takeRateToken(settings.ratePerMinute)) return { ok: false, error: "RATE_LIMITED", retryable: true };
    if (!(await underQuota(settings.dailyQuota))) return { ok: false, error: "QUOTA", retryable: true };
  } catch (e) {
    return { ok: false, error: redactSecrets(e instanceof Error ? e.message : "LOOKUP_FAILED"), retryable: true };
  }

  try {
    const info = await transport().sendMail({
      from: { name: settings.fromName, address: settings.from },
      replyTo: settings.replyTo || undefined,
      to,
      subject,
      text: input.body,
      html: input.html,
      attachments: (input.attachments ?? []).map((f) => ({
        filename: f.filename,
        content: f.content,
        contentType: f.contentType,
      })),
    });
    return { ok: true, providerRef: info.messageId };
  } catch (e) {
    const message = redactSecrets(e instanceof Error ? e.message : "SMTP_ERROR");
    const retryable = /ECONN|ETIMEDOUT|EAI_AGAIN|timeout|4\d\d|temporarily/i.test(message);
    return { ok: false, error: message, retryable };
  }
}

export async function verifySmtpConnection(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (transportKind() !== "smtp") return { ok: false, error: "PROVIDER_NOT_CONFIGURED" };
  try {
    await transport().verify();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: redactSecrets(e instanceof Error ? e.message : "SMTP_ERROR") };
  }
}

export async function setSendingEnabled(enabled: boolean, actorId: string) {
  await prisma.emailRuntimeConfig.upsert({
    where: { id: "default" },
    create: { id: "default", sendingEnabled: enabled, updatedById: actorId },
    update: { sendingEnabled: enabled, updatedById: actorId },
  });
}

export { resetRateWindow };
