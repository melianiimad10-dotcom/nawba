# Caméras en direct

Un responsable peut voir en direct le magasin, l'entrée ou le dépôt. Chaque salarié
peut voir quand les caméras de son lieu de travail ont été regardées, et pour quelle
raison.

> **Avant tout usage réel**, faites examiner l'installation par un juriste. Filmer
> des personnes au travail relève notamment de la loi algérienne n° 18-07 sur la
> protection des données personnelles. Nawba impose une confirmation que les
> personnes sont informées, mais cette case ne remplace ni l'information elle-même,
> ni les formalités, ni l'avis d'un juriste.

## Ce que Nawba fait, et ne fait pas

| Oui | Non |
| --- | --- |
| Image en direct | Aucun enregistrement, aucune capture côté serveur |
| Motif obligatoire à chaque visionnage | Aucun son |
| Registre qu'on ne peut ni modifier ni effacer depuis l'application | Aucune reconnaissance faciale, aucune analyse d'image |
| Visionnages visibles par les salariés | Aucun lien avec le pointage, la paie ou les sanctions |

Les zones proposées sont l'entrée, le magasin, la caisse, le dépôt, le bureau et le
parking. Les salles de repos, de prière et les vestiaires sont volontairement
absents.

## Qui peut faire quoi

| Rôle | Regarder | Gérer les caméras | Registre |
| --- | --- | --- | --- |
| Administrateur | Toute son entreprise | Oui | Complet, avec les noms |
| Responsable de lieu | Son lieu | Non | Son lieu, avec les noms |
| RH, comptable, salarié | Non | Non | Son lieu : le rôle du spectateur, sans son nom |

Un super administrateur reste limité à son entreprise, contrairement aux autres
modules. Une caméra hors de portée répond « introuvable ».

## Ajouter une caméra

### Un téléphone ou un ordinateur

Le plus simple pour essayer. Un administrateur ouvre Nawba sur l'appareil et le
déclare comme caméra. La page doit rester ouverte.

### Une caméra IP

Il faut une adresse RTSP, donnée par la notice de la caméra, par exemple
`rtsp://utilisateur:motdepasse@192.168.1.50:554/stream2`.

- Écrivez l'**adresse IP**, pas un nom. Seules les adresses privées sont acceptées
  (`10.x`, `172.16` à `172.31`, `192.168.x`, IPv6 `fc00::/7`). Réservez une adresse
  fixe à la caméra dans le routeur.
- Créez dans la caméra un compte qui peut seulement regarder.
- Encodez les caractères spéciaux du mot de passe : `@` devient `%40`, `#` devient
  `%23`, `/` devient `%2F`.
- Réglez la caméra en **H.264 sans images B**. Beaucoup de navigateurs ne lisent pas
  le H.265. Le flux secondaire, plus léger, suffit souvent.
- **Coupez le microphone dans la caméra.** L'interface ne demande jamais le son,
  mais le serveur vidéo ne sait pas le retirer d'une caméra IP : un spectateur
  autorisé, avec un programme modifié, pourrait le demander. Nawba signale dans ses
  journaux une caméra qui envoie du son, et déconnecte un téléphone qui en envoie.

L'adresse est chiffrée et n'est plus jamais affichée. Une caméra IP n'est ouverte
que pendant un visionnage. Pour connaître son état le reste du temps, Nawba s'y
connecte quelques secondes toutes les cinq minutes ; personne ne voit cette image.

## Comment c'est fait

```text
navigateur ──HTTPS /media──▶ caddy ──▶ media ──question──▶ api ──▶ postgres
           ◀──image chiffrée, port 8189──┘ ▲
caméra IP ───────────RTSP──────────────────┘
```

Le serveur vidéo est [MediaMTX](https://github.com/bluenviron/mediamtx) 1.22.1
(licence MIT), fixé par son empreinte dans `docker/media/Dockerfile`.

1. Le responsable choisit un motif. L'API écrit d'abord la ligne du registre, puis
   signe une permission valable 60 secondes, pour cette caméra et ce visionnage.
2. Le navigateur se connecte au serveur vidéo, qui demande l'accord de l'API. Elle
   vérifie la signature, l'action, le chemin exact, l'expiration, la caméra et le
   registre, et refuse par défaut.
3. La page confirme toutes les 15 secondes que le visionnage continue. Après
   45 secondes de silence, il est clos à la dernière confirmation et la connexion est
   coupée au contrôle suivant, donc en une minute environ.
4. Désactiver ou archiver une caméra coupe tout le monde immédiatement. Si le
   serveur vidéo ne répond pas à ce moment, le contrôle périodique s'en charge.

Une connexion dure au plus 4 heures pour un spectateur et 24 heures pour un
téléphone qui filme. Il faut ensuite en ouvrir une nouvelle.

Dans l'installation en boîte, le serveur vidéo atteint l'API et le réseau local, mais
ni la base ni l'interface. Son API de contrôle demande un secret et n'est pas publiée.

## Configuration

L'installation en boîte crée ces valeurs elle-même. Ailleurs, voir `.env.example` :

| Variable | Rôle |
| --- | --- |
| `CAMERA_SECRET_KEY` | Chiffre les adresses et signe les permissions (32 caractères au moins) |
| `MEDIA_INTERNAL_SECRET` | Secret partagé entre l'API et le serveur vidéo (32 au moins, lettres et chiffres) |
| `MEDIA_API_URL` | API de contrôle du serveur vidéo |
| `MEDIA_PUBLIC_URL` | Adresse vue par le navigateur, `/media` par défaut |

Sans elles, Nawba fonctionne normalement et les caméras sont « indisponibles ». Si
`CAMERA_SECRET_KEY` change, il faut saisir de nouveau l'adresse des caméras IP.

### Développement, sans Caddy

L'API tourne sur l'ordinateur (port 3001) et le serveur vidéo dans Docker. Donnez à
`MEDIA_INTERNAL_SECRET` la même valeur que dans le `.env` de l'API, puis :

```bash
docker build -t nawba-media:dev docker/media
docker run --rm --name nawba-media-dev \
  -p 127.0.0.1:9997:9997 -p 127.0.0.1:8889:8889 \
  -p 127.0.0.1:8189:8189/udp -p 127.0.0.1:8189:8189/tcp \
  -e MTX_AUTHHTTPADDRESS="http://media:$MEDIA_INTERNAL_SECRET@host.docker.internal:3001/api/internal/media/auth" \
  -e MTX_WEBRTCADDITIONALHOSTS=127.0.0.1 \
  -e MTX_WEBRTCLOCALTCPADDRESS=:8189 \
  nawba-media:dev
```

avec `MEDIA_API_URL=http://127.0.0.1:9997`. Le navigateur doit trouver le serveur
vidéo à la même adresse que l'interface : la politique de sécurité de la page interdit
les autres. Il faut donc une redirection interne de `/media/:path*` vers
`http://127.0.0.1:8889/:path*` dans le serveur de développement.

## Limites

- Aucune caméra IP du commerce n'a été testée, seulement un flux RTSP de synthèse.
- L'administrateur de l'ordinateur ou de la base peut contourner le registre, qui
  n'a pas la chaîne d'empreintes du registre de pointage.
- Un spectateur autorisé peut filmer son écran.
- Le registre montre le rôle actuel du spectateur, pas celui du jour du visionnage.
- Les images passent par le réseau local : une caméra d'un autre lieu demande un
  réseau privé entre les deux.
