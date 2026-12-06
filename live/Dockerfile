# Live relay for self-hosting: a single small Node process (no database, no storage).
# Built from the repository root: docker build -f live/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY live ./live
RUN npx esbuild live/serve.ts --bundle --platform=node --format=cjs --outfile=dist/serve.cjs \
      --external:bufferutil --external:utf-8-validate --log-level=warning

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/dist/serve.cjs ./serve.cjs
USER app
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "serve.cjs"]
