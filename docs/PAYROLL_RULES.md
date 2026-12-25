# Règles de paie

Nawba calcule la paie avec des règles lisibles et vérifiables :
[`packages/shared/src/payroll/rules/dz-2026.json`](../packages/shared/src/payroll/rules/dz-2026.json).
Le même moteur tourne sur le serveur et dans le navigateur. Un salarié peut donc
recalculer sa fiche sans faire confiance au serveur.

> Nawba est un projet étudiant, pas un logiciel de paie certifié. Les points
> « à confirmer » doivent être validés par un comptable avant tout usage réel.

## Règles et sources

| Règle | Valeur | Source | État |
| --- | --- | --- | --- |
| Salaire minimum (SNMG) | 24 000 DA par mois | Décret présidentiel n° 26-01 du 7 janvier 2026 ; montant repris par le [CLEISS](https://www.cleiss.fr/docs/cotisations/algerie.html) | Vérifié (source secondaire) |
| Durée mensuelle | 173,33 h pour 40 h par semaine | Même décret, d’après la [presse](https://www.tsa-algerie.com/algerie-le-salaire-minimum-passe-a-24-000-da-effet-retroactif-des-le-1er-janvier/) | Vérifié (source secondaire) |
| CNAS | 9 % salarié, 25 % employeur, 0,5 % œuvres sociales | [CLEISS, 1er janvier 2026](https://www.cleiss.fr/docs/cotisations/algerie.html) | Vérifié (source secondaire) |
| Heures supplémentaires | Majoration d’au moins 50 % | [Loi n° 90-11](https://www.wipo.int/wipolex/edocs/lexdocs/laws/fr/dz/dz039fr.html), art. 32 | Vérifié |
| Temps partiel | Au moins la moitié de la durée légale | [Loi n° 90-11](https://www.wipo.int/wipolex/edocs/lexdocs/laws/fr/dz/dz039fr.html), art. 13 | Vérifié |
| Barème IRG, abattement et lissage | Voir ci-dessous | [Loi de finances 2022](https://www.sipri.org/sites/default/files/2023-05/20211230_mof_alg_loi_de_finance_2022.pdf), art. 31 (art. 104 du code des impôts directs), JO n° 100 du 30 décembre 2021 | Vérifié dans le texte de 2021 |
| Arrondis de l’IRG | Revenu aux 10 DA inférieurs, impôt au dixième de dinar | Pas constaté dans la table publiée par la DGI | À confirmer |
| Mois incomplet | Jours calendaires payés ÷ jours du mois | Convention choisie par Nawba | À confirmer |
| IRG d’un mois incomplet | Barème mensuel appliqué au revenu réel du mois | Choix de Nawba | À confirmer |

Le maintien du barème IRG en 2026 repose sur la presse. Le texte de la loi de
finances 2026 n’a pas été relu.

## Calcul

1. **Base retenue** = base à temps plein × taux d’activité × jours payés ÷ jours du mois.
2. **Heures supplémentaires** = base à temps plein ÷ 173,33 × heures × (100 % + majoration).
   Le temps partiel et l’arrivée en cours de mois ne réduisent pas ce taux horaire.
3. **Brut** = base retenue − absence + prime + heures supplémentaires.
4. **Imposable** = brut − CNAS salariale (9 %).
5. **IRG** : barème, puis abattement, puis lissage.
6. **Net** = imposable − IRG − avance.

### IRG mensuel

| Tranche mensuelle | Taux |
| --- | --- |
| Jusqu’à 20 000 DA | 0 % |
| 20 000 à 40 000 DA | 23 % |
| 40 000 à 80 000 DA | 27 % |
| 80 000 à 160 000 DA | 30 % |
| 160 000 à 320 000 DA | 33 % |
| Au-delà | 35 % |

- Aucun impôt jusqu’à 30 000 DA imposables.
- Abattement de 40 % de l’impôt, entre 1 000 et 1 500 DA.
- Moins de 35 000 DA : impôt × 137/51 − 27 925/8.
- Moins de 42 500 DA, salariés handicapés ou retraités du régime général :
  impôt × 93/61 − 81 213/41.

## Limites connues

- **Mois incomplet.** Une convention collective ou un employeur peut imposer les
  trentièmes, les jours ouvrables ou les heures. Le champ `proration.method`
  documente la méthode ; en changer demande aussi de modifier le moteur.
- **Temps partiel.** Le SNMG est contrôlé sur la base à temps plein. L’assiette
  minimale CNAS d’un temps partiel n’est pas contrôlée.
- **Départ en cours de mois.** Il n’est pas calculé automatiquement.
- **Montants saisis.** Le recalcul vérifie les opérations, pas la base, la prime,
  l’absence, l’avance ni les heures approuvées.

## Après décembre 2026

Les règles ont été relues jusqu’à `reviewedThrough` (2026-12). Ensuite, les
dernières règles connues restent appliquées, avec un avertissement à l’écran et
`rulesConfirmed: false` dans la fiche.

Pour une nouvelle loi :

1. copier le fichier JSON sous un nouveau nom, avec un nouvel `id` et un nouveau
   `effectiveFrom` ;
2. vérifier chaque valeur et chaque source ;
3. l’ajouter à la fin de `RULES` dans `packages/shared/src/payroll/rules.ts` ;
4. ajouter des cas issus de la table officielle dans `calculation.spec.ts`.

Si la loi ne change pas, avancer seulement `reviewedThrough`. Ne jamais modifier
les valeurs d’un fichier déjà utilisé : les anciennes fiches se vérifient avec lui.

## Fiches déjà émises

Les fiches `DZ-2026-monthly-v1` ne sont jamais réécrites. Elles sont lues comme
un temps plein sur un mois complet et se recalculent au centime près. Les
nouvelles portent l’identifiant `DZ-2026-monthly-v2`.

La formule des heures supplémentaires garde volontairement l’ordre des
opérations d’origine. Lorsque le résultat tombe exactement sur un demi-centime,
elle peut donner un centime de moins que l’arrondi mathématique. La corriger
rendrait certaines anciennes fiches fausses à la vérification.

## Historique

La base de données enregistre chaque version d’une fiche dans
`payroll_revisions` et refuse sa modification ou sa suppression. Le comptable et
l’administrateur la consultent avec `GET /api/payroll/:id/history` : auteur,
date, statut et différences avec la version précédente.

## Vérifier soi-même

- Dans l’application : « Recalculer sur cet appareil » sur une fiche.
- Dans le code : `npx jest --config apps/api/jest.config.js --rootDir apps/api src/payroll`.
