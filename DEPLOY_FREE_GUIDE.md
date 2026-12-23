# Guía 100% Gratuita: Publicar en Internet + Compilar APK/AAB Firmada

Todo este flujo usa **herramientas y URLs gratuitas** (sin comprar dominio).

---

## Parte 1 — Subir el código a GitHub (Gratis)

Desde la carpeta del proyecto:
```bash
cd "$HOME/app de chat"
git init
git add .
git commit -m "Rappers Socials producción limpia"
```
Crea un repositorio vacío en [github.com/new](https://github.com/new) y súbelo:
```bash
git remote add origin https://github.com/TU_USUARIO/rappers-socials.git
git branch -M main
git push -u origin main
```
*(El `.gitignore` ya protege tu base de datos local, archivos subidos, `.env` y llaves `.jks`.)*

---

## Parte 2 — Publicarla en Internet con URL HTTPS Gratis (sin dominio)

### Opción A: Render Free (`https://tu-app.onrender.com`)
1. Crea cuenta gratis en [render.com](https://render.com) (sin pagar dominio).
2. Pulsa **New → Blueprint** y elige tu repo de GitHub (detectará automáticamente [render.yaml](render.yaml) y [Dockerfile](Dockerfile)).
3. Al desplegar te dará una URL gratis `https://rappers-socials.onrender.com` con HTTPS y WebSockets.

> **Importante del plan gratuito de Render:** el servidor se duerme tras ~15 min sin visitas (tarda unos segundos en despertar) y el disco es temporal (si se reinicia, se reinicia la BD SQLite).

### Opción B: Hugging Face Spaces Free (`https://tu-usuario-rappers-socials.hf.space`)
1. Crea cuenta gratis en [huggingface.co](https://huggingface.co) (no pide tarjeta).
2. **New Space → SDK: Docker → Blank** (público).
3. Sube el repo con nuestro [Dockerfile](Dockerfile) y configura la variable `PORT=7860` y `SEED_DEMO=false`.
4. Te da una URL permanente `https://TU_USUARIO-rappers-socials.hf.space`.

*(Opcional si quieres usar **Spotify API oficial**: agrega `SPOTIFY_CLIENT_ID` y `SPOTIFY_CLIENT_SECRET` en las variables de entorno del hosting. Sin ellas sigue funcionando con vistas previas de 30s + enlace directo.)*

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
3. En `api_url`, pega la URL gratis de tu servidor (ej: `https://rappers-socials.onrender.com`).
4. Al terminar (~4-6 min), descarga los archivos en **Artifacts**:
   - `rappers-socials-release-signed-apk` → instálala gratis directo en Android.
   - `rappers-socials-release-signed-aab` → lista para subir a Google Play Store.

---

## Nota sobre Google Play Store
- El hosting, GitHub Actions, Capacitor, la firma y distribuir el **`.apk`** directamente (o en GitHub Releases) son **100% gratis**.
- El único costo inevitable es el registro de desarrollador de **Google Play Console** (**\$25** pago único que cobra Google directamente).
- Antes de publicar en Play Store necesitarás:
  - URL pública de Política de Privacidad (puedes alojarla gratis en GitHub Pages).
  - Ícono 512×512 PNG, gráfico destacado 1024×500 y capturas.
  - En cuentas personales nuevas, Google exige 12 evaluadores durante 14 días en prueba cerrada.
