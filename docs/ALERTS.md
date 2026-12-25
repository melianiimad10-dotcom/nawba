# Alertes : des pointages qui méritent une question

La page `/alerts` signale des pointages douteux, surtout le pointage à la place d’un collègue. Une alerte est une question. Elle ne bloque rien, ne sanctionne personne et n’est lue ni par le calcul des présences ni par la paie.

## Les règles

Il n’y a ni apprentissage automatique ni score. Tous les seuils sont dans `packages/shared/src/alerts/limits.ts`, les règles dans les fichiers voisins.

| Règle | Elle se déclenche quand | Ordre de lecture |
| --- | --- | --- |
| Un téléphone, plusieurs personnes | 3 personnes ou plus en 10 minutes | en premier |
| Deux agences trop éloignées | la distance en ligne droite demanderait plus de 110 km/h (à partir de 3 km) | en premier |
| Ses propres pointages saisis à la main | dès le premier | en premier |
| Téléphone partagé régulièrement | 2 personnes ou plus, au moins 3 jours chacune dans le mois | à vérifier |
| Beaucoup de saisies à la main | même responsable, même personne, 5 jours dans le mois | à vérifier |
| Ordre impossible | deux entrées en moins de 8 heures, une sortie sans entrée dans les 36 heures, une fin de pause sans début | à vérifier |
| Présence très longue | plus de 16 heures entre l’entrée et la sortie | à vérifier |
| Mêmes minutes | même minute d’entrée et de sortie, 8 jours dans le mois | pour information |
| Scans refusés | 5 dans la journée, sans compter les doubles gestes, les scans hors horaire ni les actions dans le désordre | pour information |

Pour éviter le bruit : une seule question par téléphone et par mois, par responsable, agence et mois, ou par personne et jour. Si les mêmes personnes déclenchent les deux règles sur le téléphone, une seule est affichée. Un simple oubli de sortie ne crée pas d’alerte.

Chaque alerte affiche les faits comptés, les pointages concernés et les explications innocentes à vérifier d’abord : téléphone familial, borne, tablette de l’entreprise.

## Reconnaître le même téléphone

Au premier pointage réussi, le serveur web dépose un cookie `nawba_device` : 32 octets tirés au hasard, `HttpOnly`, `SameSite=Lax`, `Secure` en production, un an. Ce n’est pas une empreinte de l’appareil : ni modèle, ni canvas, ni adresse, ni position.

L’API n’enregistre qu’un HMAC-SHA-256 de ce numéro, avec une clé dérivée de `JWT_SECRET` pour ce seul usage, et différent dans chaque organisation. Il est écrit dans la même transaction que le pointage. Un cookie absent ou abîmé n’empêche jamais de pointer. Un pointage fait hors ligne porte la marque du navigateur qui l’envoie ensuite.

**Pour l’effacer** : supprimer les cookies du site dans le navigateur. Le prochain pointage crée un nouveau numéro. Les empreintes déjà enregistrées restent, sans lien avec le nouveau numéro : les pointages et les alertes passés ne disparaissent pas.

## Conclure

- Un responsable choisit « expliqué » ou « confirmé » et écrit une note obligatoire. La conclusion est inscrite au journal d’audit dans la même transaction.
- Il n’y a qu’une conclusion par alerte, garantie par la base de données même si deux personnes répondent en même temps.
- Les alertes sont recalculées à chaque lecture ; seules les conclusions sont stockées. La clé d’une alerte dépend de la règle et des pointages, ou du mois pour les règles mensuelles. La conclusion reste donc attachée. Si des pointages s’ajoutent ensuite, la page le dit.
- Si un pointage saisi après coup supprime la cause, l’alerte n’est plus affichée. La conclusion reste dans la base et dans l’audit.

## Droits

| Qui | Ce qu’il voit | Ce qu’il peut faire |
| --- | --- | --- |
| Super administrateur, administrateur, RH | toute l’organisation | conclure |
| Responsable d’agence | les alertes limitées à son agence | conclure |
| Personne concernée | ses alertes, la note et la conclusion, sans aucun autre nom | lire |

Personne ne conclut sur une alerte qui le concerne, ni sur des pointages qu’il a saisis. Une alerte qui touche deux agences est réservée à l’organisation.

## Limites

- Changer de navigateur, passer en navigation privée ou effacer les cookies suffit pour ne pas être reconnu. L’absence d’alerte ne prouve rien.
- Deux personnes qui partagent un téléphone un ou deux jours ne déclenchent rien.
- Un pointage sur le web porte l’agence habituelle, pas un lieu vérifié. Une agence sans position est ignorée.
- Seuls les scans de code QR refusés sont enregistrés ; un badge NFC refusé ne laisse pas de trace.
- Changer `JWT_SECRET` change toutes les empreintes : les téléphones semblent nouveaux.
- Au-delà de 200 000 pointages lus, la page demande une période plus courte.
