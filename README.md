# mcbe-core

Shared pure-code toolkit and renderer-agnostic Minecraft Bedrock 1.21.50 visual core for [NEMC Studio](https://github.com/nemc-studio) ([`nemc-studio/mcbe-core`](https://github.com/nemc-studio/mcbe-core)).

**Zero copyrighted game assets or APKs are stored in this repository.** Bring your own Bedrock APK and unpack it locally to an out-of-repo asset store.

## Packages & Tools

- `tools/extract.py` — Deterministic lossless APK extractor (`raw/` + `derived/{font,audio}/` + `manifest.json`).
- `tools/doctor.py` — Asset store integrity and completeness verifier.
- `tools/mcbe_assets.py` — Zero-dependency Python asset store locator (`MC_ASSETS_DIR` precedence).
- `packages/assets` (`@mcbe-core/assets`) — TypeScript asset store locator, manifest reader, and `sync-assets` build-time injector CLI.
- `packages/visual` (`@mcbe-core/visual`) — Renderer-agnostic pure TypeScript Bedrock 1.21.50 visual math & geometry (lightmap curve, directional face shading, sRGB/sky math, Steve 64×64 rig & Molang pose evaluator, 2D-to-3D extruded item mesh generator).

## Quick Start

```bash
# 1. Extract your local Bedrock APK into an out-of-repo canonical store
python3 tools/extract.py \
  --apk /path/to/base.apk \
  --out /wuxie/data/mc-assets/netease-1.21.50

# 2. Verify store integrity
python3 tools/doctor.py --dir /wuxie/data/mc-assets/netease-1.21.50

# 3. Run full test suite (TypeScript + Python + repo leak guard)
pnpm install
pnpm test
```

## License

MIT (applies strictly to the original source code in this repository; Minecraft assets extracted by users remain subject to Mojang / NetEase terms).
