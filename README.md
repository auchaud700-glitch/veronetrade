# Achat ou Vente — déploiement gratuit sur Render

1. Crée un dépôt GitHub (public ou privé) et envoie-y tout le contenu de ce dossier :
   `server.js`, `package.json`, `render.yaml`, `public/index.html`.
2. Sur https://render.com : **New +** → **Web Service** → choisis ton dépôt.
3. Réglages : Runtime **Node**, Build Command `npm install`, Start Command `node server.js`,
   Instance Type **Free**. (Ou **New +** → **Blueprint** : `render.yaml` remplit tout.)
4. Clique sur **Create Web Service**. Après 1 à 2 minutes, ton site est en ligne sur
   `https://<ton-nom>.onrender.com`.

Limites de l'offre gratuite : le service s'endort après ~15 min sans visite
(le premier visiteur attend alors ~1 min) et l'historique/les totaux repartent de zéro à chaque réveil.

Pour que personne (toi compris) ne puisse prédire ou influencer le résultat :
ne rajoute aucun `console.log` du résultat, du secret ou des nonces dans `server.js`.
