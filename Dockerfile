FROM node:22-alpine AS build

WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build -w client

FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production PORT=5000
RUN apk add --no-cache libstdc++ \
    && apk add --no-cache --virtual .build-deps python3 make g++
COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm ci --omit=dev --workspace=server --include-workspace-root=false --no-audit --no-fund \
    && apk del .build-deps
COPY --chown=node:node server ./server
COPY --from=build --chown=node:node /app/client/dist ./client/dist

USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:5000/api/v1/health').then(response => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server/src/index.js"]
