# Image of the site (web/) for docker-compose.dev.yml and docker-compose.local.yml.
# Build context = repository root: the build copies report/ and agent/ into web/ (scripts/copy-shared.mjs).
#
#   target dev      Node only; the code is mounted from the host and runs with `next dev` (hot reload)
#   target runtime  production build (`next build`), started like on the server: node server.js
#
# Same versions as the server (deploy/install.sh): Node.js 22, MariaDB from Ubuntu 24.04 (10.11).

# --- dev ----------------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS dev
# mount points owned by the "node" user (uid 1000), so the named volumes for node_modules and .next
# start writable and the files written into the mounted repository belong to a normal user
RUN mkdir -p /repo/web/node_modules /repo/web/.next && chown -R node:node /repo
USER node
WORKDIR /repo/web
ENV NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000

# --- build --------------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY web/package.json web/package-lock.json ./web/
RUN cd web && npm ci --no-audit --no-fund
# what copy-shared.mjs takes from outside web/
COPY report ./report
COPY agent/windows ./agent/windows
COPY agent/unix/howmuchwaterdidaiused.py ./agent/unix/
COPY web ./web
# `next build` loads the auth module, which needs these set; placeholders, nothing connects and
# they stay in this build stage only (the real values come from docker-compose at run time)
RUN cd web \
 && DATABASE_URL=mysql://build:build@127.0.0.1:3306/build \
    BETTER_AUTH_URL=http://localhost:3000 \
    BETTER_AUTH_SECRET=build-only-placeholder-not-used-at-run-time \
    npm run build \
 && npm prune --omit=dev --no-audit --no-fund

# --- runtime ------------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY --from=build --chown=node:node /repo/web ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# tables are created / updated on every start (safe to repeat), then the site starts like on the server
CMD ["sh", "-c", "node scripts/migrate.mjs && exec node server.js"]
