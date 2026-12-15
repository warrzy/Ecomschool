/**
 * Politique d'envoi transactionnel. Aucune valeur secrète n'entre ici.
 * Les fonctions sont pures pour pouvoir les tester sans serveur SMTP.
 */

const CRLF = /[\r\n]/;
const ALLOWED_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "text/plain"]);
const MAX_ATTACHMENT = 2 * 1024 * 1024;

export function hasHeaderInjection(value: string) {
  return CRLF.test(value);
}

export function normalizeRecipient(raw: string) {
  const to = raw.trim().toLowerCase();
  if (!to || hasHeaderInjection(to) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return null;
  return to;
}

export function sandboxDecision(to: string, sandbox: boolean, allowlist: string[]) {
  if (!sandbox) return { allowed: true as const };
  const ok = allowlist.map((a) => a.toLowerCase()).includes(to);
  return ok ? { allowed: true as const } : { allowed: false as const, error: "SANDBOX_BLOCKED" };
}

export function checkAttachment(file: { filename: string; contentType: string; size: number }) {
  if (!file.filename || /[\\/\0]/.test(file.filename) || file.filename.includes("..")) return "UNSAFE_NAME";
  if (!ALLOWED_TYPES.has(file.contentType)) return "UNSAFE_TYPE";
  if (file.size <= 0 || file.size > MAX_ATTACHMENT) return "TOO_LARGE";
  return null;
}

const hits: number[] = [];

export function resetRateWindow() {
  hits.length = 0;
}

/** Jeton par minute, en mémoire du processus. Complété par le quota journalier en base. */
export function takeRateToken(limit: number, now = Date.now()) {
  if (limit <= 0) return true;
  while (hits.length > 0 && hits[0]! < now - 60_000) hits.shift();
  if (hits.length >= limit) return false;
  hits.push(now);
  return true;
}

export function redactSecrets(text: string) {
  return text
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "postgresql://***")
    .replace(/(password|passwd|secret|authorization)(["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, "$1$2***");
}

export function maskAddress(address: string | null | undefined) {
  if (!address || !address.includes("@")) return "—";
  const [local, domain] = address.split("@");
  return `${(local ?? "").slice(0, 1)}***@${domain}`;
}

/** Un accusé SMTP (250) n'est pas une délivrance en boîte. */
export function deliveryLabel(status: string) {
  if (status === "SENT") return "Accepté par le serveur d'envoi";
  if (status === "QUEUED") return "En attente";
  if (status === "FAILED") return "Échec";
  if (status === "BLOCKED") return "Bloqué (consentement ou bac à sable)";
  if (status === "SKIPPED") return "Ignoré";
  return status;
}
