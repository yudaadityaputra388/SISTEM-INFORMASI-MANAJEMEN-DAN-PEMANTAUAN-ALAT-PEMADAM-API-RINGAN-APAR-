# ---- Tahap 1: build frontend (React + Vite) ----
FROM node:22-slim AS frontend
WORKDIR /app/frontend-apar
COPY frontend-apar/package*.json ./
RUN npm ci
COPY frontend-apar/ ./
RUN npm run build

# ---- Tahap 2: backend yang juga melayani hasil build frontend ----
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/backend-apar
COPY backend-apar/package*.json ./
RUN npm ci --omit=dev
COPY backend-apar/ ./
COPY --from=frontend /app/frontend-apar/dist /app/frontend-apar/dist

ENV PORT=5000
EXPOSE 5000
USER node
CMD ["node", "server.js"]
