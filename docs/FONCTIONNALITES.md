# Toutes les fonctions de Nawba

42 fonctions. Ce document est produit à partir de la page « Guide » de l'application
(`apps/web/lib/guide`) : modifiez les textes là-bas.

## Pointer et suivre

### Commencer en 5 étapes

Prépare Nawba pour une école, un restaurant, une usine ou une entreprise. Les mots et les pages changent selon le choix.

1. Choisir le type d’établissement
2. Ajouter le lieu
3. Créer les groupes et les personnes
4. Donner un horaire à chacun
5. Choisir comment noter les arrivées

**À savoir :** La page reste en haut du menu tant qu’une étape manque. Sans horaire, Nawba ne sait pas qui est attendu.

Pour : Super administrateur, Administrateur de l'entreprise. Page `/start`.

### Qui est là ?

Combien de personnes sont là, combien manquent, et leurs noms, par classe, équipe ou atelier.

1. Choisir un groupe
2. Appuyer sur Présent pour chaque personne arrivée
3. Noter la raison d’une absence
4. Imprimer ou exporter la liste

**À savoir :** Une personne sans horaire n’est jamais comptée absente. Une arrivée notée par erreur ne s’efface pas : on a 4 secondes pour l’annuler.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/roll-call`.

### Écran de présence

Un écran 3D à projeter : chaque personne est une plaque qui s’allume à son arrivée.

1. Ouvrir l’écran sur l’ordinateur du projecteur
2. Montrer ou masquer les noms
3. Appuyer sur Plein écran
4. Toucher un groupe pour l’agrandir

**À savoir :** Il montre les arrivées, pas les départs. Le motif d’une absence n’est jamais affiché.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/wall`.

### Pointer avec le téléphone

Le salarié scanne le code QR de l’agence ou touche une pastille NFC. L’entrée ou la sortie est enregistrée.

1. Ouvrir Scanner QR / NFC
2. Viser le code affiché à l’entrée
3. Lire la confirmation

**À savoir :** Un collègue peut prêter son téléphone : Nawba protège l’enregistrement, pas la sincérité du geste.

Pour : tout le monde. Page `/scan`.

### Codes QR et NFC des agences

Chaque agence a son code signé, de courte durée. L’actualiser annule le précédent.

1. Choisir l’agence
2. Actualiser le code
3. L’afficher ou le télécharger
4. Contrôler les scans refusés

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/qr`.

### Pointer sans Internet

Sans connexion, le pointage reste dans le téléphone et part au retour du réseau, sans doublon.

1. Pointer depuis Mon espace
2. Laisser l’application se synchroniser

**À savoir :** Un pointage refusé à la synchronisation doit être régularisé par le responsable.

Pour : tout le monde. Page `/me`.

### Saisir un pointage

Un responsable enregistre une entrée, une sortie, une pause ou une sortie temporaire.

1. Ouvrir Présence
2. Trouver l’employé
3. Choisir l’action

**À savoir :** Toujours scellé comme « manuel », avec le compte qui l’a saisi. Jamais à l’avance.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/attendance`.

### Tableau de bord

La journée en une frise : prévu, présent, pause, retard, absence.

1. Choisir la date et l’agence
2. Toucher une personne pour le détail

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence, Comptable. Page `/dashboard`.

### Notifications

La cloche annonce les demandes, les réponses, une sortie non enregistrée, et un contrat ou un document à échéance.

1. Appuyer sur la cloche
2. Ouvrir la page concernée
3. Tout marquer comme lu

**À savoir :** Une sortie est signalée quatre heures après la fin de l’horaire, quand elle ne peut plus être pointée. Pas d’e-mail ni de SMS.

Pour : tout le monde. Page `/notifications`.

### Centre de contrôle

Un écran plein cadre : carte des agences, pointages en direct, état du registre, caméras.

1. Ouvrir Centre de contrôle
2. Passer en plein écran
3. Choisir une agence sur la carte

**À savoir :** Si les données n’arrivent plus, l’écran le dit et affiche leur heure.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/control`.

### Rapports de présence

Heures travaillées, retards, absences et sorties manquantes sur une période.

1. Choisir les dates, l’agence ou l’employé
2. Afficher
3. Exporter en CSV ou Excel

**À savoir :** 500 employés et 10 000 pointages au plus par rapport.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence, Comptable. Page `/reports`.

### Rejouer la journée

Une journée enregistrée se rejoue sur la carte, avec les mêmes chiffres que le tableau de bord.

1. Ouvrir Centre de contrôle
2. Choisir Rejouer et le jour
3. Lancer la lecture
4. Régler la vitesse ou déplacer le curseur

**À savoir :** Montre les pointages, pas les caméras. 500 employés au plus.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/control`.

## Planifier

### Horaires et affectations

Des horaires de jour ou de nuit, avec pause, minutes de grâce et jours travaillés.

1. Créer un horaire pour une agence
2. L’affecter à un employé avec une date de début
3. Le terminer quand il change

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/shifts`.

### Équité des nuits et week-ends

Compte qui a pris les nuits et les week-ends, puis propose un partage plus équilibré.

1. Voir les points de l’équipe
2. Indiquer le nombre de personnes par horaire
3. Lire la proposition
4. L’appliquer ou non

**À savoir :** Le partage est calculé semaine par semaine. Un salarié voit sa part, sans aucun nom.

Pour : tout le monde. Page `/fairness`.

### Échanges de postes

Deux collègues échangent leurs postes de 1 à 7 jours. Le collègue accepte, puis un responsable décide.

1. Choisir les jours
2. Choisir le collègue
3. Lire l’avant et l’après
4. Envoyer la demande

**À savoir :** Refusé si le repos de 11 heures, les 6 jours de suite ou un congé ne sont pas respectés.

Pour : tout le monde. Page `/swaps`.

### Simulation d’absences

Montre les horaires qui manqueraient de monde si certaines personnes étaient absentes, et qui pourrait remplacer.

1. Choisir l’agence et les jours
2. Cocher les absents
3. Lire les manques et les remplaçants possibles

**À savoir :** Rien n’est enregistré : le responsable décide et demande à la personne.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/staffing`.

### Jours fériés

Un jour férié ne compte pas comme une absence. Qui travaille ce jour garde ses pointages.

1. Choisir l’année
2. Proposer les dates fixes
3. Ajouter les fêtes religieuses à la main

**À savoir :** La liste doit être vérifiée avec le texte officiel. Aucune prime n’est calculée.

Pour : tout le monde. Page `/holidays`.

## Demander

### Congés

Demande de congé avec le solde restant, puis réponse du responsable.

1. Ouvrir Mon espace, Congés
2. Choisir le type et les dates
3. Suivre la réponse

Pour : tout le monde. Page `/me`.

### Heures supplémentaires

Le salarié déclare des minutes en plus. Une fois approuvées, la paie les propose.

1. Ouvrir Mon espace, Heures supplémentaires
2. Indiquer la date, la durée et la raison

Pour : tout le monde. Page `/me`.

### Corrections de pointage

Un oubli se corrige par une demande. Le pointage d’origine n’est jamais modifié : un autre s’ajoute.

1. Demander la correction avec un motif
2. Le responsable décide
3. Les deux restent visibles

Pour : tout le monde. Page `/me`.

### Décider des demandes

Corrections, congés et heures supplémentaires au même endroit.

1. Ouvrir Demandes
2. Lire le motif
3. Approuver ou refuser avec une note

**À savoir :** Une demande ne se décide qu’une fois. Un responsable d’agence ou RH ne décide pas de la sienne.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/requests`.

## Payer

### Préparer la paie

Fiche mensuelle avec CNAS, IRG, temps partiel, entrée en cours de mois et heures supplémentaires.

1. Ouvrir le mois
2. Préparer le brouillon
3. Vérifier les anomalies de présence
4. Approuver
5. Enregistrer le paiement

**À savoir :** Un comptable doit relire les règles. Nawba n’envoie pas d’argent.

Pour : Super administrateur, Administrateur de l'entreprise, Comptable. Page `/payroll`.

### Comprendre sa fiche de paie

Chaque ligne montre sa formule et sa source. Le téléphone peut refaire le calcul seul.

1. Ouvrir Paie
2. Toucher une ligne
3. Lancer la vérification
4. Consulter les versions

Pour : tout le monde. Page `/payroll`.

### Simulateur de salaire

Un schéma montre où va chaque dinar, du brut au net.

1. Changer le salaire brut
2. Lire la part de la CNAS, de l’IRG et du net

**À savoir :** Une simulation ne crée aucune fiche.

Pour : Super administrateur, Administrateur de l'entreprise, Comptable. Page `/payroll`.

## Gérer les personnes

### Employés

Fiche, agence, service, contrat et statut de chaque personne.

1. Ajouter un employé
2. Modifier sa fiche
3. Le transférer dans une autre agence

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/employees`.

### Agences et services

Les lieux de travail et leurs services, placés sur la carte par wilaya.

1. Créer une agence
2. Choisir la wilaya
3. Ajouter les services

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Responsable d'agence. Page `/branches`.

### Gestion RH

Recrutement, contrats, intégration, documents, formations, évaluations, matériel et départs, avec échéances.

1. Choisir une rubrique
2. Créer un dossier
3. Suivre les étapes et les dates

**À savoir :** Les notes internes restent réservées aux RH et aux administrateurs.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH. Page `/hr`.

### Comptes et rôles

Six rôles décident de ce que chacun voit. Chaque changement est inscrit au journal.

1. Créer le compte
2. Choisir le rôle
3. Le relier à un employé
4. Envoyer un lien si le mot de passe est perdu

Pour : Super administrateur, Administrateur de l'entreprise. Page `/users`.

## Vérifier et se protéger

### Preuves de pointage

Le salarié télécharge un reçu signé pour chaque pointage et peut le vérifier sans Nawba.

1. Ouvrir Preuves de pointage
2. Télécharger la preuve
3. La garder hors du serveur

Pour : tout le monde. Page `/ledger`.

### Vérifier tout le registre

Recalcule la chaîne entière et désigne le pointage modifié, avec les deux heures.

1. Ouvrir Preuves de pointage
2. Vérifier toute la chaîne
3. Garder le point de contrôle signé

**À savoir :** Une réécriture totale ne se voit qu’avec un reçu gardé dehors ou un téléphone témoin.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable RH, Comptable. Page `/ledger`.

### Journal des actions

Qui a changé quoi, et quand : comptes, rôles, décisions, horaires, lieux.

1. Choisir un sujet et des dates
2. Afficher
3. Ouvrir Détails pour voir l’avant et l’après

**À savoir :** Il se lit seulement. Les fiches de paie ont leur propre historique.

Pour : Super administrateur, Administrateur de l'entreprise. Page `/audit`.

### Téléphones témoins

Chaque téléphone garde l’empreinte du registre et vérifie que le nouveau prolonge l’ancien, même si tout a été réécrit.

1. Ouvrir Nawba de temps en temps
2. Lire l’état de son téléphone
3. Comparer le code avec un collègue

**À savoir :** Protège à partir de la première ouverture. Une restauration légitime déclenche aussi l’alarme et doit être expliquée.

Pour : tout le monde. Page `/witness`.

### Alertes expliquées

Signale les pointages douteux comme des questions : même téléphone pour plusieurs personnes, deux villes trop vite, saisies répétées.

1. Lire les faits
2. Vérifier les explications possibles
3. Parler à la personne
4. Conclure avec une note

**À savoir :** Une alerte n’est pas une preuve, et l’absence d’alerte non plus.

Pour : tout le monde. Page `/alerts`.

### Accès à mon dossier

Dit quelle fonction a ouvert le profil, un élément RH ou la paie du salarié, et quand.

1. Ouvrir Accès à mon dossier

**À savoir :** Les listes de plusieurs personnes ne sont pas enregistrées.

Pour : tout le monde. Page `/file-views`.

### Mes données

Le salarié télécharge une copie de ce que Nawba garde sur lui, dans un format ouvert.

1. Ouvrir Mes données
2. Confirmer avec le mot de passe
3. Garder le fichier en lieu sûr

**À savoir :** Ce que Nawba ne montre pas au salarié, comme les notes RH, est signalé mais pas inclus.

Pour : tout le monde. Page `/my-data`.

### Sécurité du compte

Mot de passe, double vérification par téléphone, et appareils connectés à déconnecter à distance.

1. Activer la double vérification
2. Noter les codes de secours
3. Déconnecter un appareil perdu

Pour : tout le monde. Page `/security`.

## Caméras

### Caméras en direct

Le magasin, l’entrée ou le dépôt en direct, de 1 à 9 images.

1. Choisir un motif
2. Regarder
3. Agrandir une caméra

**À savoir :** Ni son, ni enregistrement, ni reconnaissance de visage.

Pour : Super administrateur, Administrateur de l'entreprise, Responsable d'agence. Page `/cameras`.

### Installer une caméra

Une caméra IP du réseau, ou un téléphone qui filme.

1. Ouvrir Caméras, Gérer
2. Ajouter la caméra et sa zone
3. Confirmer que les personnes sont informées
4. Scanner le code pour filmer avec un téléphone

**À savoir :** La conformité à la loi 18-07 doit être vérifiée avant un usage réel.

Pour : Super administrateur, Administrateur de l'entreprise. Page `/cameras/manage`.

### Registre des caméras

Chaque visionnage est inscrit avant la première image : qui, pourquoi, combien de temps.

1. Ouvrir Registre des caméras

**À savoir :** Le salarié voit la fonction, pas le nom.

Pour : tout le monde. Page `/cameras/register`.

## Serveurs

### Serveurs

État de l’application, de la base, du serveur vidéo et des sauvegardes, toutes les 5 secondes.

1. Ouvrir Serveurs
2. Agir si un service n’est plus vert

Pour : Super administrateur. Page `/system`.

### Sauvegardes

Une copie chiffrée par jour, relue pour vérifier. Les 14 dernières sont gardées.

1. Vérifier la dernière copie
2. La copier sur un autre disque
3. Garder les clés à part

**À savoir :** Une copie restée sur le même PC ne protège pas du vol ni du feu.

Pour : Super administrateur. Page `/system`.

### Nawba en boîte

Toute l’application sur un PC de l’entreprise, sans abonnement. Internet ne sert qu’à l’installation et aux mises à jour.

1. Installer Docker
2. Lancer nawba.ps1 start ou nawba.sh start
3. Installer le certificat sur les téléphones

Pour : Super administrateur.
