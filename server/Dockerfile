FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./package.json
COPY server/package.json server/package-lock.json ./server/
WORKDIR /app/server
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build_test?schema=public
RUN npm ci
COPY server/ ./
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=5000
WORKDIR /app/server
COPY --from=build /app/server/package.json ./package.json
COPY --from=build /app/server/package-lock.json ./package-lock.json
COPY --from=build /app/server/node_modules ./node_modules
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/server/prisma ./prisma
RUN mkdir -p /app/server/uploads && chown -R node:node /app/server
USER node
EXPOSE 5000
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/index.js"]
