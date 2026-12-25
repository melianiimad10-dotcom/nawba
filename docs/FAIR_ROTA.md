# Nuits et week-ends partagés équitablement

La page « Équité » répond à deux questions : qui a travaillé les nuits et les
week-ends, et qui devrait prendre les prochains.

## Compter

- Les chiffres viennent des pointages, sur les 84 derniers jours.
- Une nuit compte 1 point, un jour de week-end (vendredi ou samedi) 1 point. Une
  nuit de vendredi compte donc 2 points.
- Un jour férié travaillé compte 1 point, comme un jour de week-end. Un vendredi férié
  ne compte pas deux fois. Les semaines proposées suivent la même règle
  (voir [PUBLIC_HOLIDAYS.md](PUBLIC_HOLIDAYS.md)).
- Une présence compte comme une nuit si elle contient au moins 3 heures entre 21 h
  et 5 h.
- Une arrivée sans départ n'est pas comptée : sa durée est inconnue.
- Pour un nouveau, les jours d'avant son arrivée comptent à la moyenne de l'équipe.
  Sans cela, il recevrait toutes les nuits.

## Proposer

Le responsable choisit une date, un nombre de semaines et le nombre de personnes par
horaire. Pour chaque semaine, Nawba compare tous les partages permis et garde celui
qui rapproche le plus les totaux (algorithme hongrois, somme des carrés la plus
basse). Il avance semaine par semaine : ce n'est donc pas toujours le meilleur
partage possible sur toute la période.

Règles jamais enfreintes par la proposition :

- 11 heures de repos entre deux journées, aussi d'une semaine à l'autre ;
- 6 jours de travail de suite au plus ;
- aucun horaire pendant un congé approuvé ;
- un seul horaire par personne et par semaine.

Si une place ne peut pas être remplie, elle est affichée comme manquante.

## Appliquer

Rien n'est enregistré avant l'accord du responsable. Le serveur recalcule alors le
planning et le refuse s'il diffère de celui qui a été lu. Il devient des affectations
ordinaires, et la décision est inscrite au journal d'audit.

Les personnes dont l'horaire change déjà pendant la période ne sont pas modifiées.

## Ce que voit un salarié

Ses propres chiffres, la moyenne, le minimum et le maximum de l'équipe. Aucun nom.

## Limites

- Les points sont un choix, pas une vérité : ils se changent dans
  `packages/shared/src/rota/rules.ts`.
- Les préférences personnelles ne sont pas prises en compte. Un jour férié absent de
  la liste de l’entreprise compte comme un jour ordinaire.
- Les heures de nuit et les temps de repos doivent être vérifiés par un juriste avant
  un usage réel.
- Une application ne s'annule pas en un clic : les affectations se terminent une par
  une dans « Postes ».
