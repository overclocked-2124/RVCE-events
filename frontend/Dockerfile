FROM node:22-alpine AS deps
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
ENV PLATFORM_PROTO_PATH=/app/api/proto/platform/v1/platform_service.proto
ENV APP_ASSET_DIR=/var/lib/rvce-events/assets
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs \
 && mkdir -p .next "$APP_ASSET_DIR" \
 && chown -R nextjs:nodejs .next "$(dirname "$APP_ASSET_DIR")"
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY api/proto/platform/v1/platform_service.proto /app/api/proto/platform/v1/platform_service.proto
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
