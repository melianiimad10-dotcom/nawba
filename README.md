# Nawba

> Cette édition est destinée à une installation neuve. La migration 0011 énumère explicitement les colonnes des événements. Pour mettre à jour une base existante, conservez les fichiers des migrations déjà appliquées.

**Pointage, plannings, congés et paie. Un logiciel libre que le salarié et
l'employeur peuvent vérifier chacun de son côté.**

[Essayer](https://nawba.wasmer.app/login) ·
[Documentation](docs/README.md) ·
[Contribuer](CONTRIBUTING.md) ·
[Licence MIT](LICENSE)

> *English:* Nawba is free workforce-management software (attendance, shifts,
> leave, payroll) in Arabic, French and English. Attendance is tamper-evident,
> payslips explain their own arithmetic, and everything runs on one old PC.

## Pourquoi Nawba

Dans un logiciel de pointage classique, la personne qui administre la base peut
changer une heure, et le salarié n'a que sa parole. Nawba répond par trois idées :

| Idée | Ce que cela change | Détails |
| --- | --- | --- |
| **Preuve de pointage** | Chaque pointage scelle le précédent par une empreinte SHA-256. Le salarié garde un reçu signé, vérifiable sans faire confiance au serveur. | [ATTENDANCE_LEDGER.md](docs/ATTENDANCE_LEDGER.md) |
| **Paie ouverte** | Les règles (IRG, CNAS, SNMG) sont dans un fichier lisible. Chaque ligne de la fiche montre son calcul, et le navigateur peut le refaire. | [PAYROLL_RULES.md](docs/PAYROLL_RULES.md) |
| **Nawba en boîte** | Toute l'application tourne sur un PC de l'entreprise, sur le réseau local, sans abonnement. | [SELF_HOSTING.md](docs/SELF_HOSTING.md) |

## Fonctionnalités

La liste complète, fonction par fonction, avec le mode d’emploi et les limites :
[docs/FONCTIONNALITES.md](docs/FONCTIONNALITES.md). La même aide est dans l’application,
page « Guide ».

- Pointage par QR signé à usage unique, NFC, web ou saisie du responsable ;
  file d'attente hors ligne sans doublons.
- Horaires de jour et de nuit, retards, pauses, départs anticipés, sorties
  manquantes.
- Corrections, congés et heures supplémentaires avec demande et validation.
  Le pointage d'origine n'est jamais modifié.
- Paie mensuelle : temps plein ou partiel, entrée en cours de mois, historique
  complet des versions, impression, export CSV.
- Centre de contrôle plein écran : carte des agences, pointages et état du
  registre en direct.
- Caméras en direct, sans son ni enregistrement. Chaque visionnage est inscrit
  dans un registre que les salariés peuvent lire.
- Téléphones témoins : une réécriture complète du registre se voit. Alertes
  expliquées sur les pointages douteux. Journée rejouée sur la carte.
- Partage équitable des nuits, échanges de postes entre collègues, simulation
  d’absences et jours fériés.
- Double vérification, appareils connectés, registre des accès au dossier, copie
  de ses propres données, sauvegarde chiffrée quotidienne.
- Plusieurs agences, six rôles, données cloisonnées par entreprise.
- Arabe (droite à gauche), français et anglais ; application installable.

## Démarrer

### Avec Docker

```bash
./nawba.sh start --demo      # Linux, macOS
.\nawba.ps1 start --demo     # Windows PowerShell
```

La commande crée les secrets, construit les images, démarre les services et
affiche l'adresse à ouvrir. La première fois, il faut Internet et plusieurs
minutes ; ensuite, Nawba fonctionne sans connexion. Si Windows bloque le script :
`powershell -ExecutionPolicy Bypass -File .\nawba.ps1 start --demo`. Sans `--demo`, Nawba démarre vide avec un premier
compte administrateur. Sauvegarde, restauration et mise à jour :
[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

### Pour développer

Il faut Node.js 24 et PostgreSQL 16.

```bash
npm ci
cp .env.example .env         # puis renseigner DATABASE_URL et les mots de passe
npm run rotate:jwt           # génère JWT_SECRET
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed          # données fictives, refusé en production
npm run dev
```

L'interface répond sur `http://localhost:3000`, l'API sur
`http://localhost:3001/api`. Comptes de démonstration :
[docs/DEMO_ACCOUNTS.md](docs/DEMO_ACCOUNTS.md).

## Vérifier soi-même

```bash
npm run typecheck
npm test                     # API
npm run test:web             # interface
npm run test:integration     # vraie base PostgreSQL de démonstration
npm run build
```

Vérifier un reçu de pointage sans se connecter à Nawba :

```bash
node scripts/verify-receipt.mjs recu.json
```

Le vérificateur hors connexion est produit automatiquement avant le démarrage en développement et la compilation web. Pour le générer seul, exécutez `node apps/web/receipt/build.cjs` puis ouvrez `apps/web/public/verify-receipt.html`. Le fichier réunit les scripts et les styles locaux et ne demande aucun accès réseau.

## Architecture

```text
apps/api          API NestJS : authentification, droits, règles métier
apps/web          Interface Next.js : trois langues, PWA
packages/shared   Schémas Zod, moteur de paie et règles, partagés par les deux
prisma            Schéma PostgreSQL et migrations
docker            Images et configuration de « Nawba en boîte »
scripts           Vérification, démonstration, exploitation
docs              Documentation
```

L'empreinte des pointages est écrite par un déclencheur PostgreSQL : aucun
module ne peut enregistrer un pointage en l'oubliant. Le moteur de paie est une
fonction pure, exécutée à l'identique par le serveur et par le navigateur.

## Limites connues

- La preuve montre qu'un pointage n'a pas été modifié après coup. Elle ne dit
  pas si la personne était réellement présente.
- Les règles de paie doivent être relues par un comptable avant un usage réel.
  Nawba avertit quand une période n'est pas encore couverte par des règles
  relues.
- Un usage avec de vraies données personnelles demande une vérification de
  conformité à la loi algérienne 18-07.

## Contribuer

Une règle de paie à corriger, une traduction à améliorer, un bogue : voir
[CONTRIBUTING.md](CONTRIBUTING.md). Une faille se signale en privé, comme
indiqué dans [SECURITY.md](SECURITY.md).

## Auteurs et licence

Développement : équipe Nawba. Code sous licence [MIT](LICENSE). Licences des
composants utilisés : [docs/LICENCES.md](docs/LICENCES.md).
