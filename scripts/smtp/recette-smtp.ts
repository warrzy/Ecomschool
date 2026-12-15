/**
 * Recette SMTP locale : politique, bac à sable, rejet d'en-têtes,
 * pièce jointe, débit, serveur SMTP jetable, idempotence en base.
 * Aucun envoi vers Internet.
 */
import net from "node:net";
import { prisma } from "@/lib/db/prisma";
import { emailPublicStatus } from "@/lib/services/comm/email/config";
import {
  checkAttachment,
  hasHeaderInjection,
  maskAddress,
  normalizeRecipient,
  resetRateWindow,
  sandboxDecision,
  takeRateToken,
} from "@/lib/services/comm/email/policy";
import { sendTransactionalEmail } from "@/lib/services/comm/email/smtp";
import { createDelivery } from "@/lib/services/comm/deliver";

let pass = 0;
let fail = 0;
const check = (label: string, ok: boolean) => {
  if (ok) pass++;
  else fail++;
  console.log(`  ${ok ? "PASS" : "FAIL"} ${label}`);
};

function listen(): Promise<{ port: number; hits: string[]; close: () => void }> {
  const hits: string[] = [];
  const server = net.createServer((socket) => {
    let buf = "";
    socket.write("220 local\r\n");
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      const lines = buf.split("\r\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const cmd = line.toUpperCase();
        if (cmd.startsWith("EHLO") || cmd.startsWith("HELO")) socket.write("250-local\r\n250 OK\r\n");
        else if (cmd.startsWith("MAIL FROM") || cmd.startsWith("RCPT TO")) socket.write("250 OK\r\n");
        else if (cmd === "DATA") socket.write("354 go\r\n");
        else if (line === ".") {
          hits.push("accepted");
          socket.write("250 queued\r\n");
        } else if (cmd === "QUIT") socket.write("221 bye\r\n");
        else if (cmd.startsWith("RSET")) socket.write("250 OK\r\n");
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({ port, hits, close: () => server.close() });
    });
  });
}

async function main() {
  console.log("== Politique ==");
  check("destinataire valide", normalizeRecipient("  Recette@Example.test ") === "recette@example.test");
  check("CRLF rejeté", normalizeRecipient("a@b.test\r\nBcc: x") === null);
  check("en-tête sujet", hasHeaderInjection("ok\nBcc: x") === true);
  check("bac à sable bloque", sandboxDecision("autre@example.test", true, ["recette@example.test"]).allowed === false);
  check("liste autorise", sandboxDecision("recette@example.test", true, ["recette@example.test"]).allowed === true);
  check("pièce jointe chemin", checkAttachment({ filename: "../secret.pdf", contentType: "application/pdf", size: 10 }) === "UNSAFE_NAME");
  check("pièce jointe type", checkAttachment({ filename: "a.exe", contentType: "application/octet-stream", size: 10 }) === "UNSAFE_TYPE");
  check("masque l'adresse", maskAddress("ada@example.test") === "a***@example.test");
  resetRateWindow();
  check("débit 2", takeRateToken(2, 1_000) && takeRateToken(2, 1_000) && !takeRateToken(2, 1_000));
  process.env.SMTP_PASSWORD = "secret-ne-doit-pas-sortir";
  const pub = JSON.stringify(emailPublicStatus());
  check("statut public sans mot de passe", !pub.includes("secret-ne-doit-pas-sortir") && !pub.includes("SMTP_PASSWORD"));

  console.log("== SMTP jetable ==");
  const smtp = await listen();
  process.env.EMAIL_TRANSPORT = "smtp";
  process.env.EMAIL_ENABLED = "1";
  process.env.EMAIL_SANDBOX = "1";
  process.env.EMAIL_SANDBOX_ALLOWLIST = "recette@example.test";
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_SECURE = "0";
  process.env.SMTP_TLS_REJECT_UNAUTHORIZED = "0";
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASSWORD;
  process.env.EMAIL_FROM = "no-reply@localhost";
  process.env.EMAIL_FROM_NAME = "ECOM-SCHOOL";
  process.env.EMAIL_DAILY_QUOTA = "0";
  process.env.EMAIL_RATE_PER_MINUTE = "100";
  resetRateWindow();
  await prisma.emailRuntimeConfig.upsert({
    where: { id: "default" },
    create: { id: "default", sendingEnabled: true },
    update: { sendingEnabled: true },
  });

  const blocked = await sendTransactionalEmail({ to: "autre@example.test", subject: "non", body: "non" });
  check("hors liste non envoyé", !blocked.ok && blocked.error === "SANDBOX_BLOCKED" && smtp.hits.length === 0);

  const sent = await sendTransactionalEmail({
    to: "recette@example.test",
    subject: "Test local",
    body: "Bonjour",
    html: "<p>Bonjour</p>",
  });
  check("accepté par le serveur jetable", sent.ok === true && smtp.hits.length === 1);

  const injected = await sendTransactionalEmail({ to: "recette@example.test", subject: "a\r\nBcc: x", body: "x" });
  check("sujet injecté refusé", !injected.ok && injected.error === "INVALID_HEADER");

  process.env.SMTP_PORT = "1";
  resetRateWindow();
  const down = await sendTransactionalEmail({ to: "recette@example.test", subject: "panne", body: "x" });
  check("panne SMTP retryable", !down.ok && down.retryable === true);
  process.env.SMTP_PORT = String(smtp.port);

  console.log("== Idempotence ==");
  const key = `smtp-recette:${Date.now()}`;
  const first = await createDelivery({
    channel: "EMAIL",
    address: "recette@example.test",
    topic: "TRANSACTIONAL",
    body: "une fois",
    dedupKey: key,
  });
  const second = await createDelivery({
    channel: "EMAIL",
    address: "recette@example.test",
    topic: "TRANSACTIONAL",
    body: "une fois",
    dedupKey: key,
  });
  check("première livraison créée", typeof first === "string");
  check("doublon ignoré", second === null);

  smtp.close();
  await prisma.emailRuntimeConfig.update({ where: { id: "default" }, data: { sendingEnabled: false } });
  console.log(`\n=== SMTP recette : ${pass} PASS, ${fail} FAIL ===`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(() => prisma.$disconnect());
