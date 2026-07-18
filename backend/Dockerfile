# ---- Build stage ----
FROM node:20-alpine AS base
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src

# ---- Runtime ----
ENV NODE_ENV=production
EXPOSE 4000

# Run migrations then start the server. On platforms where you'd rather run
# migrations as a separate release step (Render/Railway release commands),
# swap this CMD for just `node src/server.js` and run
# `npx prisma migrate deploy` in your platform's release/build hook instead.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
