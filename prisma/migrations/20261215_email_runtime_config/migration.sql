-- Interrupteur d'envoi. Les secrets SMTP ne sont pas stockés ici.
CREATE TABLE "EmailRuntimeConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "sendingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedById" TEXT,
    CONSTRAINT "EmailRuntimeConfig_pkey" PRIMARY KEY ("id")
);

INSERT INTO "EmailRuntimeConfig" ("id", "sendingEnabled", "updatedAt")
VALUES ('default', false, CURRENT_TIMESTAMP);
