# Contrôle direct du robot

## Utilisation

1. Construire un champ selon les règles normales.
2. Sélectionner le robot par clic gauche : un cercle souligne sa position.
3. Cliquer droit sur le champ pour récolter et livrer avec le bonus de travail ×2,5, ou sur le terrain pour se déplacer.
4. Cliquer droit ailleurs pour remplacer immédiatement l’ordre. Le glisser droit continue de déplacer la caméra ; les outils de construction prennent la priorité.
5. Le panneau affiche la tâche, la productivité applicable et la cargaison. Le marqueur carré indique la cible de la commande sélectionnée.
6. « Revenir au mode automatique » annule l’ordre et reprend l’affectation précédente, si elle existe encore et dispose d’une place. Échap ou un clic sur le terrain désélectionne le robot sans annuler son ordre.

Un déplacement se termine à l’arrivée puis rend le contrôle à l’automatisation existante. Une tâche de travail répète le cycle normal travail/livraison jusqu’à annulation. Le travail partiel est réinitialisé à chaque changement de commande. Les ressources déjà portées sont conservées : une nouvelle tâche attend leur livraison à la destination initiale, tandis qu’un déplacement peut la suspendre. L’annulation reprend la livraison physique.

Les champs et gisements utilisent leur travail normal, accéléré pour ce robot seulement. Les gisements sont infinis dans le modèle actuel. Les foreuses et moissonneuses gardent leur cadence : le robot y est transporteur. Un stock de machine vide entraîne une attente, sans création de ressources. Les entrepôts conservent leurs minimums et réservations alimentaires. Les maisons, l’hôtel de ville et les bâtiments en démontage refusent les ordres de travail. Un convoyeur chargé permet la récupération physique d’une unité ; une case de convoyeur vide reste une destination de déplacement.

## Architecture

- `robot-command.ts` : union typée optionnelle `move` / `work` avec mémorisation de l’affectation automatique initiale.
- `Simulation.commandRobot` : vérification atomique du robot, de la cible, de l’éligibilité existante, des places et du chemin. Un refus conserve l’ordre précédent.
- `Simulation.automateRobot` : annulation et restauration d’une affectation encore valide ; conservation de la cargaison et de la destination de livraison.
- `Simulation.updateRobotCommand` : déplacement avec `findPath`, `joinRoute`, `moveWorker` existants ; le travail et les livraisons passent ensuite par `updateVillager`.
- Une seule multiplication de `v.work` pour les récoltes/extractions sous ordre direct ; les humains et les cadences des machines ne changent pas.
- `VillageScene` : distinction clic droit bref / glisser ; sélection, interpolation et cercle existants réutilisés ; marqueur de destination dans le Graphics partagé. Aucun timer ou nouvel asset.
- `panels.ts` / `main.ts` : tâche actuelle, coefficient applicable, exemption alimentaire, aide et retour automatique.
- `storage.ts` : validation stricte du champ optionnel dans les sauvegardes V5 ; aucune conversion destructive ni progression hors ligne.

L’affectation automatique mémorisée ne réserve pas de place. Si le site a disparu, est en démontage ou est complet, le robot redevient libre. Les actions existantes de désaffectation ou de remplacement d’un champ par une moissonneuse libèrent également l’ordre manuel. Les routes sont recalculées avec le mécanisme existant d’invalidation lors d’une construction. Une destination devenue inaccessible annule l’ordre sans perdre la cargaison.

## Équilibrage et reproduction

Paramètre unique : `CONFIG.robot.directWorkMultiplier = 2.5` dans `src/game/config.ts`.

```bash
npm run build
npm test
npx vitest run src/game/robot-balance.test.ts --reporter=verbose --disableConsoleIntercept
npx playwright test tests/robot-control.spec.ts
```

Le benchmark construit à t=0 un champ en (23,19), garde le robot initial en (18,21) et mesure le premier instant où `growthError()` autorise le recrutement. Même capital, même champ à 25 or, même coût de 12 blés, mêmes trajets, mêmes quantités. Pas de délai de réflexion ou de saisie du joueur, pas d’accueil automatique de 60 s. Pas de ressource créditée avant livraison. Résolution : 0,1 s.

Résultat sur les graines 1, 17, 42 et 2026 : **85,6 s avant / 47,2 s en commande directe**, soit **38,4 s gagnées et 44,9 % d’attente en moins**. Le modèle d’origine du dépôt a été mesuré séparément pour confirmer la référence de 85,6 s. Les données et le commit de référence sont dans [balance.json](balance.json).

Le scénario réel Playwright clique sur le robot, le champ puis le bouton de recrutement : disponibilité observée au palier **48 s**, contrôlée chaque seconde. Voir [browser-recruitment.json](browser-recruitment.json). La différence avec 47,2 s vient de l’échantillonnage et du passage par les frames de l’application.

Le gain diminue pour des champs éloignés, car la marche et la livraison ne sont pas accélérées. Le robot reste unique, affecté à une tâche à la fois. Les humains assurent le travail et le transport en parallèle à leur cadence actuelle. Aucun coût, rendement par récolte, besoin alimentaire, logement ou secours n’est modifié.

## Captures

- [Déplacement et sélection](move-selected.png).
- [Récolte et bonus](harvest-bonus.png).
- [Livraison physique](physical-delivery.png).
- [Premier humain](first-human.png).
