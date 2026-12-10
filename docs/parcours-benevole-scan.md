# Parcours d'un bénévole aux postes de scan

Document de conception, à relire avant tout code. Awa est un personnage inventé.

- **Décidé** : règle fixée avec l'équipe.
- **Proposé** : idée à confirmer ou à changer (liste à la fin).

## Qui fait quoi

| Qui | Rôle |
|---|---|
| PCO et comité technique | Acceptent, refusent ou convoquent à une rencontre les candidats bénévoles (seuls à décider) |
| Commission Logistique | Répartit les bénévoles déjà acceptés à la disposition d'un comité ou d'une catégorie |
| Comité technique | Voit tous les bénévoles scanner, crée les postes, les attribue, planifie, enregistre le matériel, suit les scans |
| Bénévole | Scanne, uniquement à son poste |

Les responsables de catégorie, les PCO et le comité technique peuvent aussi scanner, avec un poste attribué (décidé). Ils gardent leurs pages d'administration (décidé).

## Les postes de scan

Le comité technique décide qui scanne quoi (décidé). Il y a donc des postes séparés :

| Poste | Ce qu'il scanne |
|---|---|
| Entrée | Les arrivées uniquement |
| Sortie | Les départs uniquement |
| Repas | Les repas, avec des horaires fixés à l'attribution |
| Matériel | La remise et le retour d'équipement |
| Présence formation | La présence des participants et du formateur à une formation précise |

Un bénévole a un poste à la fois (proposé).

## Étape 1 : devenir bénévole

1. Awa s'inscrit sur le site avec son **matricule**. Son inscription est vérifiée avec les listes du PCO, comme pour les participants (décidé). Le sexe n'est pas une question du formulaire ; il est repris de ces listes (décidé) et visible par tous ceux qui voient les bénévoles (décidé).
2. Un PCO ou le comité technique peut lui demander une rencontre, puis l'accepte ou la refuse (décidé).
3. Acceptée, elle reçoit son badge bénévole par e-mail.

**Rencontre groupée** (décidé) : un PCO ou le comité technique coche plusieurs candidats, saisit la date et le lieu une seule fois, et tous reçoivent la convocation.

## Étape 2 : être mise à disposition

La Logistique répartit les bénévoles déjà acceptés (décidé) : elle place Awa à la disposition d'un comité ou d'une catégorie, avec un ou plusieurs rôles (décidé) :

| Rôle | Sens |
|---|---|
| Sécurité | Travaille avec la commission Sécurité |
| Repas | Travaille sur la restauration |
| Bénévole de catégorie | Travaille pour une catégorie |
| Scanner | Peut recevoir un poste de scan |

Awa peut cumuler plusieurs rôles, par exemple "Repas" et "Scanner". Le comité technique voit **tous les bénévoles qui ont le rôle Scanner, quel que soit leur rattachement** (comité ou catégorie), et leur attribue des postes de scan (décidé).

Si Awa essaie de scanner sans le rôle Scanner :

> Vous n'avez pas de poste de scan. Passez voir la commission Logistique.

## Étape 3 : recevoir un poste et un planning

Le comité technique choisit Awa dans la page "Postes de scan" et lui attribue un poste avec un **planning** : jours et plages horaires (décidé : un poste n'est pas permanent, il suit un planning). Pour le poste Repas, il indique les **horaires des repas** au même moment (décidé).

Hors planning ou sans poste :

> Vous n'avez pas de poste de scan en ce moment. Passez voir le comité technique.

**Planning** (proposé) : une ligne par plage, par exemple "Awa, poste Entrée, samedi de 07:00 à 12:00". Un bénévole peut avoir plusieurs plages et plusieurs postes dans la journée, à tour de rôle ; un seul poste est actif à un instant donné. Le comité technique peut modifier ou retirer une plage à tout moment.

**Rappel** (décidé) : si le planning n'est pas respecté, le bénévole et le comité technique sont prévenus **par e-mail**. Proposé : un rappel part si Awa n'a effectué aucun scan 15 minutes après le début de sa plage (délai modifiable).

**Mauvais contexte** (décidé) : Awa a le contexte "petit-déjeuner" mais scanne à midi.
1. Son scan n'est pas enregistré.
2. Elle reçoit un message : "Rendez-vous au service technique pour changer de contexte."
3. Elle reçoit aussi, **sur son écran** (décidé), un message pour **rediriger la personne** vers un autre bénévole qui a le contexte "déjeuner", afin de ne pas la faire attendre. L'application cherche en base les bénévoles de service sur ce créneau avec le bon contexte et affiche leurs noms.
4. Le comité technique est prévenu.

## Étape 4 : ouvrir son écran

Awa se connecte sur le sous-domaine admin avec son compte. Elle voit son poste, le bouton **Scanner** et **ses derniers scans**. Aucune page d'administration (proposé).

| Couleur | Sens | Enregistré |
|---|---|---|
| Vert | Accepté | Oui |
| Orange | Déjà fait ou incohérent | Non |
| Rouge | Refusé | Non |

## Poste Entrée

| Situation | Résultat |
|---|---|
| Première entrée de la journée | Vert : "Entrée enregistrée" |
| Nouvelle entrée sans sortie entre les deux (décidé) | Orange : "Déjà entré à 08:12" |
| Entrée après une sortie (décidé) | Vert : nouvelle entrée |
| Invité (décidé) | Vert : entrée autorisée |
| Badge désactivé | Rouge : "Badge désactivé" |
| QR inconnu | Rouge : "Badge non reconnu" |

## Poste Sortie

| Situation | Résultat |
|---|---|
| Sortie après une entrée | Vert : "Sortie enregistrée" |
| Sortie sans entrée | Orange : "Aucune entrée enregistrée" (proposé) |
| Badge désactivé ou inconnu | Rouge |

La journée repart à zéro à 5 h, heure d'Abidjan (décidé).

## Poste Repas

Les horaires des repas (matin, midi, soir) sont **les mêmes pour tous les bénévoles Repas** (décidé). Le bénévole reçoit un contexte (petit-déjeuner, déjeuner ou dîner) à l'attribution ; hors de ce contexte, voir "Mauvais contexte" plus haut.

| Situation | Résultat |
|---|---|
| Entrée enregistrée aujourd'hui, premier passage du créneau | Vert : "Repas validé" |
| Pas d'entrée enregistrée aujourd'hui (décidé) | Rouge : "Aucune entrée enregistrée" |
| Deuxième passage du même créneau (proposé) | Orange : "Déjà servi à 12:40" |
| Invité (décidé) | Rouge : "Ce badge ne donne pas droit au repas" |
| En dehors des horaires | Rouge : "Aucun repas en cours" |
| Badge désactivé ou inconnu | Rouge |

## Poste Matériel

**Seul le chef d'équipe reçoit le matériel** (décidé). Seul son badge est scanné ; les autres membres ne sont jamais scannés pour du matériel.

**Les objets ont un QR par type d'élément**, pas un par exemplaire (décidé) : par exemple "kit catégorie technologie", "t-shirt". Le comité technique enregistre lui-même les types qui auront un QR (décidé).

**La quantité n'est jamais saisie** (décidé) :
- le kit : un kit par équipe ;
- les t-shirts : autant que de membres de l'équipe, calculé automatiquement.

Le chef d'équipe est repéré par la donnée "chef" de l'équipe (décidé).

**Remise** (proposé) :

1. Awa scanne le badge du chef d'équipe.
2. Elle scanne le QR du type d'élément.
3. Vert : "Kit technologie remis à Koffi (équipe Alpha)" ; pour les t-shirts : "5 t-shirts remis (5 membres)".

**Retour** (proposé) :

1. Awa scanne le badge du chef d'équipe.
2. Elle scanne le QR du type.
3. Elle indique si l'élément est en bon état ou défectueux.

**Défectueux** (décidé) : l'élément ne sort pas du stock. Une notification signale qu'il existe des objets défectueux, avec le décompte. La commission Logistique, le comité technique et les PCO le voient.

**Remplacement** (décidé) : une seule remise par type et par équipe. Si le chef rend un élément défectueux, l'écran propose à Awa : "Remettre un autre élément du même type à cette équipe ?". Si oui, la remise est enregistrée comme un remplacement, et c'est la seule façon d'obtenir un second exemplaire.

| Situation | Résultat |
|---|---|
| Badge scanné qui n'est pas celui d'un chef d'équipe | Rouge : "Seul le chef d'équipe reçoit le matériel" |
| Type déjà remis à cette équipe, sans retour défectueux | Orange : "Déjà remis à cette équipe à 09:15" |
| Retour défectueux | Vert, puis proposition de remplacement |
| Retour d'un type non remis à cette équipe | Orange : "Cette équipe n'a rien reçu de ce type" |
| Type de QR inconnu | Rouge : "Élément non reconnu" |

## Poste Présence formation

Les formations sont créées par les **responsables de catégorie** (décidé). Les participants de la catégorie sont notifiés par e-mail ; le SMS ou WhatsApp via Brevo pourra être ajouté plus tard (à étudier : offre et coût côté Brevo).

Ce poste est rattaché à **une formation précise** :

1. Le comité technique crée le poste pour la formation concernée et l'attribue à certains bénévoles.
2. La formation concernée est notifiée de l'existence du poste.
3. Awa scanne les badges des participants et celui du formateur : la présence est enregistrée pour cette formation.

Tous les participants peuvent assister à toute formation (décidé) : aucune vérification d'inscription, seulement un badge valide.

| Situation | Résultat |
|---|---|
| Participant de la formation | Vert : "Présence enregistrée" |
| Déjà scanné pour cette formation | Orange : "Déjà présent à 10:02" |
| Badge désactivé ou inconnu | Rouge |

## Imprévus

| Problème | Que faire (proposé) |
|---|---|
| QR illisible | Chercher la personne par son nom |
| Pas d'internet | L'écran indique que rien n'est enregistré ; noter sur papier |
| Erreur de scan | Awa ne supprime rien ; le comité technique corrige, avec un motif |
| Téléphone prêté à un autre bénévole | Awa se déconnecte d'abord : chaque scan porte le nom de son auteur |
| Poste retiré | Message de l'étape 3 |

## Où vont les données

| Rôle | Présences | Repas | Matériel |
|---|---|---|---|
| Comité technique | Tout | Tout | Tout |
| PCO | Tout | Tout | Tout |
| Logistique | Total des présents | Tout | Tout |
| Responsable de catégorie | Les équipes de sa catégorie | Non | Non |
| Sécurité | Entrées et sorties | Non | Non |
| Communication | Chiffres globaux | Non | Non |
| Bénévole | Ses propres scans | Ses propres scans | Ses propres scans |

## Décisions prises

1. Le comité technique décide qui scanne les entrées et qui scanne les sorties.
2. Les horaires de repas sont les mêmes pour tous les bénévoles Repas ; chaque bénévole a un contexte de repas.
3. Il faut une entrée enregistrée pour manger.
4. Seuls les chefs d'équipe reçoivent du matériel ; seul leur badge est scanné.
5. Le comité technique enregistre les éléments à QR ; un QR par type d'élément.
6. Aucune quantité saisie : un kit par équipe, autant de t-shirts que de membres.
7. Un poste suit un planning ; rappels et mauvais contexte notifient par e-mail le bénévole et le comité technique.
8. Mauvais contexte : scan refusé, retour au service technique, et la personne est redirigée vers un bénévole au bon contexte.
9. Poste Présence formation rattaché à une formation, attribué à certains bénévoles.
10. Objet défectueux : reste au stock, notification avec décompte, visible de la Logistique, du comité technique et des PCO.
11. Les responsables qui scannent gardent leurs pages d'administration.

12. Tous les participants peuvent assister à toute formation.
13. Mauvais contexte : message sur l'écran, avec les noms des bénévoles de service au bon contexte.
14. Matériel : une remise par type et par équipe, sauf remplacement après un retour défectueux.
15. Un bénévole peut tenir l'entrée puis la sortie (ou d'autres postes) à tour de rôle, tant que le comité technique les lui attribue.

16. Planning : une ligne par plage (poste, jour, début, fin), rappel par e-mail 15 minutes après le début si aucun scan.
17. T-shirts défectueux : un scan par t-shirt abîmé, chaque scan propose un remplacement, aucune quantité saisie.

18. Seuls les PCO et le comité technique acceptent, refusent ou convoquent les candidats bénévoles ; la rencontre peut être groupée.
19. Le bénévole s'inscrit avec son matricule, vérifié avec les listes du PCO comme les participants.
20. La Logistique répartit les bénévoles déjà acceptés ; elle ne voit pas les candidatures.
21. Rôles d'un bénévole, cumulables : sécurité, repas, bénévole de catégorie, scanner (liste connue à ce jour, extensible).
22. Le comité technique voit tous les bénévoles scanner, quel que soit leur rattachement, et leur attribue les postes de scan.

23. Le sexe vient des listes du PCO, qui le contiennent.

## À confirmer

Rien : la conception du parcours est complète.

## À prévoir avant la réalisation

- La partie bénévoles n'est pas encore en ligne et ses tables ne sont pas dans la base.
- Les tables du matériel (types, stock, mouvements) et des séances de formation n'existent pas encore.
- Le chef d'équipe : le schéma prévu contient `equipe.id_chef` et un rôle chef/membre par membre. Le nom exact de la colonne en production est à vérifier (lecture seule) avant de coder.
- Les notifications par e-mail réutiliseront l'envoi d'e-mails existant.
- La mise à disposition, les postes, les plannings et les rappels sont nouveaux : un script SQL sera à lancer.
- Le journal des scans en base n'a pas de colonne matériel ni quantité : il faudra l'étendre ou créer une table dédiée.
