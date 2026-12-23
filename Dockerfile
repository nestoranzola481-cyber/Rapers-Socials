# Imagen ligera con Node 24 (incluye node:sqlite nativo sin flags)
FROM node:24-slim

WORKDIR /app

# Habilitar pnpm vía Corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

# Instalar dependencias
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Copiar código y compilar frontend
COPY . .
RUN pnpm run build

# Crear carpetas persistentes de datos y uploads
RUN mkdir -p /app/server/data /app/server/uploads/media /app/server/uploads/fonts /app/server/uploads/demo

ENV NODE_ENV=production
ENV SEED_DEMO=false
ENV PORT=3001

EXPOSE 3001

CMD ["node", "server/index.js"]
