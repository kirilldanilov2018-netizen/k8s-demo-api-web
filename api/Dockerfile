# --- общая база: зависимости ставятся один раз, слой кешируется ---
FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./

# --- стадия тестов: нужна только конвейеру, в итоговый образ не попадает ---
FROM base AS test
RUN npm ci
COPY . .
RUN npm test

# --- итоговый образ: последняя стадия, её собирает обычный `docker build api` ---
FROM base AS prod
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node", "server.js"]
