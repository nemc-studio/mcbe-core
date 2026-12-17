#!/usr/bin/env python3
"""Deterministic lossless extractor for Minecraft Bedrock APKs into the canonical asset store.

Layout produced under <out>:
  manifest.json
  raw/
    resource_packs/
    behavior_packs/
    shaders/
    renderer/
    gui/
    fonts/
    skin_packs/
    definitions/
  derived/
    font/   (glyph_00.png..glyph_FF.png + font_widths.dat)
    audio/  (sound-manifest.json + block-sounds.json + files/**, if seeded)
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path
from typing import Any

RAW_CATEGORIES: tuple[str, ...] = (
    "resource_packs",
    "behavior_packs",
    "shaders",
    "renderer",
    "gui",
    "fonts",
    "skin_packs",
    "definitions",
)

GLYPH_RE = re.compile(r"^glyph_[0-9A-F]{2}\.png$")

KEY_ASSET_CANDIDATES: dict[str, str] = {
    "steve_skin": "raw/resource_packs/vanilla/textures/entity/steve.png",
    "grass_top": "raw/resource_packs/vanilla/textures/blocks/grass_top.png",
    "diamond_sword": "raw/resource_packs/vanilla/textures/items/diamond_sword.png",
    "blocks_json": "raw/resource_packs/vanilla/blocks.json",
    "glyph_00": "derived/font/glyph_00.png",
    "font_widths": "derived/font/font_widths.dat",
    "audio_manifest": "derived/audio/sound-manifest.json",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _detect_asset_prefix(names: list[str]) -> str:
    """Detect whether APK stores assets under 'assets/assets/' (NetEase/Android) or 'assets/'."""
    for name in names:
        if name.startswith("assets/assets/resource_packs/"):
            return "assets/assets/"
    return "assets/"


def _safe_rel_path(rel: str) -> Path:
    parts = [p for p in rel.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise ValueError(f"Unsafe path traversal entry in archive: {rel}")
    return Path(*parts)


def _copy_tree(src: Path, dst: Path) -> int:
    count = 0
    for item in src.rglob("*"):
        if item.is_file():
            rel = item.relative_to(src)
            target = dst / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, target)
            count += 1
    return count


def _ensure_font_widths(font_dir: Path, seed_path: Path | None) -> bool:
    target = font_dir / "font_widths.dat"
    if seed_path and seed_path.is_file():
        shutil.copy2(seed_path, target)
        return True
    if not target.exists():
        # Deterministic 64 KiB fallback table (default glyph span 0x07 per BMP codepoint)
        # when no precomputed font_widths.dat seed is provided.
        target.write_bytes(bytes([0x07]) * 65536)
    return target.is_file()


def extract_apk(
    apk_path: Path,
    out_dir: Path,
    version_id: str = "netease-1.21.50",
    audio_seed: Path | None = None,
    font_widths_seed: Path | None = None,
) -> dict[str, Any]:
    if not apk_path.is_file():
        raise FileNotFoundError(f"APK not found: {apk_path}")

    out_dir.mkdir(parents=True, exist_ok=True)
    raw_root = out_dir / "raw"
    derived_font_dir = out_dir / "derived" / "font"
    derived_audio_dir = out_dir / "derived" / "audio"

    raw_stats: dict[str, dict[str, int]] = {
        cat: {"files": 0, "bytes": 0} for cat in RAW_CATEGORIES
    }
    total_raw_files = 0
    total_raw_bytes = 0

    with zipfile.ZipFile(apk_path, "r") as zf:
        names = zf.namelist()
        prefix = _detect_asset_prefix(names)

        for info in zf.infolist():
            if info.is_dir():
                continue
            name = info.filename
            if not name.startswith(prefix):
                continue
            sub = name[len(prefix) :]
            slash = sub.find("/")
            if slash <= 0:
                continue
            category = sub[:slash]
            if category not in raw_stats:
                continue

            rel_path = _safe_rel_path(sub)
            target = raw_root / rel_path
            target.parent.mkdir(parents=True, exist_ok=True)
            data = zf.read(info)
            target.write_bytes(data)

            raw_stats[category]["files"] += 1
            raw_stats[category]["bytes"] += len(data)
            total_raw_files += 1
            total_raw_bytes += len(data)

    # Derived font layer
    derived_font_dir.mkdir(parents=True, exist_ok=True)
    vanilla_font_src = raw_root / "resource_packs" / "vanilla" / "font"
    glyph_count = 0
    if vanilla_font_src.is_dir():
        for entry in sorted(vanilla_font_src.iterdir()):
            if entry.is_file() and GLYPH_RE.match(entry.name):
                shutil.copy2(entry, derived_font_dir / entry.name)
                glyph_count += 1
    has_font_widths = _ensure_font_widths(derived_font_dir, font_widths_seed)

    # Derived audio layer (optional pre-transcoded seed)
    audio_files = 0
    audio_available = False
    if audio_seed and audio_seed.is_dir():
        derived_audio_dir.mkdir(parents=True, exist_ok=True)
        audio_files = _copy_tree(audio_seed, derived_audio_dir)
        audio_available = (derived_audio_dir / "sound-manifest.json").is_file()
    elif (derived_audio_dir / "sound-manifest.json").is_file():
        audio_files = sum(1 for p in derived_audio_dir.rglob("*") if p.is_file())
        audio_available = True

    key_assets: dict[str, dict[str, Any]] = {}
    for key, rel in KEY_ASSET_CANDIDATES.items():
        candidate = out_dir / rel
        if candidate.is_file():
            key_assets[key] = {
                "path": rel,
                "size": candidate.stat().st_size,
                "sha256": sha256_file(candidate),
            }

    manifest: dict[str, Any] = {
        "schema_version": 1,
        "version_id": version_id,
        "extracted_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "source_apk": {
            "filename": apk_path.name,
            "size": apk_path.stat().st_size,
            "sha256": sha256_file(apk_path),
        },
        "raw": {
            "categories": raw_stats,
            "total_files": total_raw_files,
            "total_bytes": total_raw_bytes,
        },
        "derived": {
            "font": {
                "glyph_files": glyph_count,
                "has_font_widths": has_font_widths,
            },
            "audio": {
                "available": audio_available,
                "files": audio_files,
            },
        },
        "key_assets": key_assets,
    }

    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Extract Minecraft Bedrock APK assets into the canonical store."
    )
    parser.add_argument("--apk", required=True, type=Path, help="Path to Bedrock APK")
    parser.add_argument(
        "--out",
        required=True,
        type=Path,
        help="Output store directory (e.g. /wuxie/data/mc-assets/netease-1.21.50)",
    )
    parser.add_argument(
        "--version-id",
        default="netease-1.21.50",
        help="Version identifier recorded in manifest.json",
    )
    parser.add_argument(
        "--audio-seed",
        type=Path,
        default=None,
        help="Optional pre-transcoded audio directory (sound-manifest.json + files/)",
    )
    parser.add_argument(
        "--font-widths-seed",
        type=Path,
        default=None,
        help="Optional precomputed font_widths.dat file",
    )
    args = parser.parse_args(argv)

    manifest = extract_apk(
        apk_path=args.apk,
        out_dir=args.out,
        version_id=args.version_id,
        audio_seed=args.audio_seed,
        font_widths_seed=args.font_widths_seed,
    )
    print(
        f"[mcbe-core extract] OK: version={manifest['version_id']} "
        f"raw_files={manifest['raw']['total_files']} "
        f"glyphs={manifest['derived']['font']['glyph_files']} "
        f"audio_files={manifest['derived']['audio']['files']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
