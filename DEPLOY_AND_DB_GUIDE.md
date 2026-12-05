# Guide de Configuration & Déploiement — EBS FRET MARITIME

## 1. Architecture de l'application
- **Frontend** : React 19, TypeScript, Tailwind CSS v4, Motion (Framer Motion), Lucide Icons, Firebase Web SDK.
- **Backend** : Express (`server.ts`) assurant le tirage aléatoire cryptographique (`crypto.randomInt`) côté serveur, la gestion du stock réel, la protection anti-rejeu (tokens signés HMAC + cookie `HttpOnly; SameSite=None; Partitioned` + limitation de débit), et la vérification des administrateurs via Firebase Admin (`verifyIdToken`).
- **Base de données & Sécurité** :
  - Firebase Authentication (Google Sign-In) & Cloud Firestore (`firebase-blueprint.json`, `firestore.rules`) pour la synchronisation de la configuration et des règles d'accès RBAC.
  - Persistance atomique côté serveur (`.data/ebs_contest_store.json`) pour les participations, tirages, partages WhatsApp, réclamations et journaux d'audit.

## 2. Variables d'environnement
Consultez `.env.example` et configurez les secrets sur votre environnement d'hébergement :
- `APP_URL` : URL publique officielle de l'application (utilisée dans le message de partage WhatsApp).
- `SESSION_SIGNING_SECRET` : Clé secrète aléatoire (64 caractères hex) pour signer les jetons de session (optionnel en local, recommandé en production).
- `PORT` : Port HTTP d'écoute (défaut `3000`).

## 3. Commandes de build et de démarrage
```bash
npm install
npm run lint
npm run build
npm run start
```

## 4. Déploiement (Cloud Run / Node.js / Cloudflare Pages + Backend)
1. **Hébergement Full-Stack (recommandé pour conserver le tirage côté serveur)** :
   - Déployez l'application Node.js (`npm run build && npm run start`) sur Cloud Run, Railway, Fly.io ou Render.
2. **Frontend sur Cloudflare Pages** :
   - Build command : `npm run build`
   - Output directory : `dist`
   - Configurez un proxy `/api/*` (Cloudflare Workers / Functions) vers le serveur Node.js ou portez les routes `/api/*` vers Cloudflare Workers avec stockage D1/Supabase PostgreSQL.
