# Matrice fonctionnelle — ECOM-SCHOOL

Date : 15 décembre 2026 (Europe/Paris). Code : `main` `147a859`.

Ancien état : audit du 14 novembre 2026 (phase 10, `ec62b59`), conservé sur `cursor/audit-global-ecom-school-d898`. « Inchangé » signifie que la reprise n’a pas trouvé de réécriture du parcours.

Déploiement : « Prod » si la route ou le parcours répond en production ; « Préprod » si la route nouvelle répond en préproduction et 404 en production ; « Code » si seul le dépôt `main` est prouvé ; « Non » si absent.

Les recettes CG et RH sont versionnées. Elles n’ont pas été rejouées dans cette reprise. La colonne Test le dit.

| Module | Fonctionnalité | Ancien état | État actuel | Modèle Prisma | Service | Interface | Permission | Test | Déploiement | Travail restant | Priorité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Scolaire | Établissement, année, période | Opérationnelle | Inchangé, opérationnelle | School, AcademicYear | academic | oui | academic.* | recettes historiques | Prod | paramétrage pays | P1 |
| Scolaire | Niveaux, classes, matières | Opérationnelle | Inchangé | Level, Classroom, Subject | academic | oui | classes.* | recettes historiques | Prod | — | P2 |
| Scolaire | Programmes nationaux | Partiel | Inchangé, partiel | Subject | academic | partiel | subjects.* | non | Prod | référentiels officiels | P2 |
| Scolaire | Élèves, matricules | Opérationnelle | Inchangé | Student | students | oui | student.* | recettes historiques | Prod | — | P1 |
| Scolaire | Parents, multi-enfants | Opérationnelle | Inchangé | Guardian | guardians | oui | guardian.* | recettes historiques | Prod | — | P1 |
| Scolaire | Enseignants, affectations | Opérationnelle | Inchangé | Teacher, Assignment | teachers | oui | teacher.* | recettes historiques | Prod | lien optionnel vers Employee | P2 |
| Scolaire | Admissions | Opérationnelle | Inchangé | Admission | admissions | oui | admissions.* | recettes historiques | Prod | inscriptions publiques restent sous validation | P1 |
| Scolaire | Inscriptions, réinscriptions | Opérationnelle | Inchangé | Enrollment | enrollments | oui | enrollment.* | recettes historiques | Prod | revoir `allowMultipleEnrollments` à la recette | P1 |
| Scolaire | Emploi du temps | Opérationnelle | Inchangé | Schedule, Session | schedules | oui | schedules.* | recettes historiques | Prod | — | P1 |
| Scolaire | Absences, retards, justifications | Opérationnelle | Inchangé | Attendance | attendance | oui | attendance.* | recettes historiques | Prod | notification e-mail après SMTP | P1 |
| Scolaire | Notes, moyennes, classements | Opérationnelle | Inchangé | Grade, Assessment | grades | oui | grades.* | recettes historiques | Prod | — | P1 |
| Scolaire | Bulletins PDF | Opérationnelle | Inchangé | ReportCard | reports | oui | results.read | recettes historiques | Prod | — | P1 |
| Scolaire | Délibérations, passage, orientation | Partiel | Inchangé, partiel | Deliberation | results | oui | results.* | partiel | Prod | règles de passage à valider par cycle | P2 |
| Scolaire | Clôture d’année, archivage | Partiel | Inchangé, partiel | AcademicYear | academic | oui | academic.manage | partiel | Prod | la clôture ne doit pas rester non bloquante si des notes manquent | P2 |
| Scolaire | Documents administratifs, vérification | Opérationnelle | Inchangé | Document | documents | oui | documents.* | partiel | Prod (route 200) | — | P2 |
| Scolaire | Maternelle par compétences | Absente | Absente | — | — | — | — | — | Non | modèle de compétences | P3 |
| Scolaire | Séries de lycée | Contournement de nommage | Inchangé | — | — | — | — | — | Non | modèle dédié si le lycée est vendu finement | P3 |
| Portails | Admin école, enseignant, parent, élève | Opérationnels | Inchangés | User, Membership | auth, rbac | oui | portal.* | non rejoués | Prod | recette par profil | P1 |
| Portails | Internationalisation P0 | Absente | Développée (PR #3, #4) | — | i18n | oui | — | non rejoué ici | Impossible à vérifier (SHA inconnu) | confirmer la langue sur le SHA déployé | P2 |
| Finance | Frais, échéanciers, remises | Opérationnelle | Inchangé | Fee, Invoice | finance | oui | finance.* | recettes historiques | Prod | — | P1 |
| Finance | Encaissements, partiels, reçus | Opérationnelle | Inchangé | Payment, Receipt | finance | oui | finance.payments.* | recettes historiques | Prod | — | P1 |
| Finance | Impayés, relances | Opérationnelle | Inchangé | Invoice | finance | oui | finance.read | partiel | Prod | relance e-mail après SMTP | P1 |
| Finance | Annulations, remboursements | Partiel | Inchangé, partiel | Payment | finance | partiel | finance.manage | partiel | Prod | parcours d’annulation à recetter | P2 |
| Finance | Caisse, clôture de session | Opérationnelle | Inchangé ; rôle BURSAR désormais créé | CashSession | treasury | oui | treasury.* | recettes historiques | Prod | — | P1 |
| Finance | Dépenses, trésorerie | Opérationnelle | Inchangé | Expense | treasury | oui | expenses.* | partiel | Prod | — | P2 |
| Finance | Budgets | Absent | Absent | — | — | — | — | — | Non | modèle et écran | P3 |
| Finance | Rapports financiers scolaires | Opérationnels | Inchangés | — | finance | oui | finance.read | partiel | Prod | — | P2 |
| Compta | Plan de démarrage | 10 comptes | 17 comptes, toujours un starter | AccountingAccount | accounting.ts | oui | accounting.manage | recette H12 en CI | Prod pour l’ancien noyau | plan complet validé par un comptable | P1 |
| Compta | Journaux CA BQ MM VE OD | Opérationnels | Inchangés | Journal | accounting | oui | accounting.* | recette H12 en CI | Prod | — | P1 |
| Compta | Écritures manuelles, grand livre, balance | Opérationnels | Inchangés | Entry, EntryLine | accounting | oui | accounting.* | recette H12 en CI | Prod | — | P1 |
| Compta | Génération depuis la scolarité | Bouton manuel | Inchangé, bouton manuel | Entry | accounting | oui | accounting.manage | partiel | Prod | ne pas la présenter comme automatique | P2 |
| Compta | Mode engagement | Absent | Développé | ExerciseMode | engagement.ts, closing.ts | oui | accounting.manage | recettes CG non rejouées | Préprod | recette puis déploiement | P1 |
| Compta | Tiers, balance âgée | Absent | Développé | AccountingThirdParty | thirdparty.ts | oui | accounting.read | recettes CG non rejouées | Préprod | recette | P1 |
| Compta | Lettrage | Absent | Partiel | AccountingAllocation | accounting | partiel | accounting.manage | recettes CG non rejouées | Préprod | lettrage complet | P2 |
| Compta | États bilan et résultat | Absent | Développé, mapping à valider | — | statements.ts | oui | accounting.read | recettes CG non rejouées | Préprod | validation comptable, pas de label « conforme » | P1 |
| Compta | Flux de trésorerie | Absent | Absent | — | — | — | — | — | Non | état séparé | P2 |
| Compta | Immobilisations, amortissements | Absent | Développé | AccountingAsset, AssetSchedule | assets.ts | oui | accounting.manage | recettes CG non rejouées | Préprod | recette | P2 |
| Compta | Rapprochement bancaire | Absent | Développé | BankStatement, BankStatementLine | reconciliation.ts | oui | accounting.manage | recettes CG non rejouées | Préprod | recette | P2 |
| Compta | Clôture, à-nouveaux | Absent | Développé | Exercise | closing.ts | oui | accounting.manage | recettes CG non rejouées | Préprod | recette sur base jetable | P1 |
| Compta | Provisions | Absent | Absent | — | — | — | — | — | Non | modèle | P3 |
| Compta | Exports comptables | Partiel | CSV des états + Excel existant | — | statements, excel | oui | accounting.export | non rejoué | Préprod pour les états | override unzipper avant d’élargir Excel | P1 |
| RH | Dossier personnel | Absent | Développé | Employee | hr/employees.ts | oui `/app/rh` | hr.read, hr.manage | recettes RH non rejouées | Préprod | recette, puis déploiement | P1 |
| RH | Contrats, avenants, sortie | Absent | Développé | EmployeeContract | hr/employees.ts | oui | hr.manage | recettes RH non rejouées | Préprod | renouvellement explicite | P1 |
| RH | Documents du dossier | Absent | Développé | EmployeeDocument | hr/employees.ts | oui | hr.manage | non rejoué | Préprod | — | P2 |
| RH | Congés et soldes | Absent | Développé | LeaveRequest, LeaveBalance, LeaveRule | hr/leaves.ts | oui | hr.manage | recettes RH non rejouées | Préprod | — | P1 |
| RH | Présences journalières | Absent | Développé | StaffAttendance | hr/leaves.ts | oui | hr.manage | non rejoué | Préprod | pas une pointeuse | P2 |
| RH | Recrutement, évaluations, organigramme | Absent | Absent | — | — | — | — | — | Non | lots ultérieurs | P3 |
| RH | Alerte fin de contrat | Absent | Non prouvée | EmployeeContract | — | — | — | — | Non | job + notification | P2 |
| Paie | Composants et formules | Absent | Développé | SalaryComponent | hr/payroll.ts | oui `/app/rh/paie` | payroll.manage | recettes RH non rejouées | Préprod | — | P1 |
| Paie | Barèmes CNSS / IUTS | Absent | Absents, `isRegulatory` ignoré | SalaryComponent | hr/payroll.ts | — | — | — | Non | validation réglementaire avant activation | P1 |
| Paie | Campagne, validation, rectification | Absent | Développé | PayrollRun, Payslip | hr/payroll.ts | oui | payroll.manage | recettes RH non rejouées | Préprod | recette confidentialité | P1 |
| Paie | Avances plafonnées | Absent | Développé | Advance, AdvanceRecovery | hr/payroll.ts | oui | payroll.manage | non rejoué | Préprod | — | P2 |
| Paie | Bulletin figé | Absent | Développé | Payslip | hr/payroll.ts | oui | payroll.read | non rejoué | Préprod | confirmer le PDF en recette | P1 |
| Paie | Écriture comptable | Absent | Développé | Entry | payrollPosting.ts | oui | payroll.manage + accounting | non rejoué | Préprod | comptes 66/422/431 à valider | P1 |
| Paie | Virement des salaires | Absent | Absent | — | — | — | — | — | Non | hors connecteur bancaire | P3 |
| Université | Faculté, LMD, UE, crédits, stages, diplômes | Absent | Absent | — | — | — | — | — | Non | produit séparé | P3 |
| SaaS | Multi-écoles, super admin | Opérationnel | Inchangé | School | platform | oui `/platform` | PLATFORM_OWNER | partiel | Prod | — | P1 |
| SaaS | Offres, essai, suspension, quotas | Opérationnel | Inchangé | Subscription | platform | oui | platform | partiel | Prod | — | P1 |
| SaaS | Modules activables | Opérationnel | Inchangé | SchoolModule | platform/modules.ts | oui | platform | partiel | Prod | — | P2 |
| SaaS | Audit, assistance ≤ 72 h | Opérationnel | Inchangé | AuditLog | platform | oui | platform | partiel | Prod | — | P1 |
| SaaS | Supervision, jobs, sauvegardes | Versionné | Inchangé dans le dépôt | Job | monitor, backup | oui `/platform/monitoring` | platform | 39/39 scripts | VPS non lu | relevé SSH | P1 |
| SaaS | Restauration testée sur la base témoin | Versionnée | Non vérifiée sur le serveur | — | restore-verify | — | — | script vert en local, exécution VPS inconnue | Impossible à vérifier | commande manuelle | P1 |
| Paiements | Saisie manuelle OM / Moov | Opérationnelle | Inchangé | Payment | finance | oui | finance.payments | partiel | Prod | — | P1 |
| Paiements | PayDunya | Code sandbox | Inchangé, LIVE coupé | PaymentIntent | payments | oui | finance | non | Désactivé en LIVE | contrats et GO | P2 |
| Paiements | SoftPay | Absent | Absent (`paydunya.ts` ne l’implémente pas) | — | — | — | — | — | Non | ne pas l’annoncer | P3 |
| Paiements | Webhooks, rapprochement des transactions | Partiel | Inchangé | PaymentIntent | payments | partiel | — | non | Désactivé en LIVE | — | P2 |
| Comms | Notification interne | Opérationnelle | Inchangé | Notification | notifications | oui | notifications.read | partiel | Prod | — | P1 |
| Comms | File, déduplication, retry | Opérationnelle | Inchangé | Job, MessageDelivery | comm/queue, deliver | supervision | platform | partiel | Code | brancher SMTP dessus | P1 |
| Comms | Préférences, consentements | Opérationnels | Inchangé | UserCommPreference, GuardianCommConsent | comm | oui | — | non | Prod | vérifier que `preferences.read` est bien exigée | P2 |
| Comms | E-mail | Webhook HTTP | Inchangé, toujours pas SMTP | MessageDelivery | comm/providers.ts | non | — | non | Non configuré de façon prouvée | plan B | P1 |
| Comms | SMS, WhatsApp | Connecteurs | Inchangés, dry-run / non configurés | MessageDelivery | comm/providers.ts | non | — | non | Désactivés | GO séparé | P3 |
| Comms | MailerLite | Absent | Absent | — | — | — | — | — | Non | canal marketing séparé, sans données élèves | P3 |
| Mobile | API `/api/v1`, jetons, hors ligne | Absent | Absent du code ; stratégie en PR #5 | — | — | — | — | — | Non | après le pilote | P2 |
| Mobile | Applications Parents, Pro, Élèves | Absentes | Absentes | — | — | — | — | — | Non | après l’API | P3 |
| Qualité | CI typecheck, lint, build | Absente | Présente, rouge | — | — | — | — | job `check` en échec | — | plan A | P1 |
| Qualité | CI migrations base neuve | Absente | Verte | — | — | — | — | job migrations vert | — | — | P1 |
| Qualité | CI recette métier | Absente | Seulement H12 | — | — | — | — | CG et RH hors job | — | ajouter les recettes sur base jetable | P1 |
| Qualité | E2E Playwright | Dépendance seule | Inchangé, aucun job | — | — | — | — | non | — | après stabilisation CI | P2 |
| Sécurité | Dépendances high / critical | Non auditées en CI | 1 critique, 5 hautes, 7 modérées | — | — | — | — | `npm audit` échoue | — | overrides, sans `--force` | P1 |
| Sécurité | Isolation tenant | Présente | Inchangée dans le principe | SchoolMembership | rbac | oui | par permission | pas de job CI dédié | Prod | tests inter-écoles | P1 |
