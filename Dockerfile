FROM node:24-alpine AS deps
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci

FROM deps AS build
WORKDIR /app
COPY . .
RUN npm run build
RUN npm prune --omit=dev

FROM node:24-alpine AS api
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/migrations ./apps/api/migrations
COPY --from=build /app/data/sunaar_kb.jsonl ./data/sunaar_kb.jsonl
RUN mkdir -p /data/uploads /data/chroma /app/data/model-cache /data/site-media && chown -R node:node /app /data
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/productionEntrypoint.js"]
