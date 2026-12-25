# Jours fériés

Sans cette liste, une personne prévue le 1er novembre et restée chez elle serait
comptée absente. La page « Jours fériés » corrige cela pour toute l'entreprise.

## La liste

- L'administrateur de l'entreprise et le responsable RH ajoutent et retirent des
  jours. Tous les autres la lisent. Chaque entreprise a la sienne.
- Un bouton propose les jours algériens à date fixe : 1er janvier, 12 janvier
  (Yennayer), 1er mai, 5 juillet, 1er novembre. Rien n'est enregistré sans accord.
- Les fêtes religieuses suivent la lune. Nawba ne calcule pas leur date : l'entreprise
  les ajoute après l'annonce officielle.
- **La liste proposée doit être vérifiée avec le texte officiel** (Journal officiel)
  avant un usage réel. Elle ne remplace pas un avis juridique.
- Chaque ajout et chaque retrait est inscrit au journal d'audit.

## Présence

- Une personne prévue sans pointage d'arrivée est en « Repos » : ni absente, ni en
  retard.
- Une personne qui vient garde ses pointages et le calcul normal, retard et départ
  oublié compris.
- Une nuit compte pour le jour où elle commence. La nuit du 31 octobre au 1er novembre
  n'est donc pas fériée, celle du 1er au 2 novembre l'est.
- Un jour férié pendant un congé approuvé s'affiche « Repos ». Les soldes de congé ne
  sont pas recalculés.

La règle est écrite une seule fois : `settledStatus` dans
`apps/api/src/attendance/attendance-period.ts`.

## Paie

- Le jour férié n'est plus compté dans les pointages à vérifier du mois. La retenue pour
  absence reste un montant saisi par le comptable : Nawba ne la remplit pas.
- **Aucune majoration n'est calculée pour le travail un jour férié.** L'entreprise
  vérifie la règle applicable et saisit une prime si elle est due.

## Modifier le passé

- Retirer un jour passé rend de nouveau absentes les personnes prévues sans pointage. La
  page le dit avant de confirmer.
- Le retrait est refusé dès qu'un bulletin du même mois est approuvé ou payé : il a été
  vérifié avec ce jour férié.
- L'ajout reste possible, mais un bulletin approuvé ne change jamais. La page nomme les
  mois concernés pour que le comptable vérifie les absences retenues.

## Équité

Un jour férié travaillé compte 1 point, comme un jour de week-end, et un seul si c'est
aussi un vendredi ou un samedi. Voir [FAIR_ROTA.md](FAIR_ROTA.md).

## Limites

- Nawba ne sait pas qui devait travailler un jour férié. Si cette personne ne vient pas,
  elle est en « Repos » et rien ne le signale.
- La liste vaut pour toute l'entreprise, pas pour une seule agence, et pour des journées
  entières.
