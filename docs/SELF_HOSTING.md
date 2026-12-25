# Nawba en boîte

Installer Nawba sur un ordinateur de l'entreprise, pour le réseau local. Après la
première installation, Nawba n'a besoin ni d'Internet, ni d'abonnement, ni de
compte chez un fournisseur. Les données restent sur cet ordinateur.

## Ce qu'il faut

- Un ordinateur 64 bits qui reste allumé pendant les heures de travail.
- 4 Go de mémoire au minimum, et 8 Go sous Windows, car Docker Desktop en utilise
  une partie. C'est une estimation : seul un PC récent a été testé.
- Environ 10 Go de disque libre pendant l'installation.
- Docker : [Docker Desktop](https://docs.docker.com/desktop/) sous Windows et
  macOS, ou Docker Engine avec Compose sous Linux. Docker Desktop n'est pas un
  logiciel libre et devient payant pour les grandes entreprises. Docker Engine est
  libre.
- Internet, uniquement pour l'installation et les mises à jour.

## Installer

Récupérez le dépôt, puis ouvrez un terminal dans son dossier.

Windows :

```powershell
.\nawba.ps1 start
```

Si Windows refuse d'exécuter le script, autorisez-le pour ce lancement seulement :

```powershell
powershell -ExecutionPolicy Bypass -File .\nawba.ps1 start
```

Linux ou macOS :

```bash
sh nawba.sh start
```

Le premier lancement demande le nom de l'entreprise, crée les secrets, construit
les programmes et démarre. Comptez 5 à 20 minutes selon la connexion et
l'ordinateur. À la fin, le terminal affiche l'adresse à ouvrir, par exemple
`https://192.168.1.20:8443`.

Le mot de passe du premier administrateur n'est pas affiché. Il se trouve dans
`docker/.env.box`, ligne `NAWBA_ADMIN_PASSWORD`. Changez-le après la première
connexion.

### Options du démarrage

| Option | Effet |
| --- | --- |
| `--demo` | Données de démonstration, si la base est vide |
| `--org "Nom"` | Nom de l'entreprise, au premier lancement |
| `--email a@b.c` | E-mail du premier administrateur, au premier lancement |
| `--host X` | Adresse IP ou nom à utiliser au lieu de la détection |
| `--port N` | Port HTTPS, 8443 par défaut |
| `--http-port N` | Port de la page du certificat, 8080 par défaut |
| `--media-port N` | Port des images des caméras, 8189 par défaut |

## Essayer la démonstration

Au **premier** lancement :

```powershell
.\nawba.ps1 start --demo
```

Pour montrer comment Nawba détecte une fraude :

Un autre jour, `.\nawba.ps1 demo-jour` ajoute les pointages fictifs de la journée.

1. `.\nawba.ps1 demo-fraude` joue le rôle d'un propriétaire malhonnête : la commande
   déplace de 43 minutes une arrivée du salarié SM-007, directement dans la base,
   sans passer par l'application.
2. Ouvrez la page « Preuves de pointage » et lancez la vérification, ou tapez
   `.\nawba.ps1 status`. L'anomalie apparaît.
3. `.\nawba.ps1 demo-fraude --restore` remet l'heure d'origine, relue dans le
   registre.

`demo-fraude` refuse de fonctionner sur une installation créée sans `--demo`, ou
dont la base contient une autre entreprise que celle de la démonstration.
N'enregistrez pas de vrais salariés dans une installation de démonstration.

## Connecter les téléphones

Les navigateurs n'autorisent la caméra que sur une adresse sécurisée. Nawba crée
donc son propre certificat, que chaque téléphone doit accepter une fois.

1. Reliez le téléphone au même Wi-Fi que l'ordinateur.
2. Ouvrez `http://ADRESSE:8080/certificat` et téléchargez `nawba-ca.crt`.
3. Comparez l'empreinte du certificat avec celle qu'affiche la commande `status`
   sur l'ordinateur. Si elle est différente, arrêtez-vous.
4. Installez-le :
   - **Android** : Paramètres, Sécurité, Installer un certificat, Certificat CA.
     Les noms varient selon la marque.
   - **iPhone** : installez le profil téléchargé, puis activez-le dans Réglages,
     Général, Informations, Réglages des certificats.
   - **Windows** : ouvrez le fichier, puis choisissez « Autorités de certification
     racines de confiance ».
5. Ouvrez l'adresse HTTPS de Nawba.

La clé de ce certificat reste dans l'ordinateur. Toute personne qui la copierait
pourrait imiter des sites sur les téléphones où il est installé : protégez l'accès
à l'ordinateur, et retirez le certificat des téléphones si vous arrêtez Nawba.

### L'adresse ne doit pas changer

Les liens des codes QR contiennent l'adresse de l'ordinateur. Réservez-lui une
adresse IP fixe dans le routeur. Si elle change, relancez `start` : Nawba détecte
la nouvelle. Les téléphones gardent le même certificat racine.

### Un téléphone n'arrive pas à ouvrir la page

- Le pare-feu de l'ordinateur doit autoriser les ports 8443 et 8080 en entrée, sur
  le réseau privé seulement. Les scripts ne modifient pas le pare-feu.
- Si la page s'ouvre mais que l'image d'une caméra reste noire, autorisez aussi le
  port 8189, en UDP et en TCP.
- Certains Wi-Fi « invités » empêchent les appareils de se parler.
- N'ouvrez jamais ces ports vers Internet dans le routeur.

## Caméras

Elles sont facultatives. Lisez [Caméras en direct](CAMERAS.md) avant d'en ajouter une,
notamment l'avertissement juridique. Une installation plus ancienne reçoit les secrets
nécessaires au prochain `start`, qui construit aussi les nouvelles images.

## Tous les jours

Remplacez `.\nawba.ps1` par `sh nawba.sh` sous Linux et macOS.

| Commande | Effet |
| --- | --- |
| `.\nawba.ps1 status` | État, adresse, empreinte du certificat, contrôle du registre |
| `.\nawba.ps1 stop` | Arrête sans rien effacer |
| `.\nawba.ps1 start` | Redémarre |
| `.\nawba.ps1 backup` | Crée une sauvegarde vérifiée dans `backups/` |
| `.\nawba.ps1 restore <fichier>` | Remplace les données par une sauvegarde |
| `.\nawba.ps1 logs api` | Affiche les derniers journaux d'un service |
| `.\nawba.ps1 mfa-off <adresse>` | Retire la double vérification d'une personne qui a perdu son téléphone et ses codes de secours |
| `.\nawba.ps1 update` | Sauvegarde, récupère le nouveau code, reconstruit |

Nawba redémarre avec Docker. Sous Windows, activez dans Docker Desktop
« Start Docker Desktop when you sign in ». Après un `stop`, il faut relancer
`start`.

La ligne « Registre » recalcule la chaîne d'empreintes et la compare aux pointages.
Dans son résultat, `altered`, `broken` et `unmatched` doivent valoir 0. La page
« Preuves de pointage » donne le détail de chaque anomalie.

## Sauvegarder

Nawba crée seul une copie chiffrée par jour dans `backups/auto`, tant que le PC est
allumé. Il la relit pour la vérifier, puis garde les 14 dernières (réglable avec
`NAWBA_BACKUP_KEEP` dans `docker/.env.box`). La page « Serveurs » montre la dernière.

Copiez-la régulièrement sur un autre support, par exemple une clé USB. Une sauvegarde qui reste sur le même disque ne protège pas d'une panne.

Gardez aussi une copie de `docker/.env.box`, **séparée** des sauvegardes :

- sans ce fichier, Nawba ne peut plus ouvrir la base installée ;
- la clé `NAWBA_LEDGER_SIGNING_KEY` sert à reconnaître les reçus déjà remis aux
  salariés. Si elle est perdue, Nawba ne les reconnaît plus ;
- la clé `NAWBA_BACKUP_KEY` ouvre les copies automatiques. Sans elle, elles sont
  définitivement illisibles ;
- la clé `NAWBA_CAMERA_SECRET_KEY` déchiffre l'adresse des caméras IP. Si elle est
  perdue, il faut les saisir de nouveau.

Les fichiers `.dump.enc` sont chiffrés. Ceux de la commande `backup` (`.dump`)
contiennent des données personnelles et ne le sont pas.
Rangez-les en conséquence.

### Restaurer

La commande `restore` :

1. vérifie le fichier et demande de taper `RESTAURER` ;
2. sauvegarde d'abord les données actuelles ;
3. restaure dans une base séparée ;
4. compare les pointages, le registre, l'historique des paies, le journal d'audit et
   le registre des caméras avec le contenu de la sauvegarde ;
5. vérifie tout le registre ;
6. remplace la base seulement si tout correspond.

La base remplacée reste disponible sous le nom `nawba_previous` jusqu'à la
restauration suivante. Si le registre de la sauvegarde a été altéré, la commande
refuse. `--force` permet de restaurer quand même, en connaissance de cause.

### Changer d'ordinateur

Installez Docker et le dépôt sur le nouvel ordinateur, copiez-y `docker/.env.box`,
lancez `start`, puis `restore` avec la dernière sauvegarde. Le certificat sera
nouveau : il faudra l'installer de nouveau sur les téléphones.

## Comment c'est fait

```text
téléphones ──HTTPS 8443──▶ caddy ──▶ web ──▶ api ──▶ postgres
           ──HTTP 8080───▶ (certificat et redirection)
           ◀─images 8189── media ◀── caméras (autorisations demandées à api)
```

- Seuls Caddy et le port des images des caméras sont visibles sur le réseau local.
  L'API et la base ne le sont pas.
- Le serveur vidéo atteint le réseau local, où sont les caméras, mais ni la base ni
  l'interface.
- L'interface, l'API et la base sont sur un réseau Docker sans route vers
  l'extérieur : elles ne peuvent rien envoyer sur Internet.
- L'interface, l'API et Caddy tournent sans droits d'administrateur et ne peuvent
  pas modifier leurs propres fichiers.
- Chaque service est limité à un processeur. Les images sont construites une par
  une, avec la moitié des processeurs. Pour en utiliser moins, donnez un nombre à la
  variable `NAWBA_BUILD_CPUS`.
- Les journaux sont limités à 15 Mo par service.

### Mesures

Relevées le 22 décembre 2026 sous Windows 11 avec Docker Desktop, sur un PC de
16 processeurs logiques, avec les données de démonstration et un seul utilisateur.

| Service | Mémoire utilisée | Limite | Image décompressée |
| --- | ---: | ---: | ---: |
| Interface | 88 Mio | 384 Mio | 270 Mo |
| API | 61 Mio | 384 Mio | 274 Mo |
| PostgreSQL | 65 Mio | 384 Mio | 301 Mo |
| Caddy | 14 Mio | 128 Mio | 64 Mo |
| Outil d'installation | arrêté | 512 Mio | 412 Mo |

Les images partagent des fichiers : leur total réel est plus petit que la somme.
Docker Desktop a besoin de sa propre mémoire en plus. Redémarrer après un `stop` a
pris 29 secondes.

## Limites

- Un seul ordinateur : s'il tombe en panne, Nawba s'arrête jusqu'à la restauration.
- La personne qui administre l'ordinateur peut accéder à la base. Le registre rend
  une modification détectable, il ne l'empêche pas.
- La limite de tentatives de connexion (60 par minute) est commune à toute
  l'entreprise. Chaque compte se bloque aussi seul après cinq échecs.
- Les images se construisent avec Internet. Pour un ordinateur jamais connecté, il
  faudrait les construire ailleurs, puis les transférer avec `docker save` et
  `docker load`. Ce transfert n'a pas été testé.
