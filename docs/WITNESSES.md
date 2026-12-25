# Téléphones témoins

Celui qui possède la base de données peut changer un pointage puis recalculer
tout le [registre chaîné](ATTENDANCE_LEDGER.md) : la chaîne paraît alors intacte.
Avec les témoins, chaque téléphone qui ouvre Nawba garde le dernier état signé
du registre et vérifie lui-même que le nouvel état ne fait que le prolonger.
L'idée vient de Certificate Transparency (RFC 6962 et RFC 9162).

## Ce que fait le téléphone

Quand la page est au repos, au plus une fois toutes les cinq minutes :

1. il demande l'état actuel : nombre d'entrées, racine de l'arbre, signature ;
2. il contrôle la signature avec la clé publique retenue à la première visite ;
3. il contrôle la preuve que l'ancien état est le début du nouveau ;
4. alors seulement, il remplace l'ancien état.

En cas de contradiction, l'ancien état n'est jamais remplacé. Une alarme
s'affiche sur chaque page et la preuve se télécharge depuis `/witness`. Une fois
l'explication reçue, la personne peut repartir du registre actuel ; la preuve
reste archivée.

| Alarme | Signification | Cause légitime possible |
|---|---|---|
| `rewritten` | L'ancien état n'est pas le début du nouveau | Sauvegarde restaurée, puis reprise du travail |
| `shrunk` | Le registre compte moins d'entrées | Sauvegarde restaurée |
| `key_changed` | Une autre clé signe | Renouvellement de la clé |
| `bad_signature` | Notre clé est annoncée, mais la signature est fausse | Réponse altérée en chemin |
| `split_view` | Un collègue détient un état signé incompatible | Comme `rewritten` et `shrunk` |

Une panne de réseau ou un changement de compte n'est pas une alarme. L'état est
gardé séparément pour chaque compte et chaque entreprise (`localStorage`).

## Comparer deux téléphones

Un serveur pourrait montrer un historique différent à chacun. La page `/witness`
affiche donc un code QR et un code à lire, comme `1284-7K2M-…`. L'autre
téléphone demande une preuve entre les deux états et la contrôle.

Le code QR contient l'état signé : une contradiction est donc conservée comme
preuve. Le code à lire contient 110 bits de la racine et deux caractères de
contrôle contre les fautes de frappe. Il n'est pas signé : il donne une réponse,
pas une preuve.

## Format

```text
feuille = SHA-256( 0x00 + "nawba-witness-leaf-v1\n" + seq + "\n" + empreinte )
nœud    = SHA-256( 0x01 + gauche + droite )
```

L'empreinte est recalculée depuis le contenu de l'entrée (`prev_hash` et
`payload`), jamais lue dans la colonne `hash`. La signature Ed25519 couvre, une
par ligne : format, entreprise, nombre d'entrées, racine, date, clé publique.

| Première ligne | Sens |
|---|---|
| `nawba-tree-head-v1` | Voici tout le registre à cette date |
| `nawba-tree-root-v1` | Voici ce que sont les N premières entrées |

Ces lignes diffèrent de celles des reçus et des points de contrôle : une
signature ne peut pas passer pour une autre. La clé est celle du registre.

## API

Toutes les routes demandent un compte et se limitent à son entreprise.

| Route | Réponse |
|---|---|
| `GET /api/witness/head` | État actuel signé |
| `GET /api/witness/root?size=` | Racine signée des premières entrées |
| `GET /api/witness/consistency?from=&to=` | Preuve entre deux tailles |
| `GET /api/witness/inclusion?seq=&size=` | Preuve pour une entrée du salarié lui-même |
| `GET /api/witness/status` | Nombre de collègues témoins sur 7 jours |
| `POST /api/witness/report` | Compte ce téléphone ou signale une contradiction |

Une taille supérieure au registre donne le code 409. Les preuves ne contiennent
que des empreintes ; seule `inclusion` renvoie le contenu d'une entrée, à son
propriétaire. La table `ledger_witnesses` garde une ligne par compte, avec le
jour et non l'heure, et les contradictions signalées. Aucun nom n'est affiché ;
les administrateurs voient en plus le nombre de contradictions et la date de la
dernière.

L'arbre reste en mémoire. À chaque lecture, PostgreSQL calcule une empreinte du
contenu de toutes les lignes : si une ancienne ligne a changé, l'arbre est
reconstruit. Mesure avec 100 000 entrées sur le PC de développement : 1,2 s pour
la première lecture, 0,13 s ensuite, même après un nouveau pointage. Des demandes
simultanées partagent la même lecture. Le contrôle prend moins de 10 ms dans
Node.js ; il n'a pas été mesuré sur un téléphone.

## Contrôler sans le serveur

```bash
node scripts/verify-witness.mjs preuve.json --public-key CLE_PUBLIQUE
node scripts/verify-witness.mjs ancien-etat.json nouvel-etat.json
```

| Code | Résultat |
|---|---|
| 0 | Contradiction prouvée par les signatures ; ou, pour un seul état, signature correcte |
| 2 | Signatures correctes, mais les fichiers seuls ne prouvent pas de contradiction |
| 1 | Fichier illisible, modifié ou signé avec une autre clé |

Pour qu'une preuve se suffise, le téléphone demande au serveur de signer la
racine à l'ancienne taille : deux racines signées pour le même nombre d'entrées
ne peuvent pas être vraies ensemble. Si le serveur refuse, le résultat est 2.

## Limites

- Un témoin ne sait rien de ce qui précède sa première visite. Un téléphone qui
  commence après la fraude ne voit rien.
- Si personne n'ouvre l'application, ou si les données de tous les navigateurs
  sont effacées, il n'y a plus de témoin. Certains navigateurs effacent
  d'eux-mêmes les données d'un site peu visité.
- La page vient du même serveur que le registre. Un serveur malhonnête pourrait
  livrer un code qui n'alerte jamais. Télécharger l'état gardé et le contrôler
  avec le script obtenu d'une autre source évite cette dépendance.
- Un serveur peut refuser de répondre, ou répéter un ancien état : ce n'est pas
  une contradiction. Sans vérification réussie depuis trois jours, la page
  l'indique.
- Le signalement passe par ce même serveur, qui peut l'ignorer. L'alarme et le
  fichier restent sur le téléphone.
- Un témoin prouve qu'un pointage n'a pas changé, pas qu'il était vrai.

## Tests

```bash
npx jest --config apps/api/jest.config.js --rootDir apps/api src/witness
npx jest --config apps/web/jest.config.js witness
npx jest --config apps/api/jest.integration.config.js --rootDir apps/api witness
```

Le dernier demande `DEMO_DATABASE_URL`. Il change un pointage, recalcule toute la
chaîne, constate que `/api/ledger/verify` la déclare valide, puis que le
téléphone détecte la réécriture.
