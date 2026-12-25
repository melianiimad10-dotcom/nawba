# Accès à mon dossier

La page « Accès à mon dossier » dit à chaque employé qui a ouvert son dossier, quelle
partie et quand. Elle montre la fonction de la personne, pas son nom.

## Ce qui est enregistré

| Partie | Routes de l'API |
| --- | --- |
| Profil | `GET /employees/:id`, et les réponses de `PATCH /employees/:id`, `POST /employees/:id/transfer` et `POST /employees/:id/status`, qui contiennent la fiche entière |
| Dossier RH | `GET /hr/:id/history`, appelée quand un élément est ouvert seul |
| Paie | `GET /payroll/employees/:id` et `GET /payroll/:id/history` |

- La ligne est écrite avant l'envoi des données. Si elle ne peut pas l'être, les
  données ne sont pas envoyées et la modification demandée n'est pas faite.
- La même personne qui rouvre la même partie dans les 15 minutes n'ajoute pas de
  ligne. Un changement de statut simultané à une autre ouverture peut en laisser deux.
- La fonction est celle du moment de l'ouverture.
- Une tentative refusée n'est pas une ouverture : elle n'apparaît pas.

## Ce qui n'est pas enregistré

- **Les listes de plusieurs personnes** : l'annuaire (`GET /employees`), la page RH et
  son export (`GET /hr`), le tableau de paie du mois (`GET /payroll`). Elles contiennent
  pourtant des coordonnées, des éléments RH avec leurs notes et des salaires. Une ligne
  par personne à chaque affichage rendrait le registre illisible. C'est sa principale
  limite.
- Les pointages, la présence, les rapports, les congés, les corrections, les heures
  supplémentaires, les postes et les comptes, même filtrés sur une personne.
- La création d'une fiche et l'enregistrement d'un élément RH : ces actions sont au
  journal d'audit.
- L'ouverture de son propre dossier.
- Les ouvertures antérieures à la migration 0016, et la lecture directe de la base ou
  d'une sauvegarde.

## Qui lit le registre

- L'employé : le sien, sans les noms (`GET /file-views/mine`).
- Un administrateur : celui d'un employé de son organisation, avec les noms, pour une
  vérification (`GET /file-views/employees/:id`, page `/file-views?employee=<id>`).
- Personne d'autre : ni responsable d'agence, ni RH, ni comptable.

## Protection

La base refuse de modifier, d'effacer ou de vider la table `employee_file_views`. Celui
qui administre la base elle-même peut lever cette protection : contrairement aux
pointages, ce registre n'est pas chaîné par empreintes.
