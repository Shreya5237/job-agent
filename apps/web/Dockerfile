FROM node:22-alpine AS builder
WORKDIR /app

ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_API_URL

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

COPY package.json package-lock.json* tsconfig.base.json ./
COPY shared/package.json ./shared/
COPY apps/web/package.json ./apps/web/

RUN npm ci --ignore-scripts

COPY shared ./shared
COPY apps/web ./apps/web

RUN npm run build --workspace=@job-agent/shared \
 && npm run build --workspace=@job-agent/web

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app ./
EXPOSE 3000
CMD ["npm", "run", "start", "--workspace=@job-agent/web", "--", "-p", "3000"]
