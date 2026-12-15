import { emailSettings } from "@/lib/services/comm/email/config";

function esc(value: string) {
  return value.replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c
  ));
}

export type MailTemplate = { subject: string; text: string; html: string };

const SHELL = (title: string, body: string) => `<!doctype html>
<html lang="fr"><body style="font-family:sans-serif;color:#1c1917;line-height:1.5">
<p style="font-size:12px;letter-spacing:.08em;color:#57534e">ECOM-SCHOOL</p>
<h1 style="font-size:18px">${esc(title)}</h1>
${body}
<p style="font-size:12px;color:#78716c">Message transactionnel. Merci de ne pas répondre à cette adresse si un autre destinataire est indiqué.</p>
</body></html>`;

function linkBlock(url: string, label: string) {
  const safe = esc(url);
  return `<p><a href="${safe}">${esc(label)}</a></p><p style="font-size:12px;word-break:break-all">${safe}</p>`;
}

/** Modèles intégrés. Un modèle en base du même code reste prioritaire pour le texte. */
export function renderBuiltin(code: string, vars: Record<string, string>): MailTemplate | null {
  const v = (k: string) => vars[k] ?? "";
  const from = emailSettings().fromName;
  switch (code) {
    case "ACCOUNT_INVITE":
      return {
        subject: `Invitation ${from}`,
        text: `Bonjour,\n\nActivez votre compte avec ce lien à usage unique :\n${v("link")}\n\nLe lien expire automatiquement. S'il a déjà été utilisé, il ne fonctionnera plus.`,
        html: SHELL("Activation de compte", `<p>Bonjour,</p>${linkBlock(v("link"), "Activer mon compte")}<p>Ce lien est temporaire et à usage unique.</p>`),
      };
    case "PASSWORD_RESET":
      return {
        subject: "Réinitialisation de mot de passe",
        text: `Bonjour,\n\nLien de réinitialisation, valable 24 heures et à usage unique :\n${v("link")}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
        html: SHELL("Réinitialisation de mot de passe", `<p>Bonjour,</p>${linkBlock(v("link"), "Choisir un nouveau mot de passe")}<p>Le lien expire dans 24 heures et ne peut servir qu'une fois.</p>`),
      };
    case "SCHOOL_CREATED":
      return {
        subject: "Établissement créé",
        text: `L'établissement ${v("school")} a été créé sur ECOM-SCHOOL.`,
        html: SHELL("Établissement créé", `<p>L'établissement <strong>${esc(v("school"))}</strong> est prêt.</p>`),
      };
    case "SUBSCRIPTION":
      return {
        subject: "Abonnement ECOM-SCHOOL",
        text: `${v("body")}`,
        html: SHELL("Abonnement", `<p>${esc(v("body"))}</p>`),
      };
    case "ENROLLMENT":
      return {
        subject: "Inscription enregistrée",
        text: `${v("student")} est inscrit(e) en ${v("classroom")}.`,
        html: SHELL("Inscription", `<p>${esc(v("student"))} est inscrit(e) en ${esc(v("classroom"))}.</p>`),
      };
    case "ABSENCE":
      return {
        subject: "Absence enregistrée",
        text: v("body"),
        html: SHELL("Absence", `<p>${esc(v("body"))}</p>`),
      };
    case "LATENESS":
      return {
        subject: "Retard enregistré",
        text: v("body"),
        html: SHELL("Retard", `<p>${esc(v("body"))}</p>`),
      };
    case "RESULTS_PUBLISHED":
    case "REPORT_CARD":
      return {
        subject: v("subject") || "Résultats publiés",
        text: v("body"),
        html: SHELL(v("subject") || "Résultats publiés", `<p>${esc(v("body"))}</p>`),
      };
    case "PAYMENT":
    case "RECEIPT":
      return {
        subject: `Reçu ${v("receipt")}`,
        text: `Paiement enregistré. Reçu ${v("receipt")} — ${v("amount")} F CFA.`,
        html: SHELL("Paiement enregistré", `<p>Reçu <strong>${esc(v("receipt"))}</strong> — ${esc(v("amount"))} F CFA.</p>`),
      };
    case "UNPAID":
      return {
        subject: "Rappel de paiement",
        text: v("body"),
        html: SHELL("Rappel de paiement", `<p>${esc(v("body"))}</p>`),
      };
    case "ADMIN_MESSAGE":
      return {
        subject: v("subject") || "Message de l'établissement",
        text: v("body"),
        html: SHELL(v("subject") || "Message", `<p>${esc(v("body"))}</p>`),
      };
    case "SMTP_TEST":
      return {
        subject: "Test de messagerie ECOM-SCHOOL",
        text: "Ceci est un message de test. Il ne confirme pas la délivrance en boîte de réception, seulement l'acceptation par le serveur d'envoi.",
        html: SHELL("Test de messagerie", "<p>Message de test. L'acceptation par le serveur d'envoi ne confirme pas l'arrivée en boîte.</p>"),
      };
    default:
      return null;
  }
}

export const TRANSACTIONAL_TEMPLATES = [
  "ACCOUNT_INVITE",
  "PASSWORD_RESET",
  "SCHOOL_CREATED",
  "SUBSCRIPTION",
  "ENROLLMENT",
  "ABSENCE",
  "LATENESS",
  "RESULTS_PUBLISHED",
  "REPORT_CARD",
  "PAYMENT",
  "RECEIPT",
  "UNPAID",
  "ADMIN_MESSAGE",
] as const;
