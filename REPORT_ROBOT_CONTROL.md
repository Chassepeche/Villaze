# Contrôle direct du robot et début de partie — 25 décembre 2026

## Architecture examinée

Le déplacement utilisait déjà une grille de 100 × 100 cases, `findPath`, le raccord à une case centrale avec `joinRoute`, `moveWorker` et une interpolation graphique indépendante. `Simulation.updateVillager` gérait le cycle affectation → déplacement → travail → livraison physique. Les ressources et affectations étaient validées dans les sauvegardes V5. La scène distinguait déjà le clic du glisser pour déplacer la caméra ; les travailleurs étaient sélectionnables et disposaient d’un cercle de sélection.

L’intégration réutilise ces mécanismes. Aucun nouveau système de pathfinding, aucune refonte du moteur, aucun asset ou timer supplémentaire.

## Comportement livré

- Sélection du robot par clic gauche, cercle de sélection existant et marqueur de destination.
- Clic droit bref sur une case libre : déplacement par le chemin existant. Le glisser droit, les flèches et les outils de construction conservent leurs contrôles.
- Clic droit sur un champ ou gisement : déplacement, travail, transport et livraison selon les règles actuelles. Les tâches répètent leur cycle jusqu’à annulation.
- Clic droit sur une foreuse ou moissonneuse : transport de son stock existant, sans accélérer sa production. Un entrepôt garde ses minimums et réservations. Un convoyeur chargé permet la récupération physique de son unité.
- Nouvel ordre validé : remplacement immédiat sans téléportation. Un ordre invalide laisse l’ordre précédent intact. Le travail partiel est réinitialisé ; les ressources déjà portées ne sont jamais perdues ni créditées à distance.
- Nouvelle tâche avec cargaison : livraison à la destination initiale avant le nouveau travail. Un déplacement peut suspendre la livraison ; son terme ou son annulation la reprend.
- Bouton « Revenir au mode automatique » : annulation et restauration de l’affectation automatique initiale si le site est encore disponible. Aucune place n’est réservée artificiellement. Un déplacement terminé rend également le contrôle à l’automatisation existante. Échap désélectionne sans annuler.
- Une destination devenue inaccessible annule l’ordre. Une destruction, un démontage ou le remplacement du champ par une machine libère la commande. Un stock vide attend sa production ; les gisements restent infinis, conformément au modèle existant.
- Le panneau indique la tâche, la productivité applicable, la cargaison, l’exemption alimentaire et les commandes disponibles.

## Économie et sauvegardes

Le seul nouveau paramètre économique est `CONFIG.robot.directWorkMultiplier = 2.5`. Il multiplie l’avancement du travail de récolte ou d’extraction du robot sous commande directe. Il ne multiplie ni la quantité récoltée, ni la marche, ni le transport, ni la cadence des machines, ni le travail des humains. Le robot en mode automatique garde sa productivité précédente.

Les coûts de construction, de recrutement, les capacités, les réservations, les besoins alimentaires, les impôts, le logement et les conditions du robot de secours restent identiques. Aucun robot supplémentaire n’est créé. Les tâches compatibles passent par `worksite`, les limites de travailleurs et les règles de production existantes ; aucune ressource ne peut être récoltée sur un terrain libre et aucun stock de machine n’est créé par la commande.

Un champ produit toujours 1 unité par cycle. Même sous commande directe, son travail de 3,2 s reste plus lent que la moissonneuse autonome à 2 s par unité, avant même d’ajouter les trajets. Le robot reste unique et ne peut assurer qu’une affectation à la fois ; les humains et les machines apportent le travail en parallèle et le passage à l’automatisation.

Le champ optionnel `Villager.robotCommand` persiste dans les sauvegardes V5 avec validation stricte. Les sauvegardes sans ce champ conservent leur comportement automatique. Les migrations précédentes restent en place. Le retour à l’automatisation ne supprime ni une cargaison ni sa destination. La récupération ponctuelle d’un convoyeur remet la commande dans un état cohérent dès le tick de prise pour permettre une sauvegarde immédiate.

## Mesure du premier recrutement

Protocole : quatre graines (1, 17, 42, 2026), robot initial en (18,21), construction à t=0 du même champ en (23,19), 200 or et 4 blés initiaux, coût du champ de 25 or, premier recrutement à 12 blés effectivement livrés. Pas d’accueil automatique de 60 s ni de temps de réflexion du joueur. Pas de modification des trajets. Résolution : 0,1 s.

| Mode | Temps jusqu’au recrutement disponible | Blé présent |
| --- | ---: | ---: |
| Modèle original du dépôt, avant intégration | 85,6 s | 12 |
| Nouveau modèle, affectation automatique | 85,6 s | 12 |
| Nouveau modèle, commande directe | 47,2 s | 12 |

Résultats identiques sur les quatre graines avec ce placement proche. Gain : **38,4 s**, soit **44,9 % d’attente en moins**. La marche et la livraison conservées expliquent que le gain global soit inférieur à un facteur 2,5. Pour des champs plus éloignés, le gain relatif sera moindre.

La référence a été vérifiée séparément en exécutant une copie temporaire du modèle original issu de Git, ensuite retirée. Le commit et les mesures sont conservés dans [balance.json](docs/robot-control/balance.json). Le parcours fonctionnel réel Playwright a permis de cliquer sur le premier recrutement au palier **48 s**, contrôlé chaque seconde : [mesure navigateur](docs/robot-control/browser-recruitment.json).

## Tests

- `npm run build` : réussi ; avertissement Vite sur la taille du bundle Phaser.
- `npm test` : **22 fichiers, 212 tests réussis**, dont 22 nouveaux tests pour les commandes, les cargaisons, les machines, les réserves, les sauvegardes et l’équilibrage.
- `npx playwright test tests/robot-control.spec.ts` : **4 scénarios réussis** dans Chromium : sélection/déplacement/remplacement/désélection/caméra ; production/livraison/rechargement ; obstacles/commandes incompatibles/construction/destruction ; recrutement réel.
- **59 scénarios Chromium réussis par lots**, soit les 55 scénarios existants et les 4 nouveaux. Lots : assets/automatisation/personnages/convoyeurs (**21**) ; jeu/maisons (**13**) ; interface (**3**) ; maintenance/mines/qualité de vie/robot/terrain (**22**). Aucun échec dans ces lots finaux. Le scénario du premier recrutement a aussi été relancé avec une vérification explicite de la création du sprite humain avant la capture : réussi.

`python3 scripts/test-convert-characters.py` et `python3 scripts/test-convert-conveyors.py` : **5 tests Python réussis**. `git diff --check` : réussi. Aucune dépendance ajoutée.

Les tests unitaires couvrent notamment les chemins contournant les obstacles, les déplacements fractionnaires interrompus, une case isolée, une destination occupée après l’ordre, la restitution de l’affectation initiale, les capacités de travailleurs, les multiplicateurs de récolte/fer/or, la livraison avant une nouvelle tâche, le déplacement chargé, la cadence des machines, les minimums alimentaires, les cibles détruites, l’impossibilité de commander un humain, l’absence de second robot et les sauvegardes anciennes ou malformées.

## Livrables

- [Guide d’utilisation, architecture et reproduction des mesures](docs/robot-control/README.md).
- [Sélection et destination](docs/robot-control/move-selected.png).
- [Récolte et bonus](docs/robot-control/harvest-bonus.png).
- [Livraison physique](docs/robot-control/physical-delivery.png).
- [Premier humain](docs/robot-control/first-human.png).

Les modifications et livrables de la mission précédente sur les convoyeurs sont conservés. Les captures historiques régénérées par les suites de régression ont été rétablies depuis la copie du début de mission. Seuls les nouveaux livrables du robot sont ajoutés.
