# Contribuer à Nawba

Une correction de traduction ou une règle de paie sourcée vaut autant que du
code. Les échanges se font en arabe, en français ou en anglais, selon le
[code de conduite](CODE_OF_CONDUCT.md). Une faille se signale en privé :
[SECURITY.md](SECURITY.md).

## Installer

Il faut Node.js 24 et PostgreSQL 16.

```bash
git clone https://github.com/melianiimad10-dotcom/nawba.git
cd nawba
npm ci
cp .env.example .env         # puis remplir DATABASE_URL et les mots de passe
npm run rotate:jwt           # génère JWT_SECRET
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed          # données fictives
npm run dev
```

Pour utiliser Nawba sans le modifier, suivez plutôt
[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

## Vérifier avant de proposer

```bash
npm run typecheck
npm test
npm run test:web
npm run build
```

GitHub relance ces commandes sur chaque proposition. Ajoutez un test qui échoue
sans votre correction. Après un changement de dépendances, lancez aussi
`node scripts/list-licenses.mjs` et mettez à jour
[docs/LICENCES.md](docs/LICENCES.md).

## Proposer

1. Créez une branche, avec un seul sujet par proposition.
2. Expliquez pourquoi le changement est utile, pas seulement ce qu'il fait.
3. Pour l'interface, vérifiez l'arabe (droite à gauche) et une largeur de 375 px.
4. Ne modifiez jamais une migration déjà publiée : ajoutez-en une nouvelle.

Votre contribution est publiée sous la [licence MIT](LICENSE) du projet. Vous en
gardez les droits d'auteur.

## Améliorer une traduction

Les textes communs sont dans `apps/web/lib/i18n/messages/`, avec un groupe de
fichiers par langue (`ar.*`, `fr.*`, `en.*`). Certaines pages ont leur propre
fichier `copy.ts`, par exemple `apps/web/app/(app)/payroll/copy.ts`.

- Modifiez la valeur, jamais la clé, et gardez les parties entre accolades
  comme `{count}`.
- Une nouvelle clé doit exister dans les trois langues. `npm run typecheck`
  signale celle qui manque dans les messages communs.
- L'arabe est l'arabe standard moderne.

Pour ajouter une langue, déclarez-la dans `apps/web/lib/i18n/locales.ts`, créez
ses fichiers et ajoutez-la dans `messages/index.ts`. Le contrôle des types
indique ensuite ce qui reste à traduire.

## Proposer un changement de règle de paie

Les taux et les barèmes ne sont pas dans le code. Ils sont dans
`packages/shared/src/payroll/rules/*.json`, un fichier par période. Un comptable
peut donc les relire sans savoir programmer. Le format est décrit dans
[docs/PAYROLL_RULES.md](docs/PAYROLL_RULES.md).

1. Ouvrez un ticket « Règle de paie » avec le texte officiel et sa date d'effet.
2. **La loi change :** ajoutez un nouveau fichier avec son `effectiveFrom`, puis
   inscrivez-le dans `packages/shared/src/payroll/rules.ts`. Ne modifiez pas
   l'ancien : les fiches déjà établies doivent rester vérifiables.
3. **Un fichier contient une erreur :** décrivez-la dans le ticket avant de le
   corriger, car des fiches ont pu être calculées avec.
4. Remplissez `source` et `url` pour chaque valeur. Sans texte officiel, mettez
   `"status": "to_confirm"`, jamais `"verified"`.
5. Les montants sont des centimes entiers et les taux des points de base :
   `900` signifie 9 %.
6. Ajoutez un test avec un cas calculé à la main ou tiré d'un document officiel.

Une règle de paie n'est acceptée qu'après relecture par une deuxième personne,
qui ouvre elle-même la source.
