# One image for the whole monorepo: docker-compose.yml runs the API and the web app from it.
FROM node:24-slim

WORKDIR /app

# Dependencies first, so editing source code does not reinstall them.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# Scripts are skipped: `prepare` would build the shared package before its source is copied.
RUN npm ci --ignore-scripts

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
RUN npm run build:shared && npm run build

ENV NODE_ENV=production
