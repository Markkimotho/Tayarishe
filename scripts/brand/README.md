# Tayarishe app artwork

The folded hummingbird in `frontend/public/favicon.svg` is the master vector. Keep its silhouette and the eye legible at 24 pixels. Run `python scripts/brand/make_logo.py` with Pillow, librsvg's `rsvg-convert` and the mobile dependencies installed. This produces the Manrope wordmarks, PWA icons, Android adaptive layers, iOS icon and transparent launch artwork. Verify launcher masks and splash backgrounds on installed release builds.

The seven study illustrations are original Blender models. In the [portrait environment](../../mobile/portraits/README.md), run `python scripts/brand/study_icons.py` or pass specific names such as `tutor cards`. The 320px WebPs in `mobile/assets/study` are shared by the apps. The web build copies these and the five public sample portraits into `public/study`. Run `bash scripts/social-card/render.sh` to refresh the link preview.

Use the illustrations for empty screens and results. Use Lucide for compact web navigation and actions, and the platform symbols on mobile. Label interactive controls and keep adjacent decorative artwork out of the accessibility tree.
