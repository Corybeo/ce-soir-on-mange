# Ce soir on mange

Appli web de repas en famille, à installer sur l'écran d'accueil. Version de test : chaque téléphone garde ses propres données, rien n'est partagé ni envoyé.

- **Ce soir** : un repas parmi ceux dont les ingrédients sont à la maison, et les jours suivants en continu.
- **Courses** : cocher un ingrédient débloque des repas. Les repas partagent leurs ingrédients pour raccourcir la liste.
- **Recettes** : créer un plat ou modifier un plat existant (ingrédients, quantités, étapes, allergènes, dessin), et revenir à l'original.
- **Envies** : facultatives, prioritaires, effacées une fois le plat mangé.
- **Goûts** : avis sur les plats, allergie, objectif et couleur de chaque personne.

Tout est dans `index.html`, sans dépendance. `sw.js` permet l'ouverture sans réseau.

Les ingrédients et allergènes de la liste de plats sont indicatifs : vérifiez toujours les étiquettes.
