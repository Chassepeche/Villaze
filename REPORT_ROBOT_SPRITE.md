# Intégration du sprite du drone — 25 décembre 2026

## Inspection et assets

L’archive `A_small_autonomous_hover-Idle.zip` contient quatre PNG de **48 × 48 px** (sud, est, nord, ouest) et `metadata.json`. Il y a **une frame par orientation**, avec transparence binaire ; **aucune animation temporelle** ni durée. Le champ `frames.animations` est vide : « Idle » est le nom de l’état exporté. L’inspection visuelle confirme un propulseur et l’absence d’ombre au sol.

Les assets sont dans `public/assets/characters/robot/` :

| Fichier | Contenu |
| --- | --- |
| `rotations/south.png`, `east.png`, `north.png`, `west.png` | Copies exactes des PNG originaux |
| `idle.png` | Spritesheet RGBA 192 × 48 px, quatre cellules originales de 48 × 48 |
| `source-metadata.json` | Métadonnées de l’archive, sans modification |
| `animations.json` | Profil visuel, orientations, dimensions, ancrage et lévitation |

Le script `scripts/import-robot.py` permet de reproduire l’import avec Pillow déjà présent. Il ne modifie pas l’archive et préserve exactement les pixels RGBA dans la spritesheet. Empreinte de la source : `0bd97b9563a30eaa03acda563ef1166a3bd7aead2fe970d5aa2640ddbfb85ab8`.

## Intégration graphique

Le renderer des humains et leurs assets restent inchangés. Un `RobotRenderer` dédié est raccordé à `AssetRenderer`.

- Une texture partagée, quatre orientations natives, aucun miroir ni marche. Les déplacements déterminent l’orientation ; à l’arrêt, la dernière vue est conservée.
- Taille affichée de 32 × 32 px monde, avec le même ancrage source **(23,44)** et la même échelle dans les quatre vues. Le corps visible est d’une hauteur comparable à celui des humains.
- Filtrage explicite NEAREST, transparence d’origine. Aucun recadrage variable ou redimensionnement à chaque changement de direction.
- En l’absence d’animation source, oscillation visuelle sinusoïdale **±1,25 px sur 2,4 s**, autour d’une hauteur de 3 px. Elle continue à l’arrêt et n’est pas remise à zéro lors des changements de direction.
- Petite ombre au sol : ellipse 12 × 4 px, opacité 22 %, position fixe indépendante de la lévitation.
- Cargaisons positionnées visuellement avec le corps flottant, sans changer les quantités ni les livraisons.
- Zone de clic fixe au sol, couvrant le corps et l’ancien point de clic au sol : aucune variation liée à la phase de lévitation ou à l’orientation. Le cercle de sélection existant reste au sol.
- Réutilisation des images et des Graphics partagés. Aucun timer, tween, lecteur de marche ou nouvelle texture par frame. Nettoyage via le cycle de vie existant d’`AssetRenderer`.
- Repli historique conservé si la spritesheet est absente ou invalide.

Cette mission ne modifie aucun fichier de gameplay, production, recrutement, déplacement ou sauvegarde. Aucun champ de lévitation n’est ajouté au modèle. Les coordonnées logiques, les trajets et les collisions ne reçoivent aucun décalage graphique.

## Tests et vérifications

- `npm run build` : réussi ; avertissement Vite habituel sur la taille du bundle Phaser.
- `npm test` : **23 fichiers, 222 tests réussis**, dont 10 nouveaux contrôles du rendu pur (orientations, arrêt, hystérésis, phase bornée/continue, fréquence de rendu, sélection et sauvegardes).
- Tests Python : **7 réussis**, dont 2 nouveaux pour l’import exact, la reproductibilité, les protections de source et le refus d’ignorer une future vraie animation.
- `npx playwright test tests/robot-sprite.spec.ts` : **4 scénarios réussis**. Déplacements réels et arrêts dans les quatre directions, changements de direction, sélection à différentes phases, ombre, cargaison, absence de mutation de l’état, rechargement, comparaison avec un humain, zooms et repli sans PNG.
- **63 scénarios Chromium réussis par lots** : les 59 scénarios existants et les 4 nouveaux. Lots existants : assets/automatisation/personnages/convoyeurs (**21**) ; jeu/maisons (**13**) ; interface (**3**) ; maintenance/mines/qualité de vie/contrôle du robot/terrain (**22**). Aucun échec dans ces lots finaux. Les performances et l’activité de 100 humains, 1 100 convoyeurs et 100 bras ont également passé leurs contrôles existants.

Le test de sélection réutilise les mêmes points au sol et au centre du corps sur 40 phases ; les résultats restent identiques. Les tests de rendu vérifient également que le JSON de l’état de simulation n’a pas changé, qu’aucun timer n’est créé et que l’image et les textures sont réutilisées.

Les assets humains et l’archive source sont contrôlés par empreintes SHA-256. Les anciens livrables graphiques générés par les tests sont rétablis depuis la copie du début de mission.

## Limites constatées

La source ne comporte ni diagonales ni animation du propulseur ou des bras. Les vues cardinales disponibles sont utilisées telles quelles ; la lévitation ajoutée est une translation du sprite. Les silhouettes latérales sont naturellement plus étroites, sans changement du canevas ou de l’échelle. À très faible zoom les détails deviennent peu lisibles ; le passage de 48 px source à 32 px monde utilise NEAREST et conserve les fichiers originaux en pleine résolution. Aucun tremblement d’ancrage ou changement brutal de dimensions n’a été observé pendant les tests ciblés.

Aucune dépendance ajoutée. Aucun commit ni push effectué.

## Livrables de contrôle

- [Guide d’import et paramètres visuels](docs/robot-sprite/README.md).
- [Métadonnées, empreintes et analyse](docs/robot-sprite/import.json).
- [Planche des quatre vues originales](docs/robot-sprite/rotations-board.png).
- [Comparaison robot/humain à zoom 3](docs/robot-sprite/zoom-3.png).
- [Robot en mouvement](docs/robot-sprite/moving-east.png) et [immobile](docs/robot-sprite/idle-east.png).
- [Résultats visuels détaillés](docs/robot-sprite/visual-checks.json).
