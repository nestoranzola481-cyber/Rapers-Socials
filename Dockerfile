# Imagen ligera con Node 24 (incluye node:sqlite nativo sin flags)
# Compatible con Hugging Face Spaces (puerto 7860, usuario no-root UID 1000) y otros hostings Docker
FROM node:24-slim

WORKDIR /app

# Habilitar pnpm vía Corepack
RUN corepack enable && corepack prepare pnpm@10 --activate

# Instalar dependencias
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Copiar código y compilar frontend
COPY . .
RUN pnpm run build

# Crear carpetas de datos y uploads con permisos para usuario node (UID 1000)
RUN mkdir -p /app/server/data /app/server/uploads/media /app/server/uploads/fonts /app/server/uploads/demo \
    && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV SEED_DEMO=false
ENV PORT=7860

EXPOSE 7860

CMD ["node", "server/index.js"]
