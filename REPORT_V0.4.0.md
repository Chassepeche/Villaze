# Villaze V0.4.0 — compte rendu technique

## Périmètre livré

- Convoyeurs physiques mixtes blé/fer, coût fixe 2 fers par case, remboursement 1 fer, une case par seconde et une ressource par case. Tracé cardinal continu à la souris, virages, raccourcissement, coût et validité avant validation, annulation et construction atomique. Caméra au bouton droit pendant le tracé. Les travailleurs traversent les convoyeurs.
- Fusions avec conservation de la sortie principale et arbitrage circulaire équitable. Saturation, reprise et rotation simultanée des boucles pleines, y compris avec une entrée externe en attente. Aucun croisement indépendant, pont ou répartiteur.
- Suppression individuelle à vide, récupération manuelle explicite d’une ressource avant démolition, sans crédit multiple.
- Bras mécaniques indépendants, 1 × 1, coût 5 fers, remboursement 3 fers, cycle complet d’une seconde. Prise atomique, mouvement animé, dépôt puis retour ; conservation de la ressource si la sortie est indisponible. Rotation R, filtres et alternance blé/fer. Connexions par toute case compatible de l’emprise des bâtiments.
- Moissonneuse superposée au champ conservé : 150 or + 50 fers, un blé en deux secondes, stockage 20. Production arrêtée à saturation, reprise après retrait. Transporteurs et bras partagent le stock sans duplication. Les agriculteurs libérés conservent leur livraison ; suppression à stock vide et restauration du champ.
- Cinq gisements infinis déterministes dans les cinq bandes demandées ; ajout rétrocompatible des gisements manquants sans déplacer les anciens bâtiments ni les anciens gisements.
- Repas individuels physiques toutes les 30 secondes, recherche multi-destination selon le chemin praticable, réservation exclusive, travail suspendu et cargaisons conservées. Robots exemptés. Grâce individuelle de 90 secondes incluant le trajet, décès et pertes de cargaisons comptabilisés, robot de secours conservé.
- Entrepôts de capacité 40 avec minimum alimentaire 0–40, réservations et stocks exportables affichés. Export = stock moins le plus grand du minimum et du réservé, jamais leur somme. Les humains peuvent consommer le minimum.
- Panneaux des nouveaux équipements et états alimentaires, rendu provisoire jouable sans nouveaux PNG, prise en charge des sprites facultatifs et interpolation indépendante du pas de simulation.
- Schéma de sauvegarde 4, migration des schémas 1/2/3, reprise des transferts et déplacements alimentaires. Pause masquée et absence de progression hors ligne conservées.

Aucune valeur existante de production, déplacement, fiscalité, recrutement ou coût de construction n’est changée. La consommation passe explicitement du prélèvement global à la visite physique ; le délai de famine passe du mécanisme global aux délais individuels demandés. Le temps de marche vers un repas ne ralentit pas artificiellement la cadence économique : un repas retardé n’efface pas le temps écoulé vers les repas suivants. Le tableau des valeurs figure dans README.md.

## Architecture

La simulation reste indépendante de Phaser. `Simulation` orchestre la production, les travailleurs et les ports `takeAt` / `putAt`. Toute prise retire immédiatement la ressource à sa source ; tout dépôt vérifie l’espace avant de créditer la destination. Le crédit à l’hôtel de ville intervient uniquement au dépôt effectif, ou lors de l’action explicite de récupération manuelle.

`ConveyorNetwork` maintient un index de 10 000 cases et des tampons réutilisés. Chaque tick calcule les intentions, choisit une entrée par destination à partir d’un curseur sauvegardé, résout les dépendances et applique les mouvements simultanément. Les cycles occupés sont identifiés avant résolution : ils peuvent tourner sans qu’une entrée externe bloque indéfiniment le circuit. Les rotations forcées n’effacent pas l’équité des entrées lorsqu’une place redevient disponible. Aucun objet ne parcourt plusieurs cases au même tick ; l’ordre du tableau des convoyeurs ne détermine pas les arbitrages.

Les réservations alimentaires sont indexées par bâtiment et reconstruites depuis les états des humains à la restauration. Le trajet alimentaire est séparé du trajet de travail ; affectation, cargaison, destination et progression restent dans le travailleur. Les accès alimentaires sont mis en cache et invalidés après modification des obstacles. Une recherche de chemin multi-destination choisit la réserve réellement la plus proche ; une recherche infructueuse est espacée de deux secondes.

Le rendu capture les positions avant chaque tick et interpole ensuite les travailleurs, ressources et bras. Les convoyeurs statiques sont mis en cache par blocs de 16 × 16 cases et reconstruits après modification de la topologie. Les objets PNG sont réutilisés et leur visibilité dépend de la caméra. Le HUD conserve les éléments HTML inchangés et protège les champs en cours de saisie. Les nouveaux panneaux sont isolés dans `src/ui/panels.ts`.

## Fichiers

Fichiers créés :

- `src/game/automation.ts`, `src/game/food.ts`, `src/game/logistics-renderer.ts`.
- `src/ui/panels.ts`.
- `src/game/automation.test.ts`, `src/game/food.test.ts`, `src/game/integration.test.ts`, `src/game/performance.test.ts`, `src/game/benchmark.test-helpers.ts`.
- `tests/automation.spec.ts`.
- `public/assets/logistics/.gitkeep` (répertoire vide destiné aux futurs PNG).
- `REPORT_V0.4.0.md`.

Fichiers modifiés :

- `src/game/model.ts`, `config.ts`, `storage.ts`, `scene.ts`, `asset-catalog.ts`, `asset-renderer.ts`.
- `src/main.ts`.
- `src/game/model.test.ts`, `balance.test.ts`, `mining.test.ts`, `map.test.ts`, `test-helpers.ts`.
- `tests/game.spec.ts`, `assets.spec.ts`, `qol.spec.ts`.
- `package.json`, `package-lock.json` : version 0.4.0, aucune nouvelle dépendance.
- `README.md`, `ASSETS.md`.

La suppression préexistante de `LifeChanger` et les PNG non suivis déjà présents dans `public/assets/terrain/` sont laissés intacts. Aucun asset propriétaire n’a été généré, réécrit, déplacé ou redimensionné. Le style clair et les préférences de quadrillage existants restent conservés ; les modifications graphiques de l’autre ordinateur ne sont pas reproduites.

## Validation

L’audit initial V0.3.2 a passé 73 tests Vitest, 18 scénarios Chromium et la compilation avant implémentation.

La suite V0.4.0 conserve tous les tests historiques compatibles et ajoute les contrôles suivants :

| Groupe ajouté | Vérifications |
| --- | --- |
| Convoyeurs et machines | Coûts/refund, atomicité, obstacles, tracé continu et retour, vitesse/virages, mélange, saturation/reprise, boucles pleines, équité des jonctions avec entrées externes, déterminisme, passage des travailleurs, prise/dépôt/filtre/rotation/débit des bras, concurrence machine-travailleur, amélioration du champ et cargaisons |
| Alimentation | Réserve la plus proche par trajet réel, réservations concurrentes, consommation seulement à l’arrivée, minimum et réservation sans double soustraction, interruption/reprise, cargaisons, changement d’affectation, réserve absente/inaccessible, famine individuelle et décès en trajet, robots exemptés, concurrence bras-travailleur-repas, cadence économique, sauvegarde alimentaire |
| Intégration | Trois chaînes demandées, deux productions fusionnées, rechargement pendant transfert, migration V0.3.2, conservation exacte et repas locaux pendant 30 minutes simulées |
| Performance | Deux minutes avec 100 travailleurs, 1 100 convoyeurs et 100 bras ; sauvegarde valide avant/après, aucune perte de cargaison ni décès |
| Chromium | Construction réelle à la souris, R rapide, parcours/retour/annulation, coût et dépenses, caméra/zoom, trois chaînes, filtre et recharge, réservation et minimum, récupération/démolition, annulation hors canevas, sprites logistiques facultatifs et rotations, charge complète |

Adaptations intentionnelles des tests historiques :

- Le schéma attendu passe de 3 à 4 et les nouveaux mondes/migrations attendent cinq gisements au lieu de trois.
- Les vérifications de nourriture attendent désormais l’arrivée physique ; réapprovisionner un stock n’efface pas instantanément la faim à distance. Les humains ayant le même repas manqué peuvent mourir simultanément après leur grâce individuelle.
- Le scénario agricole soutenable utilise le robot et un humain, conformément au nouveau départ et au risque de suspendre toute l’agriculture si tous les agriculteurs ont faim. Les assertions de survie et croissance limitée sont conservées ; des scénarios séparés contrôlent explicitement la famine des humains.
- La sélection du travailleur migré utilise sa position réellement interpolée à l’écran, au lieu de coordonnées périmées tirées de la sauvegarde.
- Les interceptions de modules dans les tests Chromium acceptent le suffixe de cache Vite. Les tests de repas utilisent une horloge figée explicitement avancée ; les PNG de contrôle restent uniquement des données en mémoire.

Résultats de la validation complète :

| Commande / contrôle | Résultat |
| --- | --- |
| `npm test` | **115 tests réussis, 12 fichiers, aucun échec** |
| `npm run test:browser` | **25 scénarios Chromium réussis, aucun échec**, 3,3 minutes |
| `npm run build` | **Réussite** : TypeScript strict puis Vite, 24 modules |
| Compilation générée | JS 1 276,15 ko (354,19 ko gzip), CSS 1,78 ko ; avertissement de taille Phaser uniquement |
| Simulation prolongée | **30 minutes simulées**, conservation exacte avant/après restauration, chaînes de fer et blé et repas locaux |
| Vérification visuelle | Captures inspectées : chaîne de fer, moissonneuse et repas, jonction, vue d’ensemble du benchmark ; les nouveaux PNG sont testés avec des images de contrôle en mémoire |
| Vérification du diff | `git diff --check`, sans erreur |

Aucun test supprimé ni assertion de conservation, de débit ou de croissance limitée affaiblie. Les sept nouveaux scénarios Chromium complètent les 18 historiques.

## Mesures de performance

Benchmark isolé de simulation : 1 200 ticks de 100 ms, 100 travailleurs (99 humains, un robot), 1 100 convoyeurs dont 1 000 en boucles occupées, 100 bras, 12 moissonneuses, cinq foreuses, 80 entrepôts, plusieurs chaînes et transporteurs actifs. Après deux minutes, les 100 travailleurs sont présents et les pertes de cargaison restent nulles.

| Mesure isolée Vitest | Durée |
| --- | --- |
| Tick médian | **1,30 ms** |
| Tick au 95e percentile | **3,01 ms** |
| Maximum observé | **38,56 ms** |

Les exécutions concurrentes avec Chromium ont donné environ 2,3–2,4 ms de médiane et 6,5–6,9 ms au 95e percentile, ce qui montre l’effet de la charge de l’environnement.

Le benchmark navigateur mesure 120 images en vue d’ensemble avec les mêmes équipements, après 25 secondes d’échauffement simulé. Le coût CPU de mise à jour et l’intervalle entre images sont mesurés séparément. La durée CPU ne comprend pas toute la rastérisation du navigateur.

| Dernière suite Chromium | Médiane | 95e percentile |
| --- | --- | --- |
| Mise à jour CPU, charge V0.4 | **2,90 ms** | **5,80 ms** |
| Intervalle entre images, charge V0.4 | **81,50 ms** | **107,10 ms** |
| Intervalle entre images, scénario historique à 60 travailleurs | 73,40 ms | 119,20 ms |
| Mise à jour CPU, scénario historique à 60 travailleurs | 0,70 ms | 2,20 ms |

Phaser utilise WebGL. L’inspection du contexte du même Chromium indique **ANGLE / Vulkan / SwiftShader Device (Subzero)**, un rendu logiciel. Le test terrain historique seul mesure 47,60 ms de médiane et 63,30 ms au 95e percentile entre images. Le rendu logiciel est donc déjà coûteux avant la nouvelle charge ; aucun résultat n’est présenté comme un affichage à 60 images/s.

Ces chiffres sont des observations de cet environnement Linux et Chromium sans interface ; ils ne garantissent pas 60 images/s sur tous les matériels. Le rendu logiciel est sensiblement plus lent que la simulation, y compris dans les scénarios historiques sans convoyeurs. Un contrôle sur le matériel graphique du propriétaire reste nécessaire pour conclure sur la fluidité réelle avec accélération matérielle.

## Compatibilité des sauvegardes

La clé `villaze-v01` est conservée. Les schémas 1 et 2 suivent leur migration historique avant l’extension 3 → 4. Les humains existants reçoivent un état alimentaire normal avec un premier repas dans 30 secondes. Aucun humain existant n’est supprimé ou converti en robot. Les anciens gisements conservent leurs identifiants, coordonnées et affectations ; deux nouveaux gisements sont ajoutés lors de la migration, puis sauvegardés. Les entrepôts reçoivent un minimum alimentaire nul.

Les ressources en transit gardent leur identifiant, type et progression. La validation refuse un même identifiant deux fois, les stocks hors capacité et les réservations supérieures au blé physique. Les tests comparent les états avant/après une restauration et après poursuite de simulation, tant pour les transferts que pour les repas. La simulation prolongée contrôle les stocks globaux, stocks locaux, bras, convoyeurs et cargaisons contre la production totale attendue.

## Assets à dessiner manuellement

Tous sont facultatifs. Les gabarits exacts sont :

| Chemin | Dimensions | Référence |
| --- | --- | --- |
| `public/assets/buildings/harvester.png` | 96 × 64 px | Transparent, superposé au champ 3 × 2 |
| `public/assets/logistics/conveyor-straight.png` | 32 × 32 px | Entrée sud, sortie nord |
| `public/assets/logistics/conveyor-corner.png` | 32 × 32 px | Entrée ouest, sortie nord ; symétrie pour l’autre virage |
| `public/assets/logistics/conveyor-merge.png` | 32 × 32 px | Sortie nord, entrées sud/est/ouest |
| `public/assets/logistics/inserter-base.png` | 32 × 32 px | Socle, source sud et sortie nord |
| `public/assets/logistics/inserter-arm.png` | 16 × 32 px | Bras seul, pointe nord, pivot inférieur central |
| `public/assets/resources/wheat.png` | 16 × 16 px | Ressource indépendante centrée |
| `public/assets/resources/iron.png` | 16 × 16 px | Ressource indépendante centrée |

ASSETS.md précise transparence, pivots, rotations, symétries, dimensions affichées et réutilisation des anciens `*-cargo.png`. Aucun ancien chemin contractuel n’est renommé. Aucun PNG n’est obligatoire pour jouer.

## Limites et commandes

- La fluidité GPU réelle reste à vérifier sur l’ordinateur du propriétaire ; les mesures de rendu logiciel ne constituent pas une validation à 60 images/s.
- Une carte historique exceptionnellement saturée peut imposer un gisement hors de sa bande cible. Si aucune case accessible n’existe, la migration préserve les gisements existants sans détruire une construction ; elle ne régénère pas à chaque chargement.
- Les bras concurrents ont une priorité stable par identifiant. L’équité demandée concerne les jonctions et l’alternance des types de ressources, pas une priorité configurable entre bras et travailleurs.
- Le retour sur tracé sert à raccourcir ; fermer une boucle se fait en raccordant le dernier segment à une case déjà construite.
- Les remboursements concernent les convoyeurs et bras ; aucun remboursement de moissonneuse n’est spécifié. La démolition générale des anciens bâtiments reste inchangée.
- LocalStorage conserve une seule partie par origine, sans coordination entre plusieurs onglets. Les moyennes économiques redémarrent après chargement ; les ressources physiques sont persistées.
- L’avertissement Vite sur la taille du bundle Phaser est conservé. Aucune préparation de déploiement.

```sh
npm ci
npm run dev
npm test
npx playwright install chromium
npm run test:browser
npm run build
npx vitest run src/game/performance.test.ts --reporter=verbose --silent=false
```

Travail réalisé exclusivement sur `main`. Aucun reset, clean, commit ou push effectué.
