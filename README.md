# Villaze — V0.4.4

Jeu de gestion agricole et logistique sur navigateur : Phaser, TypeScript, Vite et LocalStorage. Aucun backend.

## Installation et lancement

Node.js 22.12+ (ou 24/26) et npm.

```sh
npm ci
npm run dev
```

Ouvrir l’adresse locale affichée par Vite, généralement http://localhost:5173.

## Mining & Exploration V0.4.4

Les nouvelles parties contiennent sept gisements de fer espacés et un gisement d’or lointain. Un gisement de fer reste proche du départ. Le placement et les formes rocheuses dépendent uniquement de la seed ; les réglages sont regroupés dans `CONFIG.mining`.

La foreuse reconnaît le minerai de sa case. L’or circule avec les transporteurs, bras et convoyeurs, puis devient de la monnaie à sa première réception dans un entrepôt ou à l’hôtel de ville. Son débit limité complète les impôts. Les anciennes cartes gardent leurs gisements et leurs infrastructures, sans ajout automatique d’or.

Validation et limites : [REPORT_V0.4.4.md](REPORT_V0.4.4.md).

## Interface nocturne V0.4.3

Thème sombre permanent : fond extérieur bleu nuit `#091729`, panneaux industriels à angles droits, boutons en relief, sélection cyan et couleurs cohérentes pour l’or, le blé et le fer. Le HUD conserve des colonnes et des éléments DOM stables lorsque les quantités changent. Les coûts manquants sont signalés en rouge ; les outils restent sélectionnables pour préparer un placement. Réinitialiser ouvre une confirmation sombre, annulable avec Échap ou « Conserver la partie ».

La palette est centralisée dans les variables CSS de `src/style.css` ; Phaser y lit ses couleurs d’interface. Pixelify Sans est embarquée via `@fontsource/pixelify-sans` (graisses 400, 600 et 700), sans requête vers Google Fonts. Les descriptions utilisent 16 px, les aides et coûts 15 px, les boutons 17 px, les compteurs 18 px, les titres 21 px et le logo 28 px.

Le zoom reste compris entre 0,2× et 3×. Chaque axe se centre automatiquement quand la carte tient dans la vue ; les autres restent contraints au monde, avec maintien du zoom sous le curseur lorsque les limites le permettent. Le redimensionnement préserve le centre de vue puis recalcule les contraintes. La grille reste masquée par défaut et conserve les préférences explicites ; son tracé actif est plus discret.

Aucun changement des textures, de la génération du terrain, des assets PNG existants ou des mécaniques du jeu. Captures et contrôles aux résolutions 1366 × 768, 1920 × 1080 et 2560 × 1440 dans [le rapport V0.4.3](REPORT_V0.4.3.md).

## Apparences des maisons

Chaque maison choisit une apparence parmi les PNG 64 × 64 disponibles (`house.png`, `house-1.png`… actuellement 16 variantes), avec des chances égales. Le choix reste fixe et est sauvegardé ; les anciennes maisons sont migrées de façon déterministe. Une texture manquante utilise un repli sans effacer le choix initial. Le coût de 40 or, la capacité de 4 habitants et le hasard du gameplay restent inchangés.

Pour ajouter une variante, déposer le prochain `house-N.png` dans `public/assets/buildings/` puis recharger en développement ou reconstruire en production. Voir [ASSETS.md](ASSETS.md) pour le contrat et [la galerie de contrôle](docs/house-variations/gallery-zoom-2.png).

## Terrain naturel V0.4.2

Prairie nocturne bleu nuit : huit textures PixelLab extraites localement, sans bordures, avec zones denses, clairières, poches humides et rares fleurs ou végétaux lumineux. Quatre champs de Value Noise multi-échelle indépendants sont dérivés de la seed sauvegardée. La couverture cible est de 45 / 20 / 15 / 8 / 7 / 4 / 0,7 / 0,3 %, sans effet sur la simulation.

Les transitions choisissent des pixels des textures originales avec un dithering déterministe. Aucun flou, animation ou calcul de bruit pendant les frames. Le terrain est précalculé dans 16 blocs de 32 × 32 cases au maximum, en nearest-neighbor. Les sauvegardes existantes bénéficient du nouveau rendu sans migration supplémentaire (schéma 5 conservé). Gisements, économie, trajets et logistique restent indépendants.

Les réglages et le catalogue sont dans `src/game/terrain-catalog.ts`, la génération dans `terrain.ts`, la composition des pixels dans `terrain-raster.ts` et l’intégration Phaser dans `asset-renderer.ts`. Les anciens PNG restent disponibles comme replis. Voir [ASSETS.md](ASSETS.md) et le [rapport V0.4.2](REPORT_V0.4.2.md), avec captures et mesures.

## Commandes de jeu

La carte mesure 100 × 100 cases de 32 pixels. Déplacer la caméra avec les flèches ou par glissement ; pendant la construction, utiliser le bouton droit. La molette zoome de 0,2× à 3× autour du curseur, sans agrandir l’interface. Cliquer sur un bâtiment, gisement, convoyeur ou travailleur pour consulter ses actions. Le quadrillage est masqué par défaut ; toute préférence explicitement enregistrée est conservée. Un placement le rend temporairement visible. Échap ou Annuler quitte un outil. Les entrepôts conservent leur numéro et leurs coordonnées dans les listes de destinations.

Pour contrôler le robot : le sélectionner par clic gauche, puis cliquer droit sur une case libre pour le déplacer ou sur un champ/gisement/machine pour lui donner une tâche compatible. Le glisser droit garde le contrôle de la caméra. Un nouvel ordre remplace le précédent ; le bouton « Revenir au mode automatique » l’annule et reprend l’ancienne affectation si elle reste disponible. Échap désélectionne sans interrompre le travail. Le marqueur indique la cible de la commande.

La récolte et l’extraction sous commande directe bénéficient de ×2,5 (`CONFIG.robot.directWorkMultiplier`). Les tâches de production répètent le cycle travail/livraison jusqu’à annulation. Une nouvelle tâche conserve et livre d’abord toute cargaison déjà transportée ; un ordre de déplacement peut interrompre cette livraison sans perdre la cargaison. Les machines gardent leur cadence et les stocks, réservations alimentaires, capacités et livraisons restent physiques.

Pour les convoyeurs : choisir l’outil, maintenir le bouton gauche, tracer puis relâcher pour construire. Les cases intermédiaires sont complétées automatiquement, même lors d’un déplacement rapide. Revenir sur le tracé le raccourcit. Les flèches indiquent la sortie, le coût total s’affiche avant validation, le vert et le rouge indiquent la validité. Un tracé invalide ou trop cher n’entraîne aucune dépense. Échap ou sortir du canevas annule un tracé en cours. Une jonction conserve la sortie du convoyeur déjà présent. Pour fermer une boucle, tracer les segments puis raccorder le dernier au premier par un second tracé. R tourne l’orientation du bras à construire et celle d’un convoyeur isolé ; une ligne suit son tracé.

## Début de partie et économie conservée

Une nouvelle partie commence avec un robot, aucun humain, un hôtel de ville, 200 or, 4 blés et aucun fer. Avec un champ en (23, 19), le premier recrutement est disponible après 85,6 s en affectation automatique ou 47,2 s sous commande directe (mesures de simulation, trajet et livraison inclus). Le capital initial permet de construire sans attendre d’impôts. Les robots ne mangent pas, ne paient pas d’impôts et n’utilisent pas de logement humain. Les humains conservent leur cadence de travail et nécessitent nourriture et logement. Ils assurent les tâches en parallèle ; le robot initial reste unique.

Les recrutements manuels et automatiques créent des humains pour 12 blés fixes, à condition d’avoir une place libre et aucun humain affamé. Seul le blé non réservé de l’hôtel de ville peut financer le recrutement. Une maison ajoute quatre places. Tous les coûts restent fixes, indépendamment de la population et du nombre de bâtiments.

| Valeur existante | V0.3.2 → V0.4.0 |
| --- | --- |
| Maison / champ | 40 or / 25 or, inchangés |
| Entrepôt | 50 or, capacité partagée 40, inchangés |
| Foreuse | 100 or + 20 fer ; 1 fer/s ; stockage 20, inchangés |
| Récolte (cadence de base) | 1 blé / 8 s, deux travailleurs maximum, inchangés |
| Extraction (cadence de base) | 1 fer / 4 s, inchangée |
| Impôts | 1 or / humain / 20 s, inchangés |
| Recrutement / accueil automatique | 12 blés / 60 s, inchangés |
| Nourriture / grâce de famine | 1 blé / humain / 30 s ; 90 s, désormais individuels et physiques |
| Transport par travailleur | Jusqu’à 5 ressources par trajet, inchangé |
| Secours à population totale nulle | Un robot gratuit après 60 s, inchangé |

Le temps de déplacement s’ajoute toujours au travail. Toutes les valeurs figurent dans `src/game/config.ts`. Le bonus du robot en commande directe est distinct de ces cadences de base. Voir [le rapport du contrôle du robot](REPORT_ROBOT_CONTROL.md).

## Fer, machines et transport humain

Cinq gisements infinis sont générés avec une seed sauvegardée. Distances de Manhattan depuis l’origine de l’hôtel de ville : 4–9, 10–20, 20–35, 35–55 et 55–95 cases. Ils sont libres et accessibles. Les anciennes cartes gardent leurs bâtiments et gisements ; deux emplacements supplémentaires sont recherchés sans déplacer les anciens. En cas d’occupation exceptionnelle d’une bande, la recherche s’étend aux autres cases accessibles.

Affecter un mineur à un gisement pour extraire puis transporter le fer. Une foreuse se construit exclusivement sur un gisement ; elle remplace son exploitation manuelle et conserve les cargaisons déjà chargées. Elle produit sans travailleur, s’arrête à 20 fers et reprend après retrait. Jusqu’à quatre travailleurs transportent son minerai.

Une **moissonneuse** coûte **150 or et 50 fers**, s’installe sur un champ existant et produit **1 blé toutes les 2 secondes**, jusqu’à **20 blés**. Le champ reste sous la machine et ne produit plus manuellement. Les agriculteurs sont libérés sans perdre leurs cargaisons. Affecter des transporteurs ou utiliser un bras pour vider la machine ; elle reprend automatiquement après retrait. Sa suppression est autorisée seulement à stock vide et rend le champ exploitable. Aucun remboursement de moissonneuse n’est prévu.

Choisir une destination de livraison dans le panneau d’un champ, gisement ou machine : hôtel de ville ou entrepôt. Un changement s’applique aux prochaines cargaisons. Une désaffectation conserve la cargaison et sa destination engagée. Les livraisons attendent devant un entrepôt plein ; un dépôt partiel est possible. Les transporteurs affectés à un entrepôt évacuent son contenu vers l’hôtel de ville, alternent blé et fer et attendent lorsque le stock exportable est vide. Une destination inaccessible conserve la cargaison et signale le blocage.

## Convoyeurs et bras mécaniques

| Équipement | Construction | Suppression | Débit / capacité |
| --- | --- | --- | --- |
| Convoyeur | 2 fers par case | 1 fer remboursé, case vide exigée | 1 case/s ; 1 ressource par case |
| Bras mécanique | 5 fers, 1 × 1 case | 3 fers remboursés, bras vide exigé | 1 transfert/s, cycle complet ; 1 ressource |

Les convoyeurs transportent un mélange de fer et de blé dans une seule direction. Ils sont franchissables par les travailleurs. Les virages, fusions et boucles sont possibles ; les croisements indépendants et séparations ne le sont pas. Les jonctions alternent entre les entrées disponibles. Une ligne sans sortie se remplit et s’arrête ; elle repart lorsque de la place se libère. Les déplacements sont simultanés : une boucle entièrement occupée peut tourner. Un convoyeur occupé doit être vidé par l’action explicite « Récupérer la ressource » avant suppression ; cette action affecte un travailleur disponible, qui la récupère physiquement puis la livre une seule fois à l’hôtel de ville. Aucun crédit à distance n’est effectué.

Le **bras mécanique** prend sur la case derrière lui et dépose sur celle devant lui. R tourne son orientation pendant le placement. Le vert indique la source, le bleu la destination. Il peut prendre sur une foreuse, moissonneuse, un convoyeur, entrepôt ou hôtel de ville ; il peut déposer sur un convoyeur, entrepôt ou hôtel de ville. N’importe quelle case de l’emprise d’un bâtiment compatible convient. Les machines et convoyeurs n’échangent jamais directement sans bras.

Le cycle comprend prise, mouvement, dépôt et retour. Si la sortie est pleine ou absente, le bras conserve sa ressource jusqu’au dépôt. Son panneau propose toutes les ressources, fer uniquement ou blé uniquement. Sans filtre, les types disponibles alternent. Modifier le filtre ne détruit pas une ressource déjà prise. Rotation et suppression sont interdites tant que le bras porte une ressource.

Chaînes possibles :

- Foreuse → bras → convoyeurs → bras → hôtel de ville.
- Moissonneuse → bras → convoyeurs → bras → entrepôt → humain venant manger.
- Deux productions → jonction → bras → stockage commun.
- Entrepôt → bras → entrepôt, ou les transports humains existants.

Aucune énergie, maintenance, route commerciale, défense ou autre mécanique future n’est introduite.

## Nourriture locale, réservations et famine

Chaque humain doit physiquement manger **1 blé toutes les 30 secondes** dans un hôtel de ville ou entrepôt. Les robots restent exemptés. Une machine, un champ, un convoyeur et une cargaison ne sont pas des réserves alimentaires.

Au repas dû, l’humain suspend son travail, cherche la réserve accessible contenant du blé libre la plus proche **selon le chemin praticable**, réserve une unité, s’y rend et consomme seulement à l’arrivée. Son affectation, sa progression de travail, sa cargaison et sa destination logistique sont conservées. Il reprend ensuite son activité, ou la livraison déjà engagée si son affectation a été supprimée. Le temps de déplacement n’allonge pas artificiellement l’intervalle de consommation : un repas retardé n’efface pas le temps déjà écoulé vers les repas suivants.

Le blé réservé reste dans le bâtiment mais ne peut pas être exporté ni utilisé pour recruter. Les réservations sont exclusives et libérées si l’humain meurt ou si sa réserve devient inaccessible. Sans réserve disponible, une recherche est retentée toutes les deux secondes, sans limite de distance.

Le délai de famine est **individuel** : 90 secondes après le repas manqué, y compris pendant la marche vers la réserve. Un repas réinitialise la famine. Un humain éloigné peut mourir malgré de la nourriture ailleurs. Les affamés sont indiqués en rouge sur la carte et leur panneau affiche la réserve ciblée et le délai restant. Les cargaisons des morts sont détruites et comptabilisées dans les pertes ; elles ne sont jamais créditées à distance. Le robot reste disponible pour reconstruire l’agriculture. À population totale nulle, l’hôtel de ville permet de récupérer un unique robot gratuit après 60 secondes.

Chaque entrepôt garde **40 places partagées** entre fer et blé. Sa « Réserve alimentaire minimale » est réglable de 0 à 40, avec 0 par défaut. Les bras et travailleurs peuvent exporter : `max(0, blé présent - max(minimum alimentaire, réservations))`. Les humains peuvent manger même ce minimum. Le minimum ne crée aucune ressource et ne se soustrait pas une seconde fois aux réservations. Les stocks d’un entrepôt ne financent aucune construction ni aucun recrutement.

## Démolition V0.4.1

Les sept constructions sont démontables depuis leur panneau : maison, champ, entrepôt, foreuse, moissonneuse, bras et convoyeur. L’hôtel de ville reste indestructible et les gisements naturels sont conservés. Une foreuse retirée rend son gisement exploitable ; une moissonneuse retirée conserve le champ, dont la suppression exige un autre geste.

Le panneau présente le remboursement réel, les stocks et les conséquences avant confirmation. La simulation revalide les conditions à la confirmation : si les stocks, réservations ou besoins de relogement ont changé, il faut vérifier le nouvel état. Les seuls remboursements restent **1 fer par convoyeur** et **3 fers par bras** ; les autres bâtiments ne donnent aucun remboursement.

Un bâtiment plein peut être placé en démontage différé, annulable dans son panneau. Il bloque les entrées et la production, mais laisse évacuer les stocks par les transports physiques existants. Un travailleur libre peut être mobilisé pour la vidange ; les affectations restent également disponibles dans les panneaux. Un bras chargé ou un convoyeur sans sortie peut ainsi être vidé sans téléportation. Le minimum alimentaire d’un entrepôt en vidange est temporairement suspendu ; ses réservations alimentaires restent protégées et ne sont jamais soustraites deux fois. Annuler restaure le minimum configuré mais n’annule pas les livraisons déjà engagées ni leur réorientation.

Une maison nécessaire au logement attend son remplacement ; le nombre de places manquantes est affiché. La suppression effective libère les affectations et les cases, conserve les cargaisons en cours et redirige les livraisons concernées vers l’hôtel de ville. Les trajets alimentaires restent physiques. Les ressources et repas en cours restent sauvegardés pendant une vidange.

Trois retouches de confort supplémentaires se découvrent en jeu, dans les interactions et panneaux existants.

**Sauvegardes :** V0.4.2 lit les anciennes parties, y compris V0.4, sans remise à zéro. Après enregistrement au schéma 5, il faut conserver V0.4.1 ou une version ultérieure compatible pour continuer cette partie ; une ancienne application V0.4 ne sait pas lire les opérations nouvelles. Garder une copie de la sauvegarde avant un retour volontaire à une ancienne version.

## Compteurs et sauvegardes

Les compteurs et leurs moyennes glissantes sur 60 secondes représentent uniquement les flux réels de l’hôtel de ville. Les livraisons sont créditées seulement au dépôt ; les sorties par bras, repas au hall et recrutements sont des consommations. Le transit dans les entrepôts n’est pas compté deux fois. Les coûts et remboursements de construction restent exclus des indicateurs de production. Les repas locaux en entrepôt modifient seulement son inventaire. L’historique des moyennes repart de zéro au rechargement.

La clé LocalStorage `villaze-v01` est conservée. Les schémas 1, 2, 3 et 4 migrent vers **5** sans réinitialisation des parties valides. Les humains des schémas antérieurs à V0.4 commencent avec 30 secondes avant leur premier repas, sans famine immédiate. Une V0.4 conserve ses états alimentaires exacts. Bâtiments, travailleurs, gisements historiques, numéros d’entrepôts, inventaires et cargaisons restent conservés. Une migration ajoute les gisements manquants une seule fois ; les chargements suivants réutilisent leurs coordonnées sauvegardées.

Les démontages différés et récupérations physiques, ainsi que les ressources sur les convoyeurs, leurs progressions et arbitrages, les bras et leurs cycles/filtres/cargaisons, les moissonneuses et leurs champs, réserves minimales, réservations alimentaires et tâches interrompues sont sauvegardés. La validation refuse un état incohérent ou des identifiants de ressources dupliqués.

Sauvegarde automatique toutes les cinq secondes, après action, au masquage et à la fermeture de page. Pas fixe de 100 ms, interpolation graphique indépendante et pause lorsque la page est masquée. **Aucune progression hors ligne.** Une seule sauvegarde par navigateur et origine, sans coordination entre onglets. Réinitialiser exige une confirmation.

## Tests et compilation

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run build
```

Sous Linux, si nécessaire : `npx playwright install --with-deps chromium`.

Contrôles ciblés :

```sh
npx vitest run src/game/automation.test.ts src/game/food.test.ts src/game/integration.test.ts
npx vitest run src/game/performance.test.ts --reporter=verbose --silent=false
npx playwright test tests/automation.spec.ts
```

La suite conserve les tests historiques compatibles. Les attentes adaptées concernent les cinq gisements, le schéma 5 et les repas physiques / décès individuels. Le scénario de croissance limitée conserve son assertion. Les tests ajoutés couvrent transport simultané, saturation/reprise, boucles pleines, équité, conservation, filtres, concurrence des stocks, repas locaux et migration. Un scénario de trente minutes vérifie exactement les quantités avant et après rechargement. Chromium contrôle les trois chaînes complètes, le tracé manuel, la caméra, le zoom, les sélections et les anciennes fonctions. Captures et traces d’échec : `test-results/` (non versionné).

Le benchmark utilise 100 travailleurs, 1 100 convoyeurs, 100 bras, 12 moissonneuses, 5 foreuses et 80 entrepôts ; il contrôle deux minutes de simulation. Le scénario navigateur mesure séparément les intervalles entre images et la mise à jour CPU avec toutes les chaînes actives. Les résultats et leurs limites figurent dans [REPORT_V0.4.0.md](REPORT_V0.4.0.md).

## Architecture et rendu

- `model.ts` : orchestration des règles, production, travailleurs et ports atomiques de stockage.
- `automation.ts` : tracés, réseau indexé par case, intentions/arbitrage/application simultanée, cycles des bras. Aucun import Phaser.
- `food.ts` : réservations, états alimentaires et déplacement partagé. Le trajet alimentaire est séparé du travail suspendu.
- `storage.ts` : migrations versionnées et validation des sauvegardes.
- `rates.ts` : moyennes des flux réels.
- `scene.ts`, `logistics-renderer.ts`, `asset-renderer.ts` : commandes, interpolation et rendu ; aucune règle économique dans le dessin.
- `ui/panels.ts`, `main.ts` : panneaux et actions HTML ; les éléments inchangés du HUD ne sont pas reconstruits.

Le réseau utilise des tableaux indexés sur les cases et des tampons réutilisés ; il n’effectue aucune recherche quadratique entre convoyeurs. Les convoyeurs statiques sont dessinés par blocs seulement après modification de la topologie. Les réserves alimentaires ont des accès mis en cache et une recherche multi-destination en largeur au besoin, pas à chaque image. La recherche de chemin existante reste à quatre voisins. Des populations extrêmement grandes nécessiteraient d’autres mesures ; aucune promesse de fréquence d’affichage n’est faite pour tous les matériels.

Le système de découverte des PNG et le contrat existant sont conservés. Tous les nouveaux sprites sont facultatifs ; sans PNG, des primitives Phaser permettent de jouer. Les sprites du propriétaire ne sont jamais créés, modifiés ou déplacés. Dimensions, orientations et rotations : [ASSETS.md](ASSETS.md). Les changements graphiques réalisés sur l’autre ordinateur ne sont pas reproduits.

Limites : interface pour ordinateur. La suppression effective attend toujours que le stock soit vide et le logement suffisant. Les bras ont une priorité stable par identifiant pour les accès simultanés ; l’alternance des ressources et l’équité des jonctions sont garanties. Vite signale la taille du bundle Phaser, sans bloquer la compilation. Aucun déploiement n’est préparé et aucun commit ni push automatique n’est effectué.
