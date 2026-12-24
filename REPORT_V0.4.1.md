# Villaze V0.4.1

La démolition couvre les sept types constructibles. Le hall est protégé dans la simulation et les interfaces ; les gisements restent intacts. Le retrait d’une machine conserve sa couche inférieure. Une deuxième action, avec une nouvelle sélection et confirmation, est nécessaire pour supprimer le champ restitué.

Les trois retouches sont implémentées et vérifiées individuellement en jeu. Leur contenu n’est pas détaillé ici pour préserver la découverte.

## Démolition et conservation

La simulation centralise le plan, la validation, la revalidation et l’exécution. Le plan annonce les stocks, le blé réservé, les places manquantes, les conséquences et le remboursement réel : un fer par convoyeur, trois par bras, zéro pour les autres constructions. Une condition modifiée entre affichage et confirmation provoque une nouvelle vérification ; les actions refusées ou répétées n’appliquent aucun remboursement.

La vidange différée bloque production et entrées, conserve les stocks et peut être annulée. Les travailleurs libres peuvent évacuer les machines, entrepôts, convoyeurs et bras chargés. Les prises sont atomiques et les livraisons restent physiques. La récupération existante d’un convoyeur passe désormais par un travailleur, au lieu de créditer le hall à distance. Le minimum alimentaire est suspendu uniquement pendant la vidange d’un entrepôt ; ses réservations restent protégées. Les maisons attendent le relogement si nécessaire.

La suppression finale libère les affectations, recalcule les trajets et destinations, conserve les cargaisons et les repas interrompus, et invalide occupation, rendu et connexions voisines. Les tests de conservation additionnent les stocks du hall, inventaires locaux, cargaisons, bras et convoyeurs, puis prennent en compte exclusivement les repas réellement consommés et les remboursements prévus.

## Sauvegardes et contraintes

Le schéma 5 accepte les anciennes sauvegardes, notamment le schéma 4 de V0.4. Le passage 4 → 5 conserve les données exactes, dont la faim et les cargaisons. Les opérations différées, réservations et transports physiques se sauvegardent et reprennent après rechargement. Le risque à connaître concerne le retour vers une ancienne application V0.4 : elle ne sait pas lire le nouveau schéma. Conserver une copie avant un tel retour volontaire.

Aucune modification des coûts, vitesses, recettes ou consommations. Aucun PNG, thème ou réglage de quadrillage modifié. Les modifications locales préexistantes, dont la suppression de `LifeChanger`, sont conservées. Aucune opération Git destructive, aucun commit ni push.

## Fichiers de ce correctif

Créés : `src/game/demolition.ts`, `src/game/demolition.test.ts`, `src/game/inspection.ts`, `src/game/inspection.test.ts`, `src/game/interaction-renderer.ts`, `tests/maintenance.spec.ts`, ce rapport.

Modifiés : `src/game/model.ts`, `src/game/automation.ts`, `src/game/storage.ts`, `src/game/scene.ts`, `src/main.ts`, `src/ui/panels.ts`, `src/game/automation.test.ts`, `src/game/integration.test.ts`, `tests/automation.spec.ts`, `tests/game.spec.ts`, `package.json`, `package-lock.json`, `README.md`.

Les tests historiques gardent leurs assertions de conservation et de remboursement. Les attentes adaptées concernent le schéma 5 et le temps de récupération physique, qui remplace l’ancien crédit instantané.

## Vérifications

Audit initial : 115 tests V0.4 réussis avant modification. Les nouveaux tests couvrent chaque construction, protection, refus, actions répétées, superposition, relogement, stocks, repas, cargaisons, vidanges en chaîne, concurrence des réservations et reprise des sauvegardes. Les nouveaux scénarios Chromium vérifient les démolitions/reconstructions et les trois retouches, ainsi que plusieurs zooms. Résultats finaux :

| Vérification | Résultat |
| --- | --- |
| `npm test` | **143 tests réussis, 14 fichiers, aucun échec** |
| `npm run test:browser` | **33 scénarios Chromium réussis, aucun échec**, 4,0 minutes |
| `npm run build` | **Réussite**, TypeScript strict puis Vite, 27 modules |
| Stabilité complémentaire | Scénario historique répété trois fois ; contrôle clavier répété cinq fois, tous réussis |
| Vérification visuelle | Captures de la carte inspectées aux zooms 0,5×, 1× et 2,5× après démolition/reconstruction |
| Simulation prolongée conservée | Trente minutes simulées avec conservation des ressources, repas et rechargement |
| Diff | `git diff --check` sans erreur |

Le JavaScript compilé mesure 1 289,70 ko, soit 358,36 ko gzip ; le CSS reste à 1,78 ko. Aucun problème bloquant connu après ces vérifications. Les instabilités de synchronisation trouvées pendant la validation ont été corrigées : l’annulation clavier est immédiate et le test historique fige son horloge avant de cliquer une cible mobile. Les assertions sont conservées et les contrôles de sélection et de conservation ont été renforcés.

Démolition : **opérationnelle**. Retouches : **3/3 terminées**. Leur contenu reste volontairement absent de ce compte rendu.

Le benchmark historique à 100 travailleurs, 1 100 convoyeurs et 100 bras est conservé. Le rendu Chromium utilise SwiftShader dans cet environnement ; il ne valide pas une fréquence d’affichage de 60 images/s sur le matériel du propriétaire. La compilation conserve l’avertissement de taille du bundle Phaser.

Mesures réellement observées :

| Contrôle | Médiane | 95e percentile |
| --- | --- | --- |
| Tick de simulation isolé, 100 travailleurs / 1 100 convoyeurs / 100 bras | 1,04 ms | 3,08 ms |
| Mise à jour CPU Chromium avec cette charge | 3,30 ms | 15,00 ms |
| Intervalle entre images Chromium avec cette charge | 96,80 ms | 225,60 ms |
| Intervalle entre images, scénario historique à 60 travailleurs | 80,70 ms | 112,40 ms |

Le maximum de tick isolé est de 47,23 ms sur 1 200 ticks. Le scénario garde ses 100 travailleurs et ne perd aucune cargaison. Le rendu logiciel massif reste lent et variable dans cet environnement : ces chiffres ne doivent pas être présentés comme une validation de fluidité sur GPU matériel. Une recherche inutile lorsque le travailleur est libre a été évitée ; les règles de simulation restent identiques.

```sh
npm run dev
npm test
npm run test:browser
npm run build
```
