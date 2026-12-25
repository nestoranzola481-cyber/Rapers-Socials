import json
import os
import pathlib
import re
import sys
from PIL import Image, ImageDraw


def generate_icons_and_splash(res_dir: pathlib.Path, icon_src_path: pathlib.Path) -> None:
    src = Image.open(icon_src_path).convert("RGBA")
    side = min(src.size)
    left = (src.width - side) // 2
    top = (src.height - side) // 2
    src = src.crop((left, top, left + side, top + side))

    bg_xml = res_dir / "values" / "ic_launcher_background.xml"
    if bg_xml.exists():
        bg_xml.write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#09090D</color>\n</resources>\n',
            encoding="utf-8",
        )

    densities = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    fg_densities = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}

    for name, size in densities.items():
        mdir = res_dir / f"mipmap-{name}"
        mdir.mkdir(parents=True, exist_ok=True)

        sq = src.resize((size, size), Image.Resampling.LANCZOS)
        sq.save(mdir / "ic_launcher.png")

        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
        rnd = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        rnd.paste(sq, (0, 0), mask)
        rnd.save(mdir / "ic_launcher_round.png")

        fsize = fg_densities[name]
        inner = int(fsize * 0.72)
        offset = (fsize - inner) // 2
        fg = Image.new("RGBA", (fsize, fsize), (0, 0, 0, 0))
        fg_logo = src.resize((inner, inner), Image.Resampling.LANCZOS)
        fg.paste(fg_logo, (offset, offset), fg_logo)
        fg.save(mdir / "ic_launcher_foreground.png")

    for splash_path in res_dir.rglob("splash.png"):
        with Image.open(splash_path) as existing:
            w, h = existing.size
        canvas = Image.new("RGBA", (w, h), (9, 9, 13, 255))
        logo_dim = max(64, int(min(w, h) * 0.45))
        slogo = src.resize((logo_dim, logo_dim), Image.Resampling.LANCZOS)
        canvas.paste(slogo, ((w - logo_dim) // 2, (h - logo_dim) // 2), slogo)
        canvas.convert("RGB").save(splash_path)

    # Also export 512x512 store listing icon if requested via --export-store-icon
    if "--export-store-icon" in sys.argv:
        out = pathlib.Path("store-icon-512.png")
        src.resize((512, 512), Image.Resampling.LANCZOS).save(out)
        print("Exported:", out)


def patch_manifest_and_activity() -> None:
    manifest_path = pathlib.Path("android/app/src/main/AndroidManifest.xml")
    xml = manifest_path.read_text(encoding="utf-8")

    perms = """
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
    <queries>
        <intent>
            <action android:name="android.media.action.IMAGE_CAPTURE" />
        </intent>
        <intent>
            <action android:name="android.media.action.VIDEO_CAPTURE" />
        </intent>
    </queries>
"""
    if "android.permission.RECORD_AUDIO" not in xml:
        xml = xml.replace("<application", perms + "\n    <application", 1)
        manifest_path.write_text(xml, encoding="utf-8")

    main_files = list(pathlib.Path("android/app/src/main/java").rglob("MainActivity.java"))
    if not main_files:
        raise SystemExit("MainActivity.java not found")
    main_path = main_files[0]
    src = main_path.read_text(encoding="utf-8")
    pkg_match = re.search(r"package\s+([^;]+);", src)
    pkg = pkg_match.group(1) if pkg_match else "com.rapperssocials.app"

    new_src = f"""package {pkg};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {{
    private static final int REQ_MEDIA_PERMS = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        requestRuntimeMediaPermissions();
    }}

    private void requestRuntimeMediaPermissions() {{
        List<String> needed = new ArrayList<>();
        String[] base = new String[] {{
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.CAMERA
        }};
        for (String p : base) {{
            if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) {{
                needed.add(p);
            }}
        }}
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {{
            String[] media = new String[] {{
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_VIDEO,
                Manifest.permission.READ_MEDIA_AUDIO
            }};
            for (String p : media) {{
                if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) {{
                    needed.add(p);
                }}
            }}
        }}
        if (!needed.isEmpty()) {{
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_MEDIA_PERMS);
        }}
    }}
}}
"""
    main_path.write_text(new_src, encoding="utf-8")
    print("Patched MainActivity & AndroidManifest:", main_path)


def patch_gradle_version() -> None:
    pkg = json.loads(pathlib.Path("package.json").read_text(encoding="utf-8"))
    version_name = os.environ.get("APP_VERSION_NAME") or str(pkg.get("version", "1.0.0")).lstrip("v")
    version_code = int(os.environ.get("APP_VERSION_CODE") or pkg.get("versionCode", 1))

    gradle_path = pathlib.Path("android/app/build.gradle")
    gradle = gradle_path.read_text(encoding="utf-8")
    gradle = re.sub(r"versionCode\s+\d+", f"versionCode {version_code}", gradle)
    gradle = re.sub(r'versionName\s+"[^"]*"', f'versionName "{version_name}"', gradle)
    gradle_path.write_text(gradle, encoding="utf-8")
    print(f"Patched build.gradle -> versionCode={version_code}, versionName={version_name}")


if __name__ == "__main__":
    generate_icons_and_splash(pathlib.Path("android/app/src/main/res"), pathlib.Path("resources/apk-icon.jpg"))
    patch_manifest_and_activity()
    patch_gradle_version()
