# Villaze — V0.3.2

Jeu de gestion agricole et logistique sur navigateur : Phaser, TypeScript, Vite et LocalStorage. Aucun backend.

## Installation et lancement

Node.js 22.12+ (ou 24/26) et npm.

```sh
npm ci
npm run dev
```

Ouvrir l’adresse locale affichée par Vite, généralement http://localhost:5173.

## Jouer

Déplacer la caméra avec les flèches ou en glissant sur la carte. La molette zoome progressivement de 0,2× à 3× autour du curseur. L’ancrage est limité par les bords de la carte. L’interface conserve sa taille. Choisir une construction puis cliquer sur la grille : aperçu vert si valide, rouge sinon. Annuler avec Échap ou le bouton Annuler. Cliquer sur un bâtiment, un gisement ou un travailleur pour consulter ses actions ou son activité.

Une nouvelle partie commence avec un robot, aucun humain, un hôtel de ville, 200 or, 4 blés et aucun fer. Construire un champ puis y affecter le robot permet d’obtenir le premier recrutement en environ deux minutes. Le capital initial permet de construire sans attendre d’impôts. Les robots ne mangent pas, ne paient pas d’impôts et n’utilisent pas de logement humain. Les humains ont les mêmes capacités de travail et nécessitent nourriture et logement.

Tous les recrutements normaux créent des humains pour 12 blés fixes, à condition d’avoir une place libre et aucune pénurie en cours. Les règles manuelles et automatiques sont identiques. Une maison ajoute quatre places. Les prix de construction restent constants, quel que soit le nombre déjà construit.

## Nourriture, famine et secours

Les humains consomment un blé toutes les 30 secondes. Une pénurie à un repas bloque les recrutements et déclenche une grâce de 90 secondes. Si elle persiste : une première mort, puis au maximum une toutes les 30 secondes. Une réserve suffisante pour nourrir les humains restants arrête la famine et réinitialise la grâce. Le robot reste disponible pour reconstruire l’agriculture.

Les cargaisons des morts sont détruites et comptabilisées dans les pertes affichées ; elles ne sont jamais créditées à distance. Les affectations des morts disparaissent avec eux. À population totale nulle, l’hôtel de ville propose un robot gratuit après 60 secondes de simulation. Le délai et l’action se désactivent dès qu’un travailleur existe. Ce secours est distinct du recrutement humain payant.

## Fer et logistique

Trois gisements infinis sont générés pour chaque nouvelle partie à partir d’une seed sauvegardée. Distances de Manhattan à l’origine de l’hôtel de ville : 4–9, 20–35 et 55–95 cases. Ils doivent être libres et accessibles. La carte mesure 100 × 100 cases de 32 pixels. Les anciennes cartes gardent leurs bâtiments et gisements à leurs positions exactes.

Affecter un mineur au gisement : extraction de 1 fer en 4 secondes, puis transport physique. Une foreuse coûte 100 or et 20 fer et se construit exclusivement sur un gisement. L’extraction manuelle de la case s’arrête ; les cargaisons déjà chargées sont conservées. La foreuse extrait 1 fer/s sans travailleur, jusqu’à 20 en stockage interne. Elle reprend automatiquement après retrait. Jusqu’à quatre transporteurs peuvent lui être affectés, avec cinq ressources au maximum par trajet (départ dès qu’un stock est disponible).

Un entrepôt coûte 50 or, occupe 2 × 2 cases et possède 40 places partagées entre blé et fer. Son contenu ne peut servir ni au recrutement, ni à la nourriture, ni à une construction tant qu’il n’est pas livré à l’hôtel de ville. Il n’a aucune production propre.

Le panneau d’un champ, gisement ou foreuse permet de choisir une destination : hôtel de ville ou entrepôt. Les cargaisons prennent leur destination au chargement ; les modifications s’appliquent aux cargaisons suivantes. Une désaffectation conserve la cargaison et sa livraison engagée. Un travailleur termine sa livraison avant de pouvoir être réaffecté. Les chargements en attente d’un entrepôt plein restent transportés ; un dépôt partiel est possible et le solde attend une place libre. Il faut donc conserver de la main-d’œuvre pour évacuer les stocks et éviter d’immobiliser tous les transporteurs devant un entrepôt plein.

Affecter des transporteurs à l’entrepôt pour vider son contenu vers l’hôtel de ville. À vide ils attendent ; lorsque les deux ressources sont présentes, ils alternent leur préférence pour le blé et le fer. Les retraits sont successifs : une ressource retirée ne peut pas être prise deux fois. Aucun minerai ni blé n’est téléporté. Si un trajet n’est plus possible, le travailleur le signale et garde sa cargaison ; il réessaie lorsque l’accès est rétabli. La construction normale empêche de fermer le dernier accès d’un bâtiment.

Chaîne possible : foreuse → transporteur → entrepôt → transporteur → hôtel de ville. Le transport direct reste disponible. Les entrepôts livrent uniquement l’hôtel de ville.

## Équilibrage centralisé

Toutes les valeurs figurent dans `src/game/config.ts`.

| Valeur | V0.2 | V0.3 |
| --- | --- | --- |
| Travailleurs initiaux | 2 humains | 1 robot, 0 humain |
| Or / blé initiaux | 100 / 18 | 200 / 4 |
| Récolte par travailleur | 3 blés / 6 s | 1 blé / 8 s |
| Impôts | 2 or / 15 s par habitant | 1 or / 20 s par humain |
| Recrutement | 3 blés + condition de réserve variable | 12 blés fixes, place humaine et absence de pénurie |
| Nourriture | 1 blé / 30 s par habitant | Identique, uniquement les humains |
| Famine | Croissance bloquée, aucune mort | Grâce 90 s, puis une mort toutes les 30 s |
| Secours à zéro travailleur | Premier habitant gratuit immédiat | Un robot gratuit après 60 s |
| Maison / champ / foreuse | 40 or / 25 or / 100 or + 20 fer | Inchangés, coûts fixes |
| Entrepôt | Absent | 50 or, capacité partagée 40 |
| Extraction manuelle / foreuse | 1 fer / 4 s ; 1 fer/s | Inchangés |
| Transport maximal | 5 fer | 5 ressources par trajet logistique |

Le temps de déplacement s’ajoute toujours au travail. La capacité productive d’un champ est bornée à deux travailleurs : la croissance nécessite de nouvelles surfaces agricoles, des travailleurs et du transport. Aucun tarif ne croît artificiellement avec le nombre de bâtiments.

## Indicateurs et sauvegardes

Les compteurs principaux et les moyennes de flux représentent uniquement les stocks disponibles à l’hôtel de ville. La moyenne glissante utilise les 60 dernières secondes de simulation, avec un dénominateur de 60 dès le départ pour lisser les livraisons. Survoler les compteurs pour consulter production, consommation et bilan. Impôts et livraisons sont des gains ; nourriture effectivement consommée et recrutement sont des consommations. Les constructions sont exclues. Une cargaison déposée dans un entrepôt n’est comptée qu’à son arrivée ultérieure à l’hôtel de ville. L’historique des moyennes repart de zéro au rechargement.

La clé LocalStorage `villaze-v01` est conservée. Les schémas 1 et 2 migrent vers 3 sans réinitialisation. Tous les anciens travailleurs deviennent humains ; les ressources portées, bâtiments et affectations sont conservés. Une V0.1 reçoit les gisements historiques sur des cases libres et accessibles. Une V0.2 conserve exactement les siens. Les routes sont recalculées lorsqu’il faut ajouter des gisements ; les coordonnées des bâtiments ne changent pas. Seed, famine, entrepôts, inventaires, destinations, cargaisons et cycles sont sauvegardés.

Sauvegarde automatique toutes les cinq secondes, après chaque action, au masquage et à la fermeture de page. La simulation utilise un pas fixe de 100 ms et s’arrête lorsque la page est masquée. Aucune progression hors ligne. Les sauvegardes invalides déclenchent un message ; les sauvegardes valides anciennes sont migrées. Réinitialiser exige une confirmation.

## Vérification

```sh
npm test
npx playwright install chromium
npm run test:browser
npm run build
```

Sous Linux, si des bibliothèques système manquent : `npx playwright install --with-deps chromium`.

Les tests Vitest couvrent les constructions, accès, coûts, population, famine, robot de secours, travail physique, conservation des ressources, stockage partagé, saturation/reprise, changements d’affectation/destination, flux réels et migrations. Chromium joue les boucles agricoles et logistiques, le zoom, le rechargement, la réinitialisation, la pause et le stockage indisponible. Les scénarios longs avancent une horloge contrôlée. Les captures sont dans `test-results/`, non versionné.

Les anciens tests V0.1/V0.2 sont conservés. Leurs fixtures de deux humains isolent les mécaniques existantes du nouveau départ. Seules les attentes liées aux nouvelles règles sont adaptées : prix du recrutement, délai du secours, rythme fiscal, croissance limitée, carte 100 × 100 et schéma de sauvegarde 3. Les scénarios navigateur historiques chargent une sauvegarde V0.2 de deux humains, avec suffisamment de nourriture pour tester la mécanique ; le scénario fer attend davantage d’impôts. Les nouvelles parties sont testées séparément avec un seul robot et une seed déterministe.

## Structure, performances et limites

`model.ts` gère les règles et chemins en cases ; `scene.ts` les formes et interactions ; `storage.ts` la validation et migration ; `rates.ts` les moyennes de flux. La recherche de chemin reste une recherche en largeur à quatre voisins. Des tableaux indexés évitent les recherches d’obstacles répétées ; le placement partage une seule recherche de connexité entre tous les bâtiments et travailleurs.

Les tests mesurent des chemins de 198 cases et des placements sur la grille entière, ainsi que l’intervalle entre images Chromium. Ces résultats dépendent du matériel et de la charge de la machine ; ils ne garantissent pas une fréquence d’affichage. Les très grandes populations ne sont pas un objectif de validation de cette version.

Les travailleurs peuvent partager une case et travaillent depuis le bord des bâtiments. Pas de démolition, de priorité configurable de transport ou de liaison entre entrepôts. Interface principalement prévue pour ordinateur. Une seule sauvegarde par navigateur et origine, sans coordination entre onglets. Phaser entraîne un avertissement Vite sur la taille du bundle, sans bloquer la compilation. Aucun déploiement n’est préparé.

Les gabarits des futurs assets figurent dans [ASSETS.md](ASSETS.md). Les fichiers artistiques ne sont jamais créés ou modifiés par le jeu ; les entités sans sprite conservent leurs représentations géométriques.

## V0.3.1 — confort de jeu

Les entrepôts portent désormais un numéro permanent : `Entrepôt #1 (26, 22)`. Ce nom apparaît dans leur panneau et dans les destinations de livraison. Les identifiants techniques de bâtiments et leurs liaisons logistiques restent conservés. Une ancienne sauvegarde reçoit les numéros dans l’ordre de création (identifiants de bâtiments croissants) ; les numéros et le compteur suivant sont ensuite sauvegardés, sans renumérotation.

La case « Afficher le quadrillage » masque ou affiche la grille, dont l’opacité passe de 0,22 à 0,14. Le placement force temporairement son affichage, sans changer la préférence. Le réglage est conservé séparément dans LocalStorage (`villaze-ui`) et survit au rechargement et à la réinitialisation d’une partie.

Les destinations sont repérées sur la carte au focus et lors de la navigation du sélecteur. Le survol d’une option est aussi traité lorsque le navigateur transmet cet événement ; les menus déroulants natifs ne le transmettent pas uniformément. Aucune interface de sélection personnalisée n’est ajoutée pour contourner cette limite.

Les positions affichées sont interpolées entre deux ticks fixes, avec au plus un tick de retard visuel. La sélection utilise les mêmes positions que le dessin. La pause et le changement de partie effacent cet historique. La simulation, les vitesses, les durées de travail et les calculs économiques restent identiques. Le zoom conserve son lissage exponentiel et son ancrage sous le curseur.

Le HUD n’est plus recréé lorsqu’aucune valeur n’a changé. Lorsqu’une image rattrape plusieurs ticks, l’interface et la sauvegarde périodique sont actualisées une seule fois après la simulation. Les formes statiques des bâtiments ne sont redessinées que lorsque leur affichage change ; les travailleurs restent animés à chaque image.

Les tests supplémentaires couvrent numérotation/migration, préférences, interpolation, sélection et construction avec la grille masquée, stabilité du DOM, pause, zoom existant et une charge de 60 travailleurs en activité. Les mesures Chromium séparent le coût CPU de mise à jour et l’intervalle entre images ; le rendu sans affichage dépend fortement de l’environnement. Aucun changement de sprite ou d’asset n’est nécessaire.

## V0.3.2 — intégration graphique

Les PNG présents aux chemins contractuels de [ASSETS.md](ASSETS.md) sont découverts automatiquement et chargés dans Phaser. Déposer les fichiers, puis recharger le navigateur suffit en développement ; après une compilation locale, recompiler pour inclure les nouveaux fichiers dans la découverte. Les PNG absents ou illisibles ne bloquent pas le jeu. Les sprites sont affichés proportionnellement dans leur emprise logique, sans réécriture des images. Les travailleurs restent interpolés et leurs images sont statiques.

Le terrain utilise `grass.png` (32 × 32), avec les variantes facultatives `grass-1.png`, `grass-2.png`, `grass-3.png` à 90/5/3/2 %. La répartition vient uniquement de la seed sauvegardée ; elle ne consomme aucun hasard du gameplay et ne change ni à la caméra, ni au zoom, ni aux ticks. Les cases dont la variante manque utilisent l’herbe principale. Sans `grass.png`, le fond actuel reste affiché. Le fichier `ground.png` historique est conservé sans être renommé automatiquement. Le fichier d’hôtel de ville déjà placé dans `terrain/` est accepté en compatibilité ; le chemin principal reste `buildings/town-hall.png`.

Le terrain est composé une seule fois en caches graphiques par blocs pour éviter de redessiner dix mille tuiles à chaque image. Cela utilise environ 39 Mio de mémoire graphique pour la carte entière texturée ; le cache est libéré au changement de carte. Les textures et caches utilisent nearest-neighbor. Les tests Chromium contrôlent le mode sans sprites, les assets partiels, les proportions, les sélections, la stabilité des variantes et la vue d’ensemble. Leurs images de contrôle unicolores existent uniquement en mémoire pendant les tests, jamais dans `public/assets/`.

Aucune règle économique, vitesse ou donnée de sauvegarde n’est modifiée. Les icônes UI, effets, sons et animations restent hors du périmètre de cette intégration.
