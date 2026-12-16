# Nawba · Évaluation après corrections

18 novembre 2026 · Copie de travail locale issue de `821ce61`

**Décision.** Je recommande un pilote dans une agence, en parallèle du registre RH existant. Les quatre défauts prioritaires de la première évaluation ont été corrigés. Le rapprochement sur un mois fictif aboutit aux mêmes jours de congé, de présence et d’absence dans les vues contrôlées. Le passage à la paie officielle demande encore un rapprochement sur des dossiers réels et une validation métier des règles applicables.

## Clôture de mars sur un salarié

J’ai exécuté la version initiale, conservé la même base PostgreSQL 16 de test, puis rejoué les lectures avec la version corrigée. Le calendrier comprend 31 jours, dont 22 planifiés. Le jeu de pointages contient 19 journées complètes, dont une avec deux heures supplémentaires, et une journée avec une entrée seule. Le salarié a un congé payé approuvé le 9 mars, une absence le 10 et une sortie manquante le 11. Les journées complètes vont de 8 h à 17 h, avec une pause de 12 h à 13 h, heure d’Alger. Le 12 mars, la sortie a lieu à 19 h. Les 9 autres jours sont des repos.

| Contrôle | Avant | Après | Attendu |
| --- | ---: | ---: | ---: |
| Jours de congé identifiés dans le rapport | 0 | 1 | 1 |
| Absences classées `absent` | 2 | 1 | 1 |
| Sorties manquantes | 1 | 1 | 1 |
| Journées signalées à la paie pour vérification | 1 | 2 | 2 |
| Jours débités du solde de congé | 1 | 1 | 1 |
| Heures travaillées calculables | 154 | 154 | 154 |
| Minutes supplémentaires approuvées transmises à la paie | 120 | 120 | 120 |

Le CSV et l’espace salarié indiquent désormais `on_leave` pour le 9 mars. La paie présente le congé et signale les deux autres journées au responsable. Celui-ci conserve la décision sur la retenue. Le calcul mensuel charge le planning, les événements et les congés approuvés, y compris pour les jours sans session enregistrée. Il exclut les postes encore en cours et les jours futurs du compteur d’anomalies. Un pointage effectué pendant un congé reste visible pour examen. [Calcul par période](../apps/api/src/attendance/attendance-period.ts) · [Présences](../apps/api/src/attendance/attendance.service.ts) · [Paie](../apps/api/src/payroll/payroll.controller.ts)

**Contrôle des montants.** J’ai saisi 51 999 DA de base, 1 000 DA de prime, 1 000 DA de retenue et 250 DA d’avance. Les deux heures supplémentaires à 50 % ajoutent 900 DA. Le brut obtenu est de 52 899 DA. La fiche approuvée, enregistrée comme payée puis relue depuis le compte salarié affiche un net de **42 592,99 DA**. Ces valeurs documentent le comportement du logiciel sur ce dossier fictif. [Calcul de paie](../apps/api/src/payroll/calculation.ts)

## Décisions de congé et pointages hors ligne

| Situation vérifiée | Résultat |
| --- | --- |
| Deux validations simultanées de la même demande dans PostgreSQL | Une décision acceptée et une refusée. Le débit a lieu une seule fois. |
| Deux demandes distinctes se disputent le dernier jour de solde | Une seule aboutit. Le solde utilisé final est de 2 jours pour 2 jours acquis, en incluant le premier test. |
| Changement de compte après une entrée et une sortie pendant la même coupure | Dans Edge en format mobile, le deuxième salarié ne voit aucun des deux pointages. Au retour du titulaire, les deux événements sont enregistrés une fois chacun sur son dossier. Le serveur vérifie aussi l’identité portée par l’envoi. |
| Réponse perdue ou délai de synchronisation dépassé | Une nouvelle soumission du même événement accepté rend le même identifiant. Un pointage refusé après plus de 12 heures reste visible avec son heure pour régularisation. |
| Ancienne file sans identité enregistrée | L’application conserve les entrées et signale qu’un rapprochement manuel est nécessaire. L’identité de leur auteur ne peut pas être déduite de ces données. |

L’approbation conditionne la décision et le débit dans la même transaction. Le pointage hors ligne conserve séparément chaque événement avec l’identité de son titulaire et attend un accusé de réception correspondant. Les libellés sont disponibles en arabe, français et anglais. [Décision de congé](../apps/api/src/leave/leave.service.ts) · [File hors ligne](../apps/web/lib/offline/queue.ts) · [Affichage des rejets](../apps/web/components/offline-sync.tsx)

Le graphique de présence a également été corrigé. Dans la première évaluation, les catégories totalisaient 9 pour 7 salariés, car un salarié en retard était également inclus dans la part des présents. Chaque salarié contribue désormais à une seule part du graphique. Les congés approuvés sont retirés de l’effectif attendu pour le taux de présence. [Tableau de bord](../apps/web/app/(app)/dashboard/page.tsx)

## Vérifications techniques

- Les 8 migrations s’appliquent sur une base PostgreSQL 16 vierge. L’installation à partir du fichier de verrouillage et la compilation de production aboutissent sous Node 24.
- Le contrôle TypeScript passe. Les **284 tests** réussissent, avec 244 tests API, 30 tests web et 10 tests d’intégration. Les nouveaux cas couvrent notamment le congé sans pointage, la présence réelle pendant un congé, les postes de nuit encore en cours, le solde modifié entre deux décisions et la conservation des événements hors ligne. [Tests de présence](../apps/api/src/attendance/attendance.service.spec.ts) · [Tests de congés](../apps/api/src/leave/leave.service.spec.ts) · [Tests hors ligne](../apps/web/lib/offline/queue.spec.ts)
- Le service local a été relancé avec la version corrigée. La sonde de disponibilité confirme la connexion à PostgreSQL et la page de connexion répond en HTTP 200.
- Le parcours navigateur couvre la création d’une fiche, son approbation, le téléchargement du CSV de paiements et sa consultation par le salarié. Les 61 contrôles du dépôt couvrent les rôles administrateur, salarié et anonyme. L’interface de paie a également été vérifiée à 390 px en français et en arabe. [Vérification des routes](../scripts/verify-ui-routes.mjs)

## Conditions de passage en exploitation

| Point ouvert | Décision à prendre |
| --- | --- |
| **Périmètre de paie** | La version accepte les mois de 2026 et les salariés à temps plein embauchés au plus tard le premier jour du mois. Pour une date hors de l’année prise en charge, l’écran revient à décembre 2026. Faire valider le traitement des entrées en cours de mois, les rubriques et les règles de la prochaine année. [Contrat de paie](../packages/shared/src/schemas/payroll.ts) · [Écran mensuel](../apps/web/app/(app)/payroll/page.tsx) |
| **Configuration du pilote** | Créer les types de congés de l’agence. Une installation de démonstration vierge n’en fournit aucun et le bouton salarié est désactivé jusqu’à leur configuration par l’API. [Formulaire](../apps/web/app/(app)/me/leave-request-form.tsx) · [Configuration des types](../apps/api/src/leave/leave.controller.ts) |
| **Dépendances** | L’audit initial `npm audit --omit=dev` a signalé 8 paquets, dont 7 de sévérité élevée et 1 modérée, dépendances indirectes comprises. Les versions verrouillées sont celles de cet audit. Qualifier les composants exposés et tester leurs mises à jour avant ouverture publique. [Fichier de verrouillage](../package-lock.json) · [Lecture du rapport npm](https://docs.npmjs.com/cli/v11/commands/npm-audit/) |
| **Exploitation et réception RH** | Comparer dans une agence les heures, les congés et le net de chaque fiche à une clôture validée. Faire examiner chaque écart par les RH. La charge à l’effectif réel, la caméra physique, la restauration sur l’hébergement cible et la validation réglementaire restent à vérifier. [Checklist de production](PRODUCTION_CHECKLIST.md) |

