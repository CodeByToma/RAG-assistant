#!/usr/bin/env bash
set -euo pipefail
APP_DIR="/opt/rag-assistant"
COMPOSE_FILE="docker-compose.prod.yml"
SERVICE_NAME="app"
MAX_WAIT_SECONDS=120
SLEEP_SECONDS=5
cd "${APP_DIR}"
echo "==> Tirage de l'image ${SERVICE_NAME}…"
docker compose -f "${COMPOSE_FILE}" pull
echo "==> Redémarrage des conteneurs…"
docker compose -f "${COMPOSE_FILE}" up -d --remove-orphans
echo "==> Attente du healthcheck (max ${MAX_WAIT_SECONDS}s)…"
elapsed=0
while (( elapsed < MAX_WAIT_SECONDS )); do
  status="$(docker compose -f "${COMPOSE_FILE}" ps --status running --format '{{.Health}}' "${SERVICE_NAME}" 2>/dev/null || true)"
  if [[ "${status}" == "healthy" ]]; then
    echo "==> Healthcheck OK."
    echo "==> Nettoyage des anciennes images…"
    docker image prune -f
    echo "==> Déploiement terminé."
    exit 0
  fi
  container_state="$(docker compose -f "${COMPOSE_FILE}" ps --format '{{.State}}' "${SERVICE_NAME}" 2>/dev/null || true)"
  if [[ "${container_state}" != "running" && "${elapsed}" -ge 15 ]]; then break; fi
  if [[ "${status}" == "unhealthy" && "${elapsed}" -ge 30 ]]; then break; fi
  sleep "${SLEEP_SECONDS}"
  elapsed=$((elapsed + SLEEP_SECONDS))
done
echo "ERREUR: le healthcheck de ${SERVICE_NAME} a échoué après ${elapsed}s (état: ${status:-inconnu})." >&2
echo "==> Derniers logs du conteneur (sans afficher .env) :" >&2
docker compose -f "${COMPOSE_FILE}" logs --tail=80 "${SERVICE_NAME}" >&2 || true
exit 1