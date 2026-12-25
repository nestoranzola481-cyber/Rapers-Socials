# Guía de Publicación Open Source (Orion Store, Obtainium, IzzyOnDroid & F-Droid)

Este repositorio ya cumple con la estructura estándar para distribución de código abierto en Android:
- **Licencia:** `LICENSE` (MIT)
- **App ID:** `com.rapperssocials.app`
- **Metadatos Fastlane:** `fastlane/metadata/android/es-ES/` y `en-US/`
- **Releases firmados automáticos:** `.github/workflows/build-android.yml` al hacer `git push origin v1.0.0` (o cualquier tag `v*`).

---

## 1. Orion Store (más rápido)
1. **Desde la app Orion Store en Android:**
   - Abre la sección de envío comunitario (**App Submission**).
   - Pega la URL del repositorio: `https://github.com/nestoranzola481-cyber/Rapers-Socials`
   - Orion detectará automáticamente el último Release firmado (`.apk`).
2. **Desde GitHub (`Orion-Data`):**
   - Ve a https://github.com/RookieEnough/Orion-Data/issues/new/choose
   - Elige la plantilla **App Submission** e indica:
     - Repo: `https://github.com/nestoranzola481-cyber/Rapers-Socials`
     - Package ID: `com.rapperssocials.app`
     - Categoría: Social / Music

---

## 2. Obtainium (instalación directa desde GitHub Releases)
- Abre **Obtainium** en Android → **Añadir App** → URL:
  `https://github.com/nestoranzola481-cyber/Rapers-Socials`
- Automáticamente descargará `rappers-socials-v*-release.apk` y avisará cuando subas un nuevo tag `v*`.

---

## 3. IzzyOnDroid (repositorio compatible con F-Droid)
- IzzyOnDroid toma directamente tu **APK Release firmado** desde GitHub Releases y lee `fastlane/metadata/android/` para descripción, ícono y capturas.
- Antes de enviar, añade de ser posible 2–4 capturas de pantalla de tu teléfono en:
  `fastlane/metadata/android/es-ES/images/phoneScreenshots/` (`01.png`, `02.png`...).
- Abre la solicitud en https://codeberg.org/IzzyOnDroid/repo (o sigue las instrucciones actuales en https://apt.izzysoft.de/fdroid/).

---

## 4. F-Droid Oficial (`fdroiddata`)
F-Droid compila desde el código fuente en sus propios servidores y firma el APK con su llave oficial.
Tu app **no utiliza Firebase ni Google Play Services**; dado que se conecta a `https://rapperssocials.prod.page`, llevará de forma normal la etiqueta informativa `NonFreeNet`.

Receta base de compilación (`metadata/com.rapperssocials.app.yml`) para enviar en **GitLab (`fdroid/fdroiddata`)**:

```yaml
Categories:
  - Internet
  - Multimedia
License: MIT
AuthorName: Rappers Socials
SourceCode: https://github.com/nestoranzola481-cyber/Rapers-Socials
IssueTracker: https://github.com/nestoranzola481-cyber/Rapers-Socials/issues
Changelog: https://github.com/nestoranzola481-cyber/Rapers-Socials/releases

AutoName: Rappers Socials
AntiFeatures:
  NonFreeNet: Conecta con la red social alojada en https://rapperssocials.prod.page.

RepoType: git
Repo: https://github.com/nestoranzola481-cyber/Rapers-Socials.git

Builds:
  - versionName: 1.0.0
    versionCode: 1
    commit: v1.0.0
    subdir: android/app
    gradle:
      - yes
    prebuild:
      - corepack enable
      - pnpm install --frozen-lockfile
      - VITE_API_URL=https://rapperssocials.prod.page pnpm run build
      - pnpm add -D @capacitor/cli @capacitor/core @capacitor/android
      - npx cap add android
      - npx cap sync android
      - python3 scripts/setup_android.py
```

> **Tip para futuras actualizaciones:**
> 1. Sube `version` y `versionCode` en `package.json` (ej. `"version": "1.0.1"`, `"versionCode": 2`).
> 2. Crea `fastlane/metadata/android/es-ES/changelogs/2.txt` (y `en-US/changelogs/2.txt`).
> 3. Haz commit, crea el tag (`git tag v1.0.1`) y súbelo (`git push origin main v1.0.1`).
> GitHub Actions compilará y publicará automáticamente el nuevo GitHub Release firmado.
