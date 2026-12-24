# Villaze V0.4.3 — Interface et direction artistique

Habillage nocturne permanent et correction visuelle de la caméra. Version npm et lockfile : **0.4.3**. Aucun changement de gameplay, du modèle de sauvegarde (schéma 5), de l’équilibrage, des travailleurs, de la logistique, du pathfinding, des productions ou de la génération du terrain. Les PNG existants sont conservés. Aucun commit ni push.

## Interface

La palette demandée est centralisée dans `src/style.css` (`--color-*`). `src/ui/theme.ts` transmet ses couleurs au fond Phaser, à la sélection, à la grille et au contour du monde. Le fond extérieur **#091729** est aussi déclaré dans le HTML critique, le conteneur et le canvas : le chargement du module et des polices ne révèle plus de fond beige ou blanc.

Panneaux fixes à angles droits, séparateurs fins, boutons à relief discret et enfoncement au clic, sélection cyan. Aucune animation permanente, dégradé, transparence vitrée, halo ou emoji. Le menu de construction affiche séparément nom et coûts ; les ressources manquantes sont rouges et soulignées, avec une bordure différenciée et une explication au survol ou au clavier. Un outil trop cher reste sélectionnable pour préparer son placement, comme auparavant.

Le HUD conserve ses éléments DOM, avec des colonnes de largeur fixe pour les ressources et une zone distincte pour les travailleurs. Les évolutions positives et négatives utilisent les couleurs succès/danger. Le test fait passer l’or à dix chiffres et vérifie que les compteurs ne débordent pas et que les groupes ne bougent pas. Le bouton de réinitialisation est isolé à droite par un séparateur.

Les champs numériques, sélecteurs, cases à cocher, boutons désactivés, aides, infobulles, notifications, confirmations et barres de défilement utilisent le même thème. Les régions d’annonce restent présentes même vides. Les infobulles sont accessibles au focus et reliées à leur contrôle. La confirmation de réinitialisation utilise un dialogue HTML sombre : focus initial sur « Conserver la partie », annulation avec Échap et retour du focus au bouton de départ. La réinitialisation n’intervient qu’après validation explicite.

## Police

Installation demandée effectuée avec `npm install @fontsource/pixelify-sans` ; version résolue **5.3.1**. Import des graisses **400, 600 et 700**, toutes servies localement par Vite. Aucun appel à Google Fonts ou autre domaine externe pendant les scénarios de validation.

| Usage | Taille |
| --- | ---: |
| Logo | 28 px |
| Titres et noms sélectionnés | 21 px |
| Boutons et noms de construction | 17 px |
| Compteurs et quantités importantes | 18 px |
| Descriptions et formulaires | 16 px |
| Aides, coûts et évolutions | 15 px |

Le chargement réel est vérifié avec `FontFaceSet`, les réponses WOFF2 locales et les styles calculés. Les tests chargent explicitement « É À è é ù ç œ Œ ». Les captures ont aussi été examinées pour les textes français de l’interface : « Blé », « Réinitialiser », « Hôtel de ville », « Échap », « Réserve alimentaire minimale » et « Désaffecter ».

Crédit : Copyright 2021 The Pixelify Sans Project Authors. Licence SIL Open Font License 1.1 fournie dans `public/licenses/pixelify-sans-OFL.txt`, également copiée dans le build.

## Caméra et grille

Les zooms existants restent **0,2× à 3×**. `cameraAxisBounds` calcule les contraintes de chaque axe : tant que le monde dépasse la vue, les bornes habituelles s’appliquent ; quand la vue dépasse le monde, les marges extérieures deviennent symétriques et cet axe est centré. La carte et ses coordonnées ne sont jamais agrandies.

Les contraintes sont actualisées lors des changements de zoom ou de dimensions. Le redimensionnement préserve d’abord le centre courant puis recalcule les limites. L’ancrage sous le curseur reste actif tant que les limites le permettent. Glisser et utiliser les flèches ne permet pas de sortir complètement la carte de la vue. Une bordure discrète marque le périmètre du monde.

La grille reste masquée par défaut et conserve les préférences explicites. Elle apparaît toujours pendant un placement. Son tracé est maintenant bleu grisé, à **8 % d’opacité** au lieu de 14 %.

## Validation visuelle

Captures Playwright prises à **1366 × 768**, **1920 × 1080** et **2560 × 1440**, réellement examinées. Défauts corrigés pendant le contrôle :

- Fond extérieur beige et ancrage de la petite carte sur un bord.
- Compteur d’or à dix chiffres débordant vers la ressource suivante ; colonnes élargies.
- Région de notifications vide masquée aux outils d’accessibilité ; région maintenue sans espace inutile.
- Grille initialement trop proche du bleu du terrain ; couleur bleu grisé conservant une faible opacité.

Chaque résolution possède dix captures dans `docs/interface-v043/` :

| Suffixe après `<largeur>x<hauteur>-` | Vue |
| --- | --- |
| `loading.png` | Chargement avant exécution du module principal |
| `default.png` | Partie et interface à 1× |
| `minimum.png` | Zoom minimal, carte complète centrée |
| `maximum.png` | Zoom maximal à 3× |
| `one-axis.png` | Carte centrée horizontalement, axe vertical encore libre |
| `construction.png` | Outil sélectionné et ressources insuffisantes |
| `warehouse.png` | Stockage, champ numérique, actions actives et désactivées |
| `destinations.png` | Sélecteur et liste des destinations |
| `tooltip.png` | Évolutions positives/négatives, compteur long et infobulle |
| `confirmation.png` | Confirmation sombre de réinitialisation |

Soit **30 captures**. Les trois fichiers `*-checks.json` conservent les couleurs calculées, les fichiers de police chargés, le centre au dézoom, les limites extrêmes et les contrôles de débordement/stabilité. Les captures V0.4.2 archivées sont préservées ; le scénario historique de terrain écrit désormais ses résultats courants dans `test-results/terrain-v042/`.

Le contrôle couvre également les préférences de grille, la navigation clavier, le retour du focus après annulation, l’absence d’erreur JavaScript, l’absence d’appel externe et les mécanismes historiques de construction, production, migration et rechargement. Les assertions historiques de confirmation, d’infobulle et de coordonnées au dézoom ont été adaptées au nouvel habillage et au centrage voulu.

## Résultats finaux

| Vérification | Résultat |
| --- | --- |
| `npm test` | **150 tests réussis**, 16 fichiers |
| `npm run test:browser` | **39 scénarios réussis**, dernier passage complet sans échec, 8,2 minutes |
| `npm run build` | **Réussi**, TypeScript et Vite ; polices locales et licence incluses |
| `git diff --check` | Réussi |
| Captures | **30 PNG examinés**, trois résolutions |
| Requêtes externes pendant les validations d’interface | Aucune |
| Débordements horizontaux dans les composants contrôlés | Aucun |
| Stabilité du HUD lors du changement de longueur des quantités | Validée, mêmes éléments et mêmes rectangles |

Le build conserve l’avertissement de taille du bundle Phaser au-dessus de 500 ko ; aucune erreur de compilation. Les scénarios historiques de simulation, de stockage, de logistique et d’alimentation sont conservés et passent. Les valeurs d’équilibrage et le générateur du terrain sont inchangés.

README et ASSETS mis à jour. Aucun commit ni push.
