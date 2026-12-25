# Qui est là ?

La page `/roll-call` répond à trois questions : combien sont là, combien manquent, et qui manque. Elle sert à une école, un restaurant, une usine ou une entreprise. Un groupe est un service : une classe, une équipe, un atelier.

## Mise en route d'une école

1. Un administrateur ouvre « Qui est là ? », puis « Type d'établissement », et choisit « École ».
2. Il crée les classes (services) et inscrit les élèves dans leur classe.
3. Il crée un horaire dans la page Postes : jours et heures de cours, tolérance de retard.
4. De retour sur « Qui est là ? », il choisit l'établissement. La page indique combien d'élèves sont sans horaire ; il choisit l'horaire et le donne à une classe ou à tous.
5. Il recommence l'étape 4 après de nouvelles inscriptions. Les vacances se saisissent dans Jours fériés.

Sans horaire, une personne est « non attendue » : Nawba n'invente pas d'absence.

## D'où viennent les états

Les règles sont celles de la présence (`presenceOfDay`, `settledStatus`) : horaires, retards, congés approuvés, jours fériés, nuits. L'appel ne les recalcule pas.

| État | Sens |
| --- | --- |
| présent, en retard | une arrivée compte pour l'horaire du jour |
| absent | l'horaire a commencé, sans arrivée |
| attendu plus tard | l'horaire n'a pas commencé ; pas compté absent |
| en congé, non attendu | congé approuvé, jour férié, jour sans horaire |

`expected` comprend les personnes attendues plus tard. `present` comprend les retards et les personnes déjà reparties. Une personne venue sans être attendue reste « non attendue », avec son heure d'arrivée. Une nuit appartient au jour où elle commence.

## Appel

- « Présent » enregistre une arrivée manuelle ordinaire, à l'heure du serveur, scellée dans le registre avec son auteur. La page attend quatre secondes : on peut annuler.
- Possible aujourd'hui seulement, de deux heures avant le début de l'horaire jusqu'à sa fin.
- Deux personnes peuvent faire l'appel ensemble : une seule arrivée est écrite.
- « Les autres sont présents » laisse de côté les absents dont le motif est noté.
- Un pointage ne s'efface pas. Après une erreur, on ajoute une sortie dans Présence : les deux lignes restent visibles et la personne reste comptée comme venue.

## Motif d'absence

Une note par personne et par jour, modifiable, refusée pour une personne qui n'est pas absente. Le motif est volontairement vague : aucun diagnostic ne doit être écrit. Seuls les administrateurs, les RH et le responsable du lieu le voient. Le journal d'audit garde le motif et le nom de l'auteur, jamais le texte libre. Le texte n'est ni exporté ni imprimé.

## Droits

Administrateur et RH : toute l'organisation. Responsable : son lieu. Comptable et employé : refusés. Seul un administrateur change le type d'établissement.

## Limites

- Il n'existe pas de rôle « enseignant » limité à une classe : un enseignant qui fait l'appel a un compte de responsable et voit tout son établissement.
- Cacher une page du menu d'une école ne retire aucun droit : seul le menu change.
- La page se met à jour toutes les dix secondes, pas instantanément.

## API

| Route | Rôle |
| --- | --- |
| `GET /api/roll-call?branchId=&departmentId=&date=` | la liste d'un jour |
| `POST /api/roll-call/present` | arrivées, 200 personnes au plus ; répond `marked`, `already`, `closed`, et `own` pour un responsable qui se marque lui-même (rien n'est écrit) |
| `PUT /api/roll-call/absence` | motif d'une absence, jamais la sienne (403) sauf pour un administrateur |
| `GET`, `POST /api/roll-call/timetable` | personnes sans horaire ; leur donner un horaire |
| `PUT /api/organizations/kind` | type d'établissement |
