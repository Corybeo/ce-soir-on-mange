# Ce soir on mange

Appli web de repas en famille, à installer sur l'écran d'accueil. Version de test : chaque téléphone garde ses propres données, rien n'est partagé ni envoyé.

- **Ce soir** : un repas parmi ceux dont les ingrédients sont à la maison, et les jours suivants en continu.
- **Courses** : cocher un ingrédient débloque des repas. Les repas partagent leurs ingrédients pour raccourcir la liste.
- **Recettes** : créer un plat ou modifier un plat existant (ingrédients, quantités, étapes, dessin), et revenir à l'original. Quantités selon le nombre de personnes.
- **Jours** : restes, soir pressé (20 min au plus), absences régulières, repas dehors.
- **Profils enfants** : goûts, et trois envies choisies sur des dessins, sans courses ni réglages. Le code d'un adulte est une barrière pour enfants, pas une sécurité.
- **Envies** : facultatives, au plus la moitié des repas, chacun son tour, effacées une fois le plat mangé.
- **Équilibre** : légumes, légumes secs, poisson et saison sont des préférences dans le choix des plats, jamais des interdictions.
- **Goûts** : avis sur les plats, objectif et couleur de chaque personne.

Tout est dans `index.html`, sans dépendance. `sw.js` permet l'ouverture sans réseau.

L'appli ne gère pas les allergies. Les ingrédients de la liste de plats sont indicatifs.
