# Builder — install deps and compile TypeScript.
FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runner — production dependencies only, non-root.
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 appuser

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder --chown=appuser:nodejs /app/dist ./dist
COPY --from=builder --chown=appuser:nodejs /app/public ./public
COPY --from=builder --chown=appuser:nodejs /app/data ./data
COPY --from=builder --chown=appuser:nodejs /app/knowledge ./knowledge

USER appuser

EXPOSE 3000

CMD ["node", "--import", "./dist/instrument.js", "dist/server.js"]