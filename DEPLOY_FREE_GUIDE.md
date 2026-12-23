# Guía 100% Gratuita: Turso Cloud + Publicar en Internet + APK/AAB Firmada

Todo este flujo usa **herramientas y URLs gratuitas** (sin comprar dominio).

---

## Parte 1 — Base de Datos Persistente Gratis (Turso Cloud)

Tu backend ahora soporta **Turso (SQLite en la nube)** de forma automática mediante `@libsql/client/web`.
- **Si configuras** `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`, tus usuarios, posts, comentarios, grupos, páginas, chat, fuentes y tracks quedan guardados **permanentemente en la nube** aunque el servidor se duerma o se reinicie.
- **Si las dejas vacías**, usa SQLite local (`server/data/rappers_socials.db`).

### Pasos en Turso (gratis, sin tarjeta)
1. Crea cuenta en [turso.tech](https://turso.tech).
2. Crea una base de datos llamada `rappers-socials`.
3. Copia tu **`Database URL`** (`libsql://...`).
4. Genera y copia tu **`Auth Token`**.
5. Agrega ambas como variables de entorno en tu hosting (o en tu `.env` local — **nunca las subas a GitHub**):
   - `TURSO_DATABASE_URL` = `libsql://...`
   - `TURSO_AUTH_TOKEN` = `eyJ...`

---

## Parte 2 — Almacenamiento Permanente de Archivos (Cloudinary Gratis)

Tu backend sube automáticamente **fotos, GIF, videos, MP3/WAV y fuentes** a **Cloudinary** cuando detecta las variables de entorno (sin tarjeta y sin instalar paquetes extra). Si se dejan vacías, guarda en disco local.

### Pasos en Cloudinary (gratis, sin tarjeta)
1. Crea cuenta en [cloudinary.com](https://cloudinary.com).
2. En el **Dashboard**, copia:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   *(O solo `CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name`.)*
3. Agrégalas en tu hosting junto con `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`.
4. Verifica en `https://TU-URL/api/health` que responda:
   `"database": "turso-cloud"` y `"storage": "cloudinary"`.

---

## Parte 3 — Publicarla en Internet con URL HTTPS Gratis (sin dominio)

Ya tienes [Dockerfile](Dockerfile) listo en el repo (`nestoranzola481-cyber/Rapers-Socials`).

### Opción A: Blitz.cloud (Docker gratis, sin tarjeta)
1. Crea cuenta en [blitz.cloud](https://blitz.cloud).
2. Conecta o despliega el `Dockerfile` de tu repo.
3. Configura las variables: `NODE_ENV=production`, `SEED_DEMO=false`, `PORT=7860`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.
4. Te da un subdominio gratis `.prod.page`.

### Opción B: SnapDeploy (Docker gratis, sin tarjeta)
1. Crea cuenta en [snapdeploy.dev](https://snapdeploy.dev) (100 horas/mes gratis).
2. Despliega desde tu `Dockerfile` con las mismas variables de entorno.

### Opción C: Cloudflare Tunnel (desde tu propio teléfono/PC, sin tarjeta ni cuentas)
Permite compartir tu app desde cualquier red al instante usando `cloudflared` (solo necesitas que el servidor y el túnel estén encendidos).

> **Nota sobre "dormirse":** en planes gratis, si nadie entra por 15–30 minutos, el servidor entra en reposo y **despierta solo** cuando alguien abre la URL (tarda 20–60 s). Con **Turso Cloud**, ningún dato de usuario se pierde al dormir o reiniciar.

*(Opcional para Spotify API oficial: agrega `SPOTIFY_CLIENT_ID` y `SPOTIFY_CLIENT_SECRET` en las variables de entorno. Sin ellas usa vistas previas de 30s + enlace directo.)*

---

## Parte 3 — Compilar APK y AAB Firmada Gratis (GitHub Actions)

No necesitas instalar Android Studio ni llenar el teléfono en Termux. El archivo [.github/workflows/build-android.yml](.github/workflows/build-android.yml) compila la app gratis en la nube.

### A) Crear tu llave de firma (`.jks`) — solo una vez
En un PC con Java (o con `keytool`), genera tu keystore y **guárdalo en un lugar seguro** (nunca lo subas a Git):
```bash
keytool -genkeypair -v -keystore release-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias rappers
```
Conviértelo a Base64 para GitHub:
```bash
base64 -w 0 release-key.jks
```

### B) Agregar los Secrets en GitHub
En tu repositorio: **Settings → Secrets and variables → Actions → New repository secret**:
- `ANDROID_KEYSTORE_BASE64` → texto Base64 de tu `.jks`
- `ANDROID_KEYSTORE_PASSWORD` → contraseña del keystore
- `ANDROID_KEY_ALIAS` → alias (`rappers`)
- `ANDROID_KEY_PASSWORD` → contraseña del alias

*(Si aún no creas los secrets, el workflow igual genera un APK de prueba `debug`.)*

### C) Ejecutar la compilación
1. Ve a tu repo en GitHub → pestaña **Actions**.
2. Elige **Build Android APK & AAB** → **Run workflow**.
3. En `api_url`, pega la URL HTTPS pública de tu servidor.
4. Al terminar (~4-6 min), descarga los archivos en **Artifacts**:
   - `rappers-socials-release-signed-apk` → instálala gratis directo en Android.
   - `rappers-socials-release-signed-aab` → lista para subir a Google Play Store.

---

## Nota sobre Google Play Store
- Turso gratis, el hosting Docker gratis, GitHub Actions, Capacitor, la firma y distribuir el **`.apk`** directamente son **100% gratis**.
- El único costo inevitable si luego quieres publicarla en la tienda oficial es el registro de desarrollador de **Google Play Console** (**\$25** pago único que cobra Google directamente).
