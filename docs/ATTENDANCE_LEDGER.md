# Preuve de pointage

Un salarié et son employeur peuvent se disputer sur une heure d'arrivée. Dans un
logiciel classique, celui qui administre la base de données a le dernier mot.
Avec Nawba, une modification faite après coup laisse une trace que chacun peut
constater seul, y compris sans faire confiance au serveur.

## Le principe

1. **Un registre chaîné.** Chaque pointage ajoute une entrée dans
   `attendance_ledger`. Son empreinte SHA-256 couvre le contenu du pointage et
   l'empreinte de l'entrée précédente. Changer une entrée ancienne casse donc
   la suite de la chaîne.
2. **Une écriture par la base elle-même.** Un déclencheur PostgreSQL
   (migration 0011) écrit l'entrée dans la même transaction que le pointage.
   Aucun chemin du code ne peut l'oublier.
3. **Un reçu signé.** Le salarié télécharge la preuve de chaque pointage,
   signée en Ed25519. Il la garde chez lui, hors de portée de l'employeur.

## Ce que chacun peut faire

| Qui | Où | Quoi |
|---|---|---|
| Salarié | `/ledger`, « Mes preuves » | Voir si ses pointages ont changé, télécharger ses reçus |
| Administrateur, RH, comptable | `/ledger`, « Registre de l'entreprise » | Vérifier toute la chaîne, télécharger un point de contrôle |
| Tout compte connecté | `/ledger`, « Contrôler une preuve » | Comparer un reçu avec les données actuelles, dans la limite de ses droits |
| N'importe qui, sans compte | `verify-receipt.html` ou `scripts/verify-receipt.mjs` | Vérifier un reçu hors connexion |

## Format

Le contenu (`payload`) d'une entrée est un texte UTF-8 de 13 lignes séparées par
`\n`, sans retour à la ligne final :

| Ligne | Champ | Remarque |
|---|---|---|
| 1 | `nawba-ledger-v1` | Version du format |
| 2 | Identifiant de l'entreprise | UUID |
| 3 | Numéro de l'entrée (`seq`) | Commence à 1, sans trou, par entreprise |
| 4 | Identifiant du pointage | UUID |
| 5 | Identifiant du salarié | UUID |
| 6 | Identifiant de l'agence | UUID |
| 7 | Type | `check_in`, `check_out`… |
| 8 | Source | `qr`, `kiosk`, `manual`… |
| 9 | Heure du pointage | UTC, `2026-12-20T07:02:00.000Z` |
| 10 | Heure de saisie | UTC, même format |
| 11 | Compte qui a saisi | UUID, ou `-` |
| 12 | Appareil | SHA-256 du texte, ou `-` |
| 13 | Motif | SHA-256 du texte, ou `-` |

Le motif et l'appareil sont des textes libres. Les remplacer par leur empreinte
évite qu'un retour à la ligne imite un autre champ et qu'un texte personnel se
retrouve dans un reçu. Un reçu ne contient aucun nom.

```text
hash = SHA-256( prev_hash + "\n" + payload )      en hexadécimal minuscule
```

La première entrée utilise 64 zéros comme empreinte précédente.

### Signatures

| Document | Texte signé (Ed25519) |
|---|---|
| Reçu | `nawba-receipt-v1`, `hash` |
| Point de contrôle | `nawba-checkpoint-v1`, entreprise, `seq`, `hash`, date d'émission, clé publique |

Les éléments sont séparés par `\n`. La première ligne empêche de faire passer une
signature de reçu pour une signature de point de contrôle.

La clé privée est dérivée par HKDF-SHA256 de `LEDGER_SIGNING_KEY` (au moins
32 caractères), avec l'étiquette `nawba-ledger-ed25519-v1`. Si cette variable est
absente, `JWT_SECRET` est utilisé. La clé publique est servie sans
authentification par `GET /api/ledger/public-key`.

## API

| Route | Accès |
|---|---|
| `GET /api/ledger/verify` | `super_admin`, `company_admin`, `hr_manager`, `accountant` |
| `GET /api/ledger/checkpoint` | Les mêmes rôles |
| `GET /api/ledger/mine?page=1` | Tout compte : ses propres entrées |
| `POST /api/ledger/check` | Tout compte ; le corps est un reçu |
| `GET /api/ledger/public-key` | Public |

Chaque requête est limitée à l'entreprise du compte, même pour un
`super_admin`. La vérification lit toute la chaîne dans un seul instantané de la
base : un pointage fait pendant le contrôle n'est pas pris pour une anomalie. Une
erreur de lecture donne une erreur, jamais un résultat « intact ».

### Anomalies de la chaîne

| Code | Signification |
|---|---|
| `event_modified` | Le pointage actuel diffère de l'entrée ; les deux valeurs sont affichées |
| `event_deleted` | Le pointage n'existe plus dans cette entreprise |
| `event_unrecorded` | Un pointage n'a pas d'entrée : déclencheur contourné ou entrée supprimée |
| `entry_modified` | Le contenu d'une entrée ne correspond pas à son empreinte |
| `chain_broken` | Une entrée ne suit pas la précédente |
| `entry_missing` | Un numéro manque dans la suite |

La liste est limitée à 50 anomalies ; le total affiché reste exact.

### Résultats du contrôle d'un reçu

Le contrôle suit cet ordre et s'arrête au premier échec.

| Code | Signification |
|---|---|
| `bad_hash` | Le fichier a été modifié |
| `unknown_key` | Il est signé avec une autre clé que celle du serveur |
| `bad_signature` | Il porte notre clé, mais la signature est fausse |
| `entry_missing` | L'entrée n'existe pas, ou l'appelant n'a pas le droit de la voir |
| `entry_changed` | Le registre a été réécrit depuis l'émission du reçu |
| `event_deleted`, `event_changed` | Le pointage a changé, le registre non |
| `valid` | Tout correspond |

La clé inscrite dans le reçu n'est jamais crue sur parole : un faussaire peut
signer un faux reçu avec sa propre clé, il obtient `unknown_key`. Pour ne rien
révéler, le reçu d'un collègue ou d'une autre entreprise donne `entry_missing`
sans détail.

## Vérifier sans le serveur

```bash
node scripts/verify-receipt.mjs recu.json --public-key CLE_PUBLIQUE
```

Le script n'a aucune dépendance. Il accepte un reçu ou un point de contrôle et
renvoie le code 0 si le document est valide, 1 sinon.

`verify-receipt.html` fait la même chose pour un reçu, dans un navigateur, en
arabe, français ou anglais. C'est un seul fichier, sans accès au réseau : on peut
l'enregistrer et l'ouvrir hors connexion. Les navigateurs désactivent leur
cryptographie intégrée sur une page `http://` d'un réseau local, donc le fichier
contient sa propre version de SHA-256 et d'Ed25519. Les tests la comparent à
celle de Node.js.

**Sans clé publique de confiance, le résultat reste partiel.** On sait alors que
le fichier est cohérent, pas qui l'a signé. La clé doit venir d'une autre source
que le reçu : imprimée, affichée dans l'atelier ou jointe au contrat de travail.

## Démonstration en classe

Avec « Nawba en boîte » installé par `start --demo`, les étapes 2 et 4 se font
avec `.\nawba.ps1 demo-fraude` et `.\nawba.ps1 demo-fraude --restore`. Le
déroulé complet est dans [DEMONSTRATION.md](DEMONSTRATION.md).

En développement, sur une base locale, avec `ALLOW_DEMO_SEED=true` :

1. Ouvrir `/ledger` en administrateur et vérifier la chaîne : résultat vert.
2. Jouer l'administrateur malhonnête, qui déplace une entrée de 43 minutes
   directement en SQL :

   ```bash
   node scripts/demo-tamper.mjs --employee SM-007
   ```

3. Vérifier de nouveau : résultat rouge, avec le nom du salarié, l'heure
   enregistrée et l'heure actuelle.
4. Remettre la valeur d'origine, lue dans le registre :

   ```bash
   node scripts/demo-tamper.mjs --restore
   ```

Le script refuse une base distante et `NODE_ENV=production`.

## Limites

- **Le registre ne dit pas si le pointage était vrai.** Il prouve qu'une donnée
  n'a pas changé depuis son enregistrement. Si quelqu'un pointe à la place d'un
  collègue, le registre conserve fidèlement ce faux pointage.
- **Une réécriture complète passe le contrôle de la chaîne.** Les
  [téléphones témoins](WITNESSES.md) la détectent s'ils ont ouvert Nawba avant. Celui qui possède
  la base peut désactiver les déclencheurs, changer un pointage et recalculer
  toutes les empreintes. La chaîne paraît alors intacte. Seuls un reçu ou un
  point de contrôle émis avant et conservés ailleurs le révèlent. Un test
  d'intégration reproduit cette attaque et ce résultat.
- **Couper la fin de la chaîne aussi**, si les pointages correspondants sont
  supprimés en même temps. S'ils restent, ils apparaissent en
  `event_unrecorded`.
- **L'exploitant du serveur détient la clé de signature.** Il peut signer un
  nouveau reçu pour une donnée falsifiée, mais pas reprendre l'ancien. Deux reçus
  valides et différents pour le même pointage prouvent la réécriture.
- **Les entrées reprises à l'installation** (`backfilled`) attestent seulement
  l'état des pointages ce jour-là, pas leur histoire antérieure. Cet indicateur
  et la date de création de l'entrée ne sont pas couverts par l'empreinte.
- **Seuls les pointages sont couverts.** Les journées calculées, les corrections
  approuvées et la paie ont leurs propres protections.

## Conseils d'exploitation

- Définir `LEDGER_SIGNING_KEY`, distincte de `JWT_SECRET`. Sinon, renouveler
  `JWT_SECRET` change aussi la clé des reçus.
- Télécharger régulièrement un point de contrôle et le remettre à un tiers :
  délégué du personnel, comptable externe, ou simple impression.
- Conserver chaque ancienne clé publique avec ses dates d'utilisation.

### Après un changement de clé

Nawba ne garde pas les anciennes clés. Un reçu émis avant le changement donne
`unknown_key`, comme un faux : l'application ne peut pas les distinguer. Il reste
vérifiable en deux étapes :

1. Vérifier sa signature avec l'ancienne clé publique conservée :
   `node scripts/verify-receipt.mjs recu.json --public-key ANCIENNE_CLE`.
2. Comparer son champ `hash` avec celui du registre. Le salarié télécharge de
   nouveau la preuve du même pointage : les deux `hash` doivent être identiques.
   Un administrateur peut aussi lire la base :

   ```sql
   SELECT seq, hash FROM attendance_ledger WHERE event_id = '<ligne 4 du reçu>';
   ```

Un point de contrôle se compare de la même façon, avec l'entreprise et `seq` :

```sql
SELECT hash FROM attendance_ledger
WHERE organization_id = '<organizationId>' AND seq = <seq>;
```

## Tests

```bash
npx jest --config apps/api/jest.config.js --rootDir apps/api ledger
npx jest --config apps/web/jest.config.js ledger
npx jest --config apps/api/jest.integration.config.js --rootDir apps/api ledger
```

Le dernier demande `DEMO_DATABASE_URL`. Il falsifie réellement une base
PostgreSQL de chaque façon décrite plus haut, dans des entreprises de test qu'il
supprime ensuite. Il vérifie aussi que le contenu reconstruit en JavaScript est
identique à celui du déclencheur SQL, y compris pour les textes vides, l'arabe,
les retours à la ligne et les millisecondes.
