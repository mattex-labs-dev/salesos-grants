# syntax=docker/dockerfile:1
# Multi-stage image: TypeScript and tests never reach production.
FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json .nvmrc ./
COPY src ./src
COPY web ./web
COPY data/grants ./data/grants
COPY scripts/lint.mjs ./scripts/lint.mjs
RUN npm run lint && npm run typecheck && npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    SALESOS_GRANTS_HOST=0.0.0.0 \
    SALESOS_GRANTS_CATALOG_REFRESH_MS=0
WORKDIR /app

COPY --from=build --chown=node:node /app/lib ./lib
COPY --from=build --chown=node:node /app/data/grants ./data/grants
COPY --from=build --chown=node:node /app/web ./web
COPY --from=build --chown=node:node /app/package.json ./package.json
RUN mkdir -p /app/data/runtime && chown -R node:node /app/data/runtime

USER node
EXPOSE 3000

# Liveness is intentionally dependency-light; readiness is available at
# /health/ready for orchestrators that should wait for catalog/runtime state.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# A non-loopback bind is safe only when the required public controls are passed
# as runtime environment/secrets; otherwise the application fails closed.
CMD ["node", "lib/cli.js", "server", "--host", "0.0.0.0"]
