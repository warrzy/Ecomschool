/**
 * Lecture de la configuration e-mail. Le mot de passe SMTP n'est jamais renvoyé.
 * Il est lu uniquement par le transport, au moment de l'envoi.
 */

export type EmailTransportKind = "smtp" | "http" | "none";

export function emailSettings() {
  const allowlist = (process.env.EMAIL_SANDBOX_ALLOWLIST ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const port = Number(process.env.SMTP_PORT ?? (process.env.SMTP_SECURE === "1" ? 465 : 587));
  return {
    enabledByEnv: process.env.EMAIL_ENABLED === "1",
    sandbox: process.env.EMAIL_SANDBOX !== "0",
    host: process.env.SMTP_HOST?.trim() ?? "",
    port: Number.isFinite(port) ? port : 587,
    secure: process.env.SMTP_SECURE === "1" || process.env.SMTP_PORT === "465",
    userConfigured: Boolean(process.env.SMTP_USER),
    from: process.env.EMAIL_FROM?.trim() ?? "",
    fromName: process.env.EMAIL_FROM_NAME?.trim() || "ECOM-SCHOOL",
    replyTo: process.env.EMAIL_REPLY_TO?.trim() ?? "",
    allowlist,
    dailyQuota: Number(process.env.EMAIL_DAILY_QUOTA ?? 200),
    ratePerMinute: Number(process.env.EMAIL_RATE_PER_MINUTE ?? 30),
  };
}

export function transportKind(): EmailTransportKind {
  const forced = process.env.EMAIL_TRANSPORT;
  const smtp = Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM);
  const http = Boolean(process.env.EMAIL_PROVIDER_URL);
  if (forced === "smtp") return smtp ? "smtp" : "none";
  if (forced === "http") return http ? "http" : "none";
  if (smtp) return "smtp";
  if (http) return "http";
  return "none";
}

/** Vue affichable dans le navigateur. Aucun secret. */
export function emailPublicStatus() {
  const s = emailSettings();
  return {
    transport: transportKind(),
    enabledByEnv: s.enabledByEnv,
    sandbox: s.sandbox,
    hostConfigured: Boolean(s.host),
    port: s.host ? s.port : null,
    secure: s.host ? s.secure : null,
    userConfigured: s.userConfigured,
    fromAddress: s.from || null,
    fromName: s.fromName,
    replyTo: s.replyTo || null,
    allowlistCount: s.allowlist.length,
    dailyQuota: s.dailyQuota,
    ratePerMinute: s.ratePerMinute,
  };
}
