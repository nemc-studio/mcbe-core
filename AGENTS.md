# mcbe-core AGENTS.md

## Purpose

`mcbe-core` is the shared pure-code toolkit and renderer-agnostic Bedrock 1.21.50 visual core for NEMC Studio (`nemc-studio/mcbe-core`) and Minecraft Bedrock projects.

## Hard Rules

- **NEVER commit APKs, `.mcpack`, `.mcworld`, or copyrighted Mojang/NetEase game assets** (textures, skins, audio, fonts, models) into this repository.
- Unpacked vanilla assets live **outside Git** in `/wuxie/data/mc-assets/<version>/` (default slot: `netease-1.21.50`), generated deterministically by `python3 tools/extract.py`.
- `@mcbe-core/visual` MUST stay pure TypeScript with **zero** Three.js, WebGPU, WebGL, or DOM dependencies. Rendering backends belong in thin consumer adapters.
- Always run `pnpm build` and commit updated `packages/*/dist/*.{js,d.ts}` when changing exported TypeScript sources, because Node 22 `--experimental-strip-types` rejects raw `.ts` files under `node_modules/`.

## Commands

- Install: `pnpm install`
- Run all tests (TS + Python + leak guard): `pnpm test`
- Typecheck: `pnpm typecheck`
- Extract APK to canonical store: `python3 tools/extract.py --apk <path/to/base.apk> --out /wuxie/data/mc-assets/netease-1.21.50`
- Verify canonical store: `python3 tools/doctor.py --dir /wuxie/data/mc-assets/netease-1.21.50`
- Sync declared manifest subset into build output: `pnpm sync-assets --manifest <path> --out <dir>`
