# Déploiement (VPS)

Première installation sur un VPS Linux avec Docker, Nginx et Certbot.  
Les déploiements suivants : merge sur `main` → GitHub Actions (build image GHCR + SSH).

Remplace les placeholders `<IP_DU_VPS>` et `<UTILISATEUR>` (compte SSH non-root sur le serveur).

## 1. DNS

Crée un enregistrement **A** : `assistant` → `<IP_DU_VPS>`.

Ne touche pas aux enregistrements mail (MX, SPF, DKIM, DMARC, autodiscover) du domaine principal.

## 2. Répertoire applicatif

```bash
sudo mkdir -p /opt/rag-assistant
sudo chown <UTILISATEUR>:<UTILISATEUR> /opt/rag-assistant
```

Le workflow de déploiement y copie `docker-compose.prod.yml` et `deploy/scripts/`.

## 3. Secrets (`.env`)

Sur le serveur uniquement (`/opt/rag-assistant/.env`) :

1. Partir de [`.env.example`](.env.example)
2. Renseigner au minimum `LLM_API_KEY`, `VISITOR_HASH_SECRET`, `ALLOWED_ORIGINS`
3. `chmod 600 /opt/rag-assistant/.env`

Ce fichier ne doit jamais être commité.

## 4. Sudoers (déploiement SSH)

Autoriser uniquement le script de déploiement (adapter `<UTILISATEUR>`) :

```bash
sudo visudo -f /etc/sudoers.d/rag-assistant-deploy
```

```
<UTILISATEUR> ALL=(root) NOPASSWD: /opt/rag-assistant/deploy/scripts/remote-deploy.sh
```

## 5. Nginx + TLS

1. Installer la conf [`deploy/nginx/assistant.codebytoma.fr.conf`](deploy/nginx/assistant.codebytoma.fr.conf)
2. Ajouter la zone `limit_req` indiquée en tête de ce fichier
3. `nginx -t` puis recharger Nginx
4. Certificat : `certbot --nginx -d assistant.codebytoma.fr --redirect`

Le conteneur écoute seulement `127.0.0.1:3002`. Ne publie pas le port applicatif sur `0.0.0.0`.

## 6. GitHub

- Secrets d’organisation : `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` (restreints à ce dépôt)
- Secret scanning + protection de la branche `main`
- Sur le VPS : login GHCR une fois (`docker login ghcr.io`)

## 7. Premier déploiement

1. `data/index.json` à jour (`npm run ingest` si la base a changé)
2. Merge / push sur `main` → workflow **Deploy**

## Précautions

- Garder une seconde session SSH ouverte pendant les tests firewall / Nginx
- Ne pas casser le DNS mail en même temps que le sous-domaine `assistant`
- Binding Docker sur `127.0.0.1` uniquement (évite de contourner le firewall)
