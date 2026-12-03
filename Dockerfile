# One image for the migrate step, API, worker and web; docker-compose.yml picks the command.
FROM node:26-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
RUN npm ci

COPY . .
RUN npm run build --workspace @wepush/web
