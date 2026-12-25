# Démonstration en direct

Durée : environ cinq minutes. Toutes les données sont fictives.

## Pour un public débutant

Pas besoin de compte ni de données : page de connexion, lien « C'est quoi Nawba ? »
(`/nawba`). La lire en une minute, puis « Voir comment une triche se remarque »
(`/decouvrir`). Changer l'heure de Sara, refaire tous les codes, regarder
son téléphone. Les codes sont les mêmes que dans l'exposé.

## La veille

1. Installer avec Internet : `.\nawba.ps1 start --demo`.
2. Lire les mots de passe initiaux dans `docker/.env.box` : `NAWBA_ADMIN_PASSWORD`
   pour l'administrateur, `NAWBA_DEMO_PASSWORD` pour `employee.demo@example.test`.
   Ne pas projeter ce fichier.
3. Faire toute la démonstration une fois, sur le matériel qui servira.
4. Si un téléphone doit se connecter, installer le certificat en suivant
   [SELF_HOSTING.md](SELF_HOSTING.md). Le Wi-Fi d'une école bloque souvent les
   appareils entre eux : prévoir le partage de connexion d'un téléphone.

## Juste avant

1. `.\nawba.ps1 start`, puis `.\nawba.ps1 demo-jour` pour avoir des pointages
   fictifs du jour, jusqu'à l'heure actuelle. Vérifier avec `.\nawba.ps1 status`
   que le registre est intact.
2. Ouvrir deux fenêtres, dont une privée : l'administrateur et le salarié, toutes
   deux sur « Preuves de pointage ».
3. Garder un terminal ouvert dans le dossier de Nawba.

Le menu montre d'abord les pages de tous les jours. Pour l'administrateur, « Centre
de contrôle », « Preuves de pointage », « Caméras » et « Témoins » sont dans « Plus
d'options » : l'ouvrir avant de commencer.

## Le déroulé

| Étape | Geste | Ce que l'on voit |
| --- | --- | --- |
| 1 | Centre de contrôle projeté, le salarié pointe avec son téléphone | En trois secondes au plus, une onde part de son agence et le pointage s'ajoute au fil |
| 1 bis | Côté salarié, télécharger la preuve | Un reçu signé |
| 2 | Côté administrateur, vérifier toute la chaîne | Registre intact, en vert |
| 3 | Dans le terminal : `.\nawba.ps1 demo-fraude` | L'heure change dans la base |
| 4 | Recharger la page du salarié | « Pointage modifié », avec les deux heures |
| 5 | Côté administrateur, vérifier de nouveau | La chaîne se casse au bon endroit, avec le nom et les deux heures |
| 6 | Caméras : le téléphone filme la salle, le mur d'images le montre | L'image en direct, et le visionnage inscrit au registre |
| 6 bis | Paie : changer le salaire brut | La part du net, de la CNAS et de l'IRG, au dinar près |
| 7 | Couper Internet et changer de page | L'application continue |
| 7 bis | Avec un téléphone qui a déjà ouvert Nawba : `.\nawba.ps1 demo-fraude --totale`, puis « Témoins » | Le registre se dit intact, mais le téléphone refuse la réécriture |
| 8 | `.\nawba.ps1 demo-fraude --restore` | Le registre redevient intact |

La commande modifie la dernière arrivée du salarié SM-007. S'il vient de pointer
son arrivée, c'est donc ce pointage qui change.

## Montrer une école

`demo-jour` crée aussi un collège fictif de 32 élèves, dans une organisation
séparée. Son compte est `ecole@` suivi du domaine du compte administrateur
(`ecole@nawba.local` par défaut), avec le mot de passe donné à l'administrateur à
l'installation. Lancer la commande le jour même : les cours sont créés pour ce jour.

1. « Qui est là ? » : « 28 présents sur 32 » et les noms des quatre absents.
2. Appuyer sur « Présent » pour un élève.
3. « Écran de présence », sur le projecteur : sa plaque s'allume.

## Questions probables

**Les caméras surveillent-elles les salariés ?** Elles montrent un lieu en direct,
sans son, sans enregistrement et sans reconnaissance de visage. Elles ne servent
jamais au pointage. Chaque visionnage est inscrit avec son motif, et les salariés
de l'agence peuvent lire ce registre. Un usage réel demande une vérification au
regard de la loi 18-07.

**Est-ce une blockchain ?** Non. C'est la même idée de chaîne d'empreintes, dans
une simple table PostgreSQL, sans réseau, sans minage et sans monnaie.

**L'administrateur ne peut-il pas tout recalculer ?** Si, et la chaîne paraîtrait
alors correcte. Le reçu gardé par le salarié, signé avant, ne correspondrait plus.

**Et s'il possède aussi la clé de signature ?** Il pourrait signer un autre reçu.
Le salarié aurait toujours l'original : deux reçus signés et contradictoires pour
le même numéro prouvent qu'il y a eu une réécriture.

**Pourquoi MIT et pas la GPL ?** Voir [LICENCES.md](LICENCES.md). MIT est courte et
simple à réutiliser. L'AGPL protégerait mieux contre une version fermée en ligne.

**Les calculs de paie sont-ils officiels ?** Non. Les règles citent leurs sources,
et un comptable doit les relire avant un usage réel.

**Que se passe-t-il si quelqu'un pointe pour un collègue ?** Le registre conserve
fidèlement ce faux pointage. Il protège contre la modification, pas contre la
triche au moment de pointer.
