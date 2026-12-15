import Link from "next/link";
import { requirePlatformPermission } from "@/lib/permissions/guard";
import { prisma } from "@/lib/db/prisma";
import { emailPublicStatus } from "@/lib/services/comm/email/config";
import { deliveryLabel, maskAddress } from "@/lib/services/comm/email/policy";
import { TRANSACTIONAL_TEMPLATES } from "@/lib/services/comm/email/templates";
import { sendTestEmailAction, testSmtpConnectionAction, toggleMessagingAction } from "./actions";

export const instant = false;

export default async function MessagingPage() {
  await requirePlatformPermission("platform.monitoring.read");
  const status = emailPublicStatus();
  const runtime = await prisma.emailRuntimeConfig.findUnique({ where: { id: "default" } });
  const [queued, accepted, failed, blocked, pendingJobs, deadJobs] = await Promise.all([
    prisma.messageDelivery.count({ where: { channel: "EMAIL", status: "QUEUED" } }),
    prisma.messageDelivery.count({ where: { channel: "EMAIL", status: "SENT" } }),
    prisma.messageDelivery.count({ where: { channel: "EMAIL", status: "FAILED" } }),
    prisma.messageDelivery.count({ where: { channel: "EMAIL", status: "BLOCKED" } }),
    prisma.job.count({ where: { type: { in: ["delivery.send", "delivery.password_reset", "delivery.account_invite"] }, status: { in: ["PENDING", "FAILED"] } } }),
    prisma.job.count({ where: { type: { in: ["delivery.send", "delivery.password_reset", "delivery.account_invite"] }, status: "DEAD" } }),
  ]);
  const history = await prisma.messageDelivery.findMany({
    where: { channel: "EMAIL" },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: { id: true, address: true, status: true, attempts: true, lastError: true, providerRef: true, sentAt: true, createdAt: true },
  });
  const audit = await prisma.auditLog.findMany({
    where: { action: { startsWith: "messaging." } },
    orderBy: { createdAt: "desc" },
    take: 15,
    select: { createdAt: true, action: true },
  });
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sentToday = await prisma.messageDelivery.count({
    where: { channel: "EMAIL", status: "SENT", sentAt: { gte: today } },
  });
  const card = "rounded-2xl border border-zinc-200 bg-white p-6 shadow-soft";
  const sending = status.enabledByEnv && runtime?.sendingEnabled === true;

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="text-sm text-zinc-500">
          <Link href="/platform" className="hover:underline">Plateforme</Link> / Messagerie
        </div>
        <h1 className="mt-1 text-xl font-display font-bold tracking-tight text-ink">Messagerie transactionnelle</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Un message « accepté » a reçu un accusé du serveur d&apos;envoi. Cela ne prouve pas qu&apos;il est arrivé dans la boîte du destinataire.
          Le mot de passe SMTP n&apos;est pas affiché.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Fournisseur", status.transport === "none" ? "Aucun" : status.transport.toUpperCase()],
          ["Envoi", sending ? "Actif" : "Inactif"],
          ["Bac à sable", status.sandbox ? `Oui (${status.allowlistCount} adresse(s))` : "Non"],
          ["Quota du jour", `${sentToday} / ${status.dailyQuota <= 0 ? "∞" : status.dailyQuota}`],
        ].map(([k, v]) => (
          <div key={k} className={card}>
            <div className="text-xs uppercase text-zinc-500">{k}</div>
            <div className="mt-1 text-lg font-semibold text-zinc-900">{v}</div>
          </div>
        ))}
      </div>

      <div className={card}>
        <h2 className="text-sm font-medium text-zinc-900">Configuration</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-zinc-500">Expéditeur</dt><dd>{status.fromAddress ?? "—"}</dd></div>
          <div><dt className="text-zinc-500">Nom</dt><dd>{status.fromName}</dd></div>
          <div><dt className="text-zinc-500">Reply-To</dt><dd>{status.replyTo ?? "—"}</dd></div>
          <div><dt className="text-zinc-500">Serveur</dt><dd>{status.hostConfigured ? `configuré, port ${status.port}${status.secure ? ", TLS" : ""}` : "non configuré"}</dd></div>
          <div><dt className="text-zinc-500">Compte</dt><dd>{status.userConfigured ? "présent" : "absent"}</dd></div>
          <div><dt className="text-zinc-500">Environnement</dt><dd>{status.enabledByEnv ? "EMAIL_ENABLED=1" : "envois coupés par l'environnement"}</dd></div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={toggleMessagingAction}>
            <input type="hidden" name="enabled" value={runtime?.sendingEnabled ? "0" : "1"} />
            <button className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm hover:bg-mist">
              {runtime?.sendingEnabled ? "Désactiver l'envoi" : "Activer l'envoi"}
            </button>
          </form>
          <form action={testSmtpConnectionAction}>
            <button className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm hover:bg-mist">Tester la connexion</button>
          </form>
        </div>
        <form action={sendTestEmailAction} className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-sm text-zinc-600" htmlFor="to">Envoi de test (liste autorisée uniquement)</label>
          <input id="to" name="to" type="email" required className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm" />
          <button className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white">Envoyer</button>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["En attente", queued],
          ["Acceptés SMTP", accepted],
          ["Échecs", failed],
          ["Bloqués", blocked],
          ["Jobs à reprendre", pendingJobs],
          ["Jobs abandonnés", deadJobs],
        ].map(([k, v]) => (
          <div key={String(k)} className={card}>
            <div className="text-xs uppercase text-zinc-500">{k}</div>
            <div className="mt-1 text-xl font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <div className={card}>
        <h2 className="mb-3 text-sm font-medium">Historique</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase text-zinc-500">
                <th className="py-2">Date</th><th>Destinataire</th><th>Statut</th><th>Essais</th><th>Référence</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.id} className="border-t border-zinc-100">
                  <td className="py-2">{row.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>{maskAddress(row.address)}</td>
                  <td>{deliveryLabel(row.status)}{row.lastError ? ` (${row.lastError})` : ""}</td>
                  <td>{row.attempts}</td>
                  <td className="max-w-[12rem] truncate">{row.providerRef ?? "—"}</td>
                </tr>
              ))}
              {history.length === 0 ? <tr><td className="py-3 text-zinc-500" colSpan={5}>Aucun envoi.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h2 className="text-sm font-medium">Modèles</h2>
          <ul className="mt-2 columns-2 text-sm text-zinc-700">
            {TRANSACTIONAL_TEMPLATES.map((code) => <li key={code}>{code}</li>)}
          </ul>
        </div>
        <div className={card}>
          <h2 className="text-sm font-medium">Journal</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {audit.map((a) => (
              <li key={a.createdAt.toISOString() + a.action}>{a.createdAt.toISOString().slice(0, 16).replace("T", " ")} — {a.action}</li>
            ))}
            {audit.length === 0 ? <li className="text-zinc-500">Aucune action de messagerie.</li> : null}
          </ul>
        </div>
      </div>
    </div>
  );
}
