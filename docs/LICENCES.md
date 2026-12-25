# Licences

## La licence de Nawba

Nawba est publié sous [licence MIT](../LICENSE). Chacun peut l'utiliser, le
modifier, le redistribuer et le vendre. Une seule obligation : garder l'avis de
droit d'auteur et le texte de la licence. Il n'y a aucune garantie.

Le projet a choisi MIT pour trois raisons :

- le texte est court, donc un salarié ou un gérant peut le lire en entier ;
- une entreprise peut adapter Nawba sans devoir publier ses réglages internes ;
- elle est compatible avec toutes les dépendances utilisées.

## Les quatre libertés, concrètement

| Liberté | Dans Nawba |
| --- | --- |
| 0. Utiliser le logiciel pour tout usage | `nawba.ps1 start` ou `nawba.sh start` l'installe sur un ordinateur de l'entreprise, sans compte ni abonnement. |
| 1. Étudier et modifier | Les règles de paie sont dans un fichier JSON lisible, avec leurs sources. Un comptable peut les relire. Le calcul d'une fiche est détaillé ligne par ligne. |
| 2. Redistribuer des copies | Une clé USB avec le dépôt suffit pour donner Nawba à une autre entreprise. La licence l'autorise. |
| 3. Distribuer ses modifications | Un développeur peut ajouter une langue ou un pays, puis partager sa version ou la proposer au projet. |

L'accès au code compte ici plus qu'ailleurs. Un salarié n'a pas à croire
l'employeur, ni l'employeur à croire l'éditeur : le format de la preuve de
pointage est public, et un reçu se vérifie sans Nawba.

## MIT, GPL ou AGPL ?

Les trois sont des licences libres. Elles diffèrent sur ce que doit faire celui
qui modifie le logiciel.

| | MIT | GPL v3 | AGPL v3 |
| --- | --- | --- | --- |
| Usage interne modifié | Rien à publier | Rien à publier | Code à proposer aux utilisateurs qui y accèdent par le réseau |
| Remise d'une copie modifiée | Garder l'avis de licence | Fournir le code sous GPL | Fournir le code sous AGPL |
| Service en ligne modifié (SaaS) | Rien à publier | Rien à publier, car aucune copie n'est remise | Code à proposer aux utilisateurs du service |
| Version propriétaire possible | Oui | Non | Non |

**Ce que MIT coûte à Nawba.** Un hébergeur peut fermer une version modifiée et
la vendre. Ses clients perdent alors la possibilité de vérifier le calcul de leur
paie, qui est l'idée du projet.

**Ce que l'AGPL apporterait.** Les salariés utilisant un Nawba modifié en ligne
pourraient demander son code. En contrepartie, certaines entreprises refusent les
logiciels AGPL, et chaque installation modifiée devrait proposer son code à ses
utilisateurs, même en réseau local.

**Ce que la GPL changerait.** Peu de chose pour un service web, puisque
l'utilisateur ne reçoit pas de copie du serveur.

Aucune licence n'oblige un hébergeur à prouver que le code publié est bien celui
qui tourne. C'est le rôle des reçus signés et de la vérification indépendante.

Le choix actuel reste MIT. Passer plus tard à l'AGPL est possible pour les
versions futures, en gardant l'avis MIT pour le code déjà reçu. Les versions déjà
publiées resteront sous MIT. Il vaut mieux décider avant de recevoir beaucoup de
contributions extérieures.

## Logiciels livrés dans « Nawba en boîte »

Ce sont des programmes séparés, lancés à côté de Nawba : PostgreSQL (licence
PostgreSQL), Caddy (Apache-2.0) et MediaMTX (MIT) pour les caméras. Le contour de
l'Algérie vient de Natural Earth, dans le domaine public.

## Dépendances de production

Tableau produit par `node scripts/list-licenses.mjs` le 22 décembre 2026. Le
script lit `package-lock.json` et le `package.json` de chaque paquet installé. Il
relève les licences déclarées par les auteurs, sans vérifier chaque fichier.

210 paquets de production.

| Licence | Paquets | Type |
| --- | ---: | --- |
| MIT | 150 | permissive |
| Apache-2.0 | 20 | permissive |
| ISC | 15 | permissive |
| LGPL-3.0-or-later | 10 | copyleft |
| BSD-3-Clause | 5 | permissive |
| Apache-2.0 AND LGPL-3.0-or-later | 3 | copyleft |
| BSD-2-Clause | 3 | permissive |
| 0BSD | 2 | permissive |
| Apache-2.0 AND LGPL-3.0-or-later AND MIT | 1 | copyleft |
| CC-BY-4.0 | 1 | other |

### À examiner (15)

| Paquet | Version | Licence |
| --- | --- | --- |
| @img/sharp-libvips-darwin-arm64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-darwin-x64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-arm | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-arm64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-ppc64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-riscv64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-s390x | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-x64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linuxmusl-arm64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linuxmusl-x64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-wasm32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT (1) |
| @img/sharp-win32-arm64 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later (1) |
| @img/sharp-win32-ia32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later (1) |
| @img/sharp-win32-x64 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| caniuse-lite | 1.0.30001823 | CC-BY-4.0 |

(1) Paquet pour une autre plateforme, non installé ici : licence lue dans package-lock.json.

**sharp et libvips (LGPL).** Next.js les utilise pour redimensionner les images.
libvips est une bibliothèque séparée, chargée à l'exécution et non modifiée. La
LGPL permet cet usage depuis un logiciel MIT. Celui qui redistribue une image
Docker contenant libvips doit joindre sa licence, indiquer où trouver son code
source et laisser la possibilité de la remplacer. Une seule variante est installée
par plateforme ; les autres lignes ne concernent pas la machine courante.

**caniuse-lite (CC BY 4.0).** Ce sont des données sur les navigateurs, à créditer :
[caniuse.com](https://caniuse.com).

Aucune dépendance de production n'est sous GPL ou AGPL, et aucune n'a de licence
inconnue.

## Polices

| Police | Licence |
| --- | --- |
| Inter | SIL Open Font License 1.1 |
| Noto Sans Arabic | SIL Open Font License 1.1 |
| Space Grotesk | SIL Open Font License 1.1 |
| IBM Plex Mono | SIL Open Font License 1.1 |

Les fichiers et leurs sources sont dans `apps/web/app/fonts/`. L'OFL permet de les
distribuer avec un logiciel, mais pas de les vendre seules.

## Images Docker de « Nawba en boîte »

Elles sont construites sur votre ordinateur à partir d'images publiques.

| Composant | Licence |
| --- | --- |
| Node.js | MIT, plus les licences de ses composants |
| PostgreSQL | PostgreSQL License (permissive) |
| Caddy | Apache 2.0 |
| Alpine Linux | Paquets sous licences diverses, dont BusyBox sous GPL v2 |

L'image `tools`, qui applique les migrations, contient aussi deux outils de
développement absents du tableau : Prisma CLI (Apache 2.0) et tsx (MIT).

Ces programmes restent séparés de Nawba. Publier les images construites
obligerait à respecter aussi leurs licences, dont la GPL pour BusyBox.

## Liste complète

<details>
<summary>Voir tous les paquets de production</summary>

| Paquet | Version | Licence |
| --- | --- | --- |
| @borewit/text-codec | 0.2.3 | MIT |
| @emnapi/runtime | 1.11.3 | MIT (1) |
| @img/colour | 1.1.0 | MIT |
| @img/sharp-darwin-arm64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-darwin-x64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-freebsd-wasm32 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-libvips-darwin-arm64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-darwin-x64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-arm | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-arm64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-ppc64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-riscv64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-s390x | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linux-x64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linuxmusl-arm64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-libvips-linuxmusl-x64 | 1.3.4 | LGPL-3.0-or-later (1) |
| @img/sharp-linux-arm | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linux-arm64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linux-ppc64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linux-riscv64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linux-s390x | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linux-x64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linuxmusl-arm64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-linuxmusl-x64 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-wasm32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT (1) |
| @img/sharp-webcontainers-wasm32 | 0.35.5 | Apache-2.0 (1) |
| @img/sharp-win32-arm64 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later (1) |
| @img/sharp-win32-ia32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later (1) |
| @img/sharp-win32-x64 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| @lukeed/csprng | 1.1.0 | MIT |
| @nestjs/common | 11.2.8 | MIT |
| @nestjs/config | 4.0.4 | MIT |
| @nestjs/core | 11.2.8 | MIT |
| @nestjs/jwt | 11.0.2 | MIT |
| @nestjs/platform-express | 11.2.12 | MIT |
| @next/env | 15.5.29 | MIT |
| @next/swc-darwin-arm64 | 15.5.29 | MIT (1) |
| @next/swc-darwin-x64 | 15.5.29 | MIT (1) |
| @next/swc-linux-arm64-gnu | 15.5.29 | MIT (1) |
| @next/swc-linux-arm64-musl | 15.5.29 | MIT (1) |
| @next/swc-linux-x64-gnu | 15.5.29 | MIT (1) |
| @next/swc-linux-x64-musl | 15.5.29 | MIT (1) |
| @next/swc-win32-arm64-msvc | 15.5.29 | MIT (1) |
| @next/swc-win32-x64-msvc | 15.5.29 | MIT |
| @prisma/client | 6.19.3 | Apache-2.0 |
| @swc/helpers | 0.5.15 | Apache-2.0 |
| @tokenizer/inflate | 0.4.1 | MIT |
| @tokenizer/token | 0.3.0 | MIT |
| @types/jsonwebtoken | 9.0.10 | MIT |
| @types/ms | 2.1.0 | MIT |
| @types/node | 22.20.5 | MIT |
| accepts | 2.0.0 | MIT |
| ansi-regex | 5.0.1 | MIT |
| ansi-styles | 4.3.0 | MIT |
| append-field | 1.0.0 | MIT |
| bcryptjs | 3.0.3 | BSD-3-Clause |
| body-parser | 2.4.0 | MIT |
| buffer-equal-constant-time | 1.0.1 | BSD-3-Clause |
| busboy | 1.6.0 | MIT |
| bytes | 3.1.2 | MIT |
| call-bind-apply-helpers | 1.0.2 | MIT |
| call-bound | 1.0.4 | MIT |
| camelcase | 5.3.1 | MIT |
| caniuse-lite | 1.0.30001823 | CC-BY-4.0 |
| client-only | 0.0.1 | MIT |
| cliui | 6.0.0 | ISC |
| color-convert | 2.0.1 | MIT |
| color-name | 1.1.4 | MIT |
| content-disposition | 1.1.0 | MIT |
| content-type | 2.1.0 | MIT |
| content-type | 1.0.5 | MIT |
| cookie | 0.7.2 | MIT |
| cookie-signature | 1.2.2 | MIT |
| cors | 2.8.6 | MIT |
| debug | 4.4.3 | MIT |
| decamelize | 1.2.0 | MIT |
| depd | 2.0.0 | MIT |
| detect-libc | 2.1.2 | Apache-2.0 |
| dijkstrajs | 1.0.3 | MIT |
| dotenv | 17.4.1 | BSD-2-Clause |
| dotenv | 16.6.1 | BSD-2-Clause |
| dotenv-expand | 12.0.3 | BSD-2-Clause |
| dunder-proto | 1.0.1 | MIT |
| ecdsa-sig-formatter | 1.0.11 | Apache-2.0 |
| ee-first | 1.1.1 | MIT |
| emoji-regex | 8.0.0 | MIT |
| encodeurl | 2.0.1 | MIT |
| es-define-property | 1.0.1 | MIT |
| es-errors | 1.3.0 | MIT |
| es-object-atoms | 1.1.2 | MIT |
| escape-html | 1.0.3 | MIT |
| etag | 1.8.1 | MIT |
| express | 5.2.1 | MIT |
| fast-safe-stringify | 2.1.1 | MIT |
| file-type | 21.3.4 | MIT |
| finalhandler | 2.1.1 | MIT |
| find-up | 4.1.0 | MIT |
| forwarded | 0.2.0 | MIT |
| framer-motion | 14.11.1 | MIT |
| fresh | 2.0.0 | MIT |
| function-bind | 1.1.2 | MIT |
| get-caller-file | 2.0.5 | ISC |
| get-intrinsic | 1.3.0 | MIT |
| get-proto | 1.0.1 | MIT |
| gopd | 1.2.0 | MIT |
| has-symbols | 1.1.0 | MIT |
| hasown | 2.0.4 | MIT |
| http-errors | 2.0.1 | MIT |
| iconv-lite | 0.7.3 | MIT |
| ieee754 | 1.2.1 | BSD-3-Clause |
| inherits | 2.0.4 | ISC |
| ipaddr.js | 1.9.1 | MIT |
| is-fullwidth-code-point | 3.0.0 | MIT |
| is-promise | 4.0.0 | MIT |
| iterare | 1.2.1 | ISC |
| jsonwebtoken | 9.0.3 | MIT |
| jsqr | 1.4.0 | Apache-2.0 |
| jwa | 2.0.1 | MIT |
| jws | 4.0.1 | MIT |
| load-esm | 1.0.3 | MIT |
| locate-path | 5.0.0 | MIT |
| lodash | 4.18.1 | MIT |
| lodash.includes | 4.3.0 | MIT |
| lodash.isboolean | 3.0.3 | MIT |
| lodash.isinteger | 4.0.4 | MIT |
| lodash.isnumber | 3.0.3 | MIT |
| lodash.isplainobject | 4.0.6 | MIT |
| lodash.isstring | 4.0.1 | MIT |
| lodash.once | 4.1.1 | MIT |
| lucide-react | 1.71.0 | ISC |
| math-intrinsics | 1.1.0 | MIT |
| media-typer | 1.1.1 | MIT |
| media-typer | 0.3.0 | MIT |
| merge-descriptors | 2.0.0 | MIT |
| mime-db | 1.54.0 | MIT |
| mime-db | 1.52.0 | MIT |
| mime-types | 3.0.2 | MIT |
| mime-types | 2.1.35 | MIT |
| motion | 14.11.1 | MIT |
| motion-dom | 14.11.1 | MIT |
| motion-utils | 14.7.0 | MIT |
| ms | 2.1.3 | MIT |
| multer | 2.5.0 | MIT |
| nanoid | 3.3.20 | MIT |
| negotiator | 1.1.0 | MIT |
| next | 15.5.29 | MIT |
| object-assign | 4.1.1 | MIT |
| object-inspect | 1.13.4 | MIT |
| on-finished | 2.4.2 | MIT |
| once | 1.4.0 | ISC |
| p-limit | 2.3.0 | MIT |
| p-locate | 4.1.0 | MIT |
| p-try | 2.2.0 | MIT |
| parseurl | 1.3.3 | MIT |
| path-exists | 4.0.0 | MIT |
| path-to-regexp | 8.4.2 | MIT |
| picocolors | 1.1.1 | ISC |
| pngjs | 5.0.0 | MIT |
| postcss | 8.5.34 | MIT |
| proxy-addr | 2.0.8 | MIT |
| qrcode | 1.5.4 | MIT |
| qs | 6.17.1 | BSD-3-Clause |
| range-parser | 1.3.0 | MIT |
| raw-body | 3.0.2 | MIT |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| reflect-metadata | 0.2.2 | Apache-2.0 |
| require-directory | 2.1.1 | MIT |
| require-main-filename | 2.0.0 | ISC |
| router | 2.2.0 | MIT |
| rxjs | 7.8.2 | Apache-2.0 |
| safe-buffer | 5.2.1 | MIT |
| safer-buffer | 2.1.2 | MIT |
| scheduler | 0.28.0 | MIT |
| semver | 7.8.6 | ISC |
| send | 1.2.1 | MIT |
| serve-static | 2.2.1 | MIT |
| set-blocking | 2.0.0 | ISC |
| setprototypeof | 1.2.0 | ISC |
| sharp | 0.35.5 | Apache-2.0 |
| side-channel | 1.1.1 | MIT |
| side-channel-list | 1.0.1 | MIT |
| side-channel-map | 1.0.1 | MIT |
| side-channel-weakmap | 1.0.2 | MIT |
| source-map-js | 1.3.0 | BSD-3-Clause |
| statuses | 2.0.2 | MIT |
| streamsearch | 1.1.0 | MIT |
| string-width | 4.2.3 | MIT |
| strip-ansi | 6.0.1 | MIT |
| strtok3 | 10.7.0 | MIT |
| styled-jsx | 5.1.6 | MIT |
| toidentifier | 1.0.1 | MIT |
| token-types | 6.2.0 | MIT |
| tslib | 2.8.1 | 0BSD |
| tslib | 2.9.1 | 0BSD |
| type-is | 1.6.18 | MIT |
| type-is | 2.1.0 | MIT |
| uid | 2.0.2 | MIT |
| uint8array-extras | 1.6.0 | MIT |
| undici-types | 6.21.0 | MIT |
| unpipe | 1.0.0 | MIT |
| vary | 1.1.2 | MIT |
| which-module | 2.0.1 | ISC |
| wrap-ansi | 6.2.0 | MIT |
| wrappy | 1.0.2 | ISC |
| y18n | 4.0.3 | ISC |
| yargs | 15.4.1 | MIT |
| yargs-parser | 18.1.3 | ISC |
| zod | 4.6.7 | MIT |

</details>
