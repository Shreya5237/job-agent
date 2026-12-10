FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY shared/package.json ./shared/
COPY ai/package.json ./ai/
COPY integrations/base/package.json ./integrations/base/
COPY integrations/registry/package.json ./integrations/registry/
COPY workers/package.json ./workers/
COPY automation/package.json ./automation/
COPY apps/api/package.json ./apps/api/

RUN npm ci --ignore-scripts

COPY shared ./shared
COPY ai ./ai
COPY integrations ./integrations
COPY workers ./workers
COPY automation ./automation
COPY apps/api ./apps/api

RUN npm run build --workspace=@job-agent/shared \
 && npm run build --workspace=@job-agent/integrations-base \
 && npm run build --workspace=@job-agent/integrations \
 && npm run build --workspace=@job-agent/ai \
 && npm run build --workspace=@job-agent/workers \
 && npm run build --workspace=@job-agent/automation \
 && npm run build --workspace=@job-agent/api

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY --from=builder /app ./
EXPOSE 8080
CMD ["node", "apps/api/dist/index.js"]
