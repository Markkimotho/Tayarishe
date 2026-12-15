# Tayarishe portraits

The web app and both Expo apps read the same 24 transparent WebP assets. Each is a 640 × 640 Cycles render of an original Blender character. The left and right poses rotate the head in 3D before rendering. The apps display the chosen pose as a local image. They send only the existing profile fields, with no face uploads or external avatar service.

The first screen opens the picker without submitting setup. The final step and the avatar on Account open the same controls. A saved monogram remains available until the learner chooses and saves a character.

The standalone `tsconfig.json` lets Vite compile the shared catalogue in web-only installations without resolving Expo’s TypeScript configuration.

## Stable identity

The eight characters of a portrait seed encode the prefix `tp3`, pose (`d`, `l` or `r`), two-digit character ID and two-letter accent code. The workspace prefix is ignored only for recognized portraits. Keep IDs, codes and filenames stable. Other values use the original seeded monogram. Older clients can display a monogram for a portrait seed.

## Rebuild the artwork

From the repository root, use a separate Python 3.11 environment with `bpy==4.5.17`. Blender is only needed to author artwork.

```sh
mkdir -p /tmp/tayarishe-models
PORTRAIT_BLEND_DIR=/tmp/tayarishe-models python scripts/brand/portraits.py
```

Pass names such as `zuri kai` to rebuild specific characters. Set `PORTRAIT_OUT` to render proofs outside the app. Each editable scene has a Head parent, a camera and studio lights. The generator is the source of truth for future renders.

When adding characters, update the catalogue and the literal Metro imports in `mobile/src/components/avatar.tsx`. Run both client suites, export both mobile platforms, build the web app and run `python -m scripts.check_responsive` against the built service. Verify portrait decoding, pose changes, colour contrast, reduced motion and large text on signed devices before release.
