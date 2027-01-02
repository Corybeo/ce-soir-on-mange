# Ce soir on mange

Appli web de repas en famille, à installer sur l'écran d'accueil. Chaque téléphone garde ses données ; une famille peut relier les siens pour tout partager.

- **Ce soir** : un repas parmi ceux dont les ingrédients sont à la maison, et les jours suivants en continu.
- **Courses** : cocher un ingrédient débloque des repas. Les repas partagent leurs ingrédients pour raccourcir la liste.
- **Recettes** : créer un plat ou modifier un plat existant (ingrédients, quantités, étapes, dessin), et revenir à l'original. Quantités selon le nombre de personnes.
- **Jours** : restes, soir pressé (20 min au plus), absences régulières, repas dehors.
- **Profils enfants** : goûts, et trois envies choisies sur des dessins, sans courses ni réglages. Le code d'un adulte est une barrière pour enfants, pas une sécurité.
- **Envies** : facultatives, au plus la moitié des repas, chacun son tour, effacées une fois le plat mangé.
- **Équilibre** : légumes, légumes secs, poisson et saison sont des préférences dans le choix des plats, jamais des interdictions.
- **Goûts** : avis sur les plats, objectif et couleur de chaque personne.

- **Téléphones reliés** (facultatif) : Goûts, Réglages, « Relier un autre téléphone ». Le second scanne le dessin ou tape le code, valable une heure. Sans réseau, tout marche et les changements partent plus tard.

## Fichiers

- `index.html` : toute l'appli. `sw.js` permet l'ouverture sans réseau. `qr.js` dessine le code à scanner (qrcode-generator, licence MIT).
- `server/index.js` : relie les téléphones (Cloudflare Workers et Durable Objects). Une famille par objet ; seules les empreintes des clés de téléphone et des codes sont gardées. Quand le dernier téléphone quitte la famille, ses données sont effacées.
- `wrangler.jsonc` : hébergement. Chaque envoi sur `main` met le site à jour. En local : `npx wrangler dev`.

L'appli ne gère pas les allergies. Les ingrédients de la liste de plats sont indicatifs.
