# Simulation d'absences

La page « Simulation d'absences » répond à une question : si ces personnes sont
absentes ces jours-là, quels horaires manquent de monde, et qui pourrait remplacer ?

Rien n'est enregistré. Le calcul se fait dans une transaction en lecture seule :
PostgreSQL refuse toute écriture jusqu'à la fin.

## Compter

Le responsable choisit l'agence, le premier jour (d'aujourd'hui à 90 jours), 1 à 14
jours et 0 à 30 personnes absentes. Pour chaque jour et chaque horaire :

- **prévus** : l'affectation qui a commencé le plus tard l'emporte, les jours de
  travail de l'horaire comptent, comme pour les pointages ;
- **présents** : prévus, moins les congés approuvés, moins les absences simulées ;
- **minimum** : sans réponse du responsable, c'est le nombre de prévus ce jour-là.
  Un congé déjà approuvé apparaît donc aussi comme un manque, même sans absence
  simulée.

Un jour férié ne demande personne, sauf si le responsable coche la case prévue. Les
affectations de ce jour comptent quand même comme du travail pour le repos : c'est le
choix le plus prudent.

## Remplacer

Une personne est possible si, d'après le planning :

- elle est active dans la même agence et déjà en poste ;
- elle n'est ni en congé, ni supposée absente, ni déjà au travail ce jour-là ;
- elle garde 11 heures de repos avant et après ;
- elle ne dépasse pas 6 jours de suite.

Les moins chargées en nuits et en week-ends viennent d'abord (voir `FAIR_ROTA.md`).
La page affiche les 10 premières, avec leur repos et leurs jours de suite. Si personne
ne convient, elle donne la raison la plus fréquente. Un congé est nommé « congé
approuvé » : ni son type ni son motif ne sont lus.

## La proposition d'ensemble

Prendre le premier nom de chaque liste pourrait casser une règle : la même personne
ferait une nuit puis le matin suivant. Nawba avance donc jour par jour et tient compte
des remplacements déjà proposés.

- Pour un jour donné, il remplit le plus de places possible, puis préfère les totaux
  les plus bas (algorithme hongrois).
- Sur toute la période, ce n'est pas forcément le meilleur choix : une personne
  proposée lundi peut manquer mardi.

C'est une aide, pas un ordre. Le responsable décide, demande à la personne, puis change
l'affectation dans « Postes ».

## Droits

Administrateur, responsable RH, et responsable d'agence pour sa seule agence. Un salarié,
un comptable, une autre agence ou une autre entreprise sont refusés par le serveur.

## Limites

- Le repos est calculé sur le planning, pas sur les pointages réels.
- Une demande de congé en attente ne compte pas.
- Les compétences et les préférences ne sont pas connues.
- Si deux affectations d'une personne commencent le même jour, une seule est retenue.
- Les heures de repos doivent être vérifiées par un juriste avant un usage réel.

## Vérifier

- `apps/api/src/staffing/staffing-rules.spec.ts` : 800 situations tirées au hasard,
  contrôlées par un calcul écrit à part, et 300 journées comparées à tous les choix
  possibles.
- `apps/api/test/staffing.integration.ts` : droits, congé, repos après une nuit, jour
  férié, et contenu de toutes les tables identique avant et après.
