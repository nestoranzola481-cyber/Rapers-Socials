---
title: Rappers Socials
emoji: 🎤
colorFrom: purple
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# Rappers Socials

Red social Hip-Hop con muros personalizables, Boombox con búsqueda integrada (Local, YouTube y Spotify) y reproducción en segundo plano, Chat Privado/Global/Grupal en tiempo real (WebSockets), fuentes personalizadas y noticias automáticas.

## Despliegue gratuito en Hugging Face Spaces
Este repositorio ya incluye el `Dockerfile` configurado para Hugging Face Spaces (`app_port: 7860`, usuario no-root UID `1000`, `SEED_DEMO=false`).

## Desarrollo local
```bash
pnpm install
pnpm run build
pnpm run start:clean
```
