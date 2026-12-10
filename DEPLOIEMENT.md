# Déploiement — assistant CodeByToma (rag-assistant)

Guide simple pour la **première** mise en place sur le VPS. Les mises à jour suivantes se font par `git push` sur `main` (GitHub Actions s’occupe du reste).

**Placeholders** : remplace `<IP_DU_VPS>` et `<UTILISATEUR>` par tes valeurs (ex. utilisateur SSH `toma`).

## 1. DNS

- Chez Hostinger (ou ton registrar), ajoute un enregistrement **A** :
  - `assistant` → `<IP_DU_VPS>`
- **Ne modifie pas** les MX, TXT (SPF, DMARC), clés DKIM, `autodiscover`, etc. : l’e-mail `contact@codebytoma.fr` en dépend.
- Attends la propagation DNS avant Certbot.

## 2. Dossier application sur le VPS

```bash
sudo mkdir -p /opt/rag-assistant
sudo chown <UTILISATEUR>:<UTILISATEUR> /opt/rag-assistant
```

Le workflow GitHub copiera `docker-compose.prod.yml` et `deploy/scripts/` à chaque déploiement.

## 3. Fichier `.env` (secrets)

Sur le VPS, dans `/opt/rag-assistant/.env` :

- Copie depuis `.env.example` du dépôt.
- Renseigne `LLM_API_KEY`, `VISITOR_HASH_SECRET`, `SENTRY_DSN` (optionnel), etc.
- **Jamais** dans Git.

```bash
chmod 600 /opt/rag-assistant/.env
```

## 4. Sudoers (script de déploiement)

Pour que le workflow SSH puisse redémarrer les conteneurs sans mot de passe :

```bash
sudo visudo -f /etc/sudoers.d/rag-assistant-deploy
```

Contenu type (adapter `<UTILISATEUR>`) :

```
<UTILISATEUR> ALL=(root) NOPASSWD: /opt/rag-assistant/deploy/scripts/remote-deploy.sh
```

## 5. Nginx + Certbot

1. Copie `deploy/nginx/assistant.codebytoma.fr.conf` vers `/etc/nginx/sites-available/assistant.codebytoma.fr`.
2. Ajoute la zone de rate limit dans `http {}` (voir le commentaire en tête du fichier), par ex. `/etc/nginx/conf.d/assistant-rate-limit.conf`.
3. Active le site : lien symbolique dans `sites-enabled/`.
4. `sudo nginx -t` puis `sudo systemctl reload nginx`.
5. Premier certificat : `sudo certbot --nginx -d assistant.codebytoma.fr --redirect` (ajoute `www` si besoin).

Le conteneur écoute **uniquement** `127.0.0.1:3002` → Nginx expose le HTTPS public. **Ne pas** ouvrir de port applicatif dans UFW / pare-feu Hostinger.

## 6. GitHub — organisation CodeByToma

- Secrets d’org : `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` — policy **Selected repositories**, inclure ce dépôt.
- **Secret scanning** et alertes activées sur le dépôt.
- Branche **`main` protégée** (reviews / checks selon ta politique).
- Sur le VPS : connexion GHCR déjà faite une fois (`sudo docker login ghcr.io`).

## 7. Premier déploiement

1. Vérifie que `data/index.json` est à jour (`npm run ingest` en local, commit si nécessaire).
2. Push sur `main` → workflow **Deploy** : build image, push `ghcr.io/codebytoma/rag-assistant:latest`, SSH + `remote-deploy.sh`.

## Risques à avoir en tête

| Risque | Conseil |
| --- | --- |
| DNS / firewall | Mauvaise règle = site ou SSH inaccessible ; garder une 2ᵉ session SSH ouverte pendant les tests. |
| MX / mail | Ne pas toucher aux enregistrements mail lors des changements DNS. |
| Docker et UFW | Sans binding `127.0.0.1`, un port publié contourne le firewall. |
| Secrets | `.env` chmod 600 ; rien de sensible dans les logs. |

Support : contact@codebytoma.fr