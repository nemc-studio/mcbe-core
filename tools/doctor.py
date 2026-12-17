#!/usr/bin/env python3
"""Verify integrity and completeness of a canonical Minecraft Bedrock asset store."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from extract import sha256_file
from mcbe_assets import resolve_assets_dir

REQUIRED_RAW_DIRS = (
    "resource_packs",
    "shaders",
)


def check_store(store_dir: Path, strict_hashes: bool = True) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []

    if not store_dir.is_dir():
        return {
            "ok": False,
            "store_dir": str(store_dir),
            "errors": [f"Asset store directory does not exist: {store_dir}"],
            "warnings": [],
        }

    manifest_path = store_dir / "manifest.json"
    if not manifest_path.is_file():
        errors.append(f"Missing manifest.json at {manifest_path}")
        return {
            "ok": False,
            "store_dir": str(store_dir),
            "errors": errors,
            "warnings": warnings,
        }

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"Invalid manifest.json: {exc}")
        return {
            "ok": False,
            "store_dir": str(store_dir),
            "errors": errors,
            "warnings": warnings,
        }

    if manifest.get("schema_version") != 1:
        errors.append(f"Unsupported schema_version: {manifest.get('schema_version')}")

    for rel in REQUIRED_RAW_DIRS:
        if not (store_dir / "raw" / rel).is_dir():
            errors.append(f"Missing required raw directory: raw/{rel}")

    font_dir = store_dir / "derived" / "font"
    if not (font_dir / "font_widths.dat").is_file():
        errors.append("Missing derived/font/font_widths.dat")

    key_assets = manifest.get("key_assets", {})
    if not isinstance(key_assets, dict) or not key_assets:
        errors.append("manifest.json has empty key_assets")
    else:
        for name, meta in key_assets.items():
            rel = meta.get("path")
            expected_sha = meta.get("sha256")
            if not rel:
                errors.append(f"key_assets.{name} missing path")
                continue
            target = store_dir / rel
            if not target.is_file():
                errors.append(f"Missing key asset {name}: {rel}")
                continue
            if strict_hashes and expected_sha:
                actual_sha = sha256_file(target)
                if actual_sha != expected_sha:
                    errors.append(
                        f"SHA-256 mismatch for {name} ({rel}): expected {expected_sha}, got {actual_sha}"
                    )

    if not manifest.get("derived", {}).get("audio", {}).get("available"):
        warnings.append("derived/audio is not populated (optional for texture-only consumers)")

    return {
        "ok": len(errors) == 0,
        "store_dir": str(store_dir),
        "version_id": manifest.get("version_id"),
        "raw_files": manifest.get("raw", {}).get("total_files", 0),
        "glyph_files": manifest.get("derived", {}).get("font", {}).get("glyph_files", 0),
        "audio_files": manifest.get("derived", {}).get("audio", {}).get("files", 0),
        "errors": errors,
        "warnings": warnings,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Verify canonical Minecraft Bedrock asset store integrity."
    )
    parser.add_argument(
        "--dir",
        type=Path,
        default=None,
        help="Asset store directory (defaults to MC_ASSETS_DIR or /wuxie/data/mc-assets/netease-1.21.50)",
    )
    parser.add_argument("--json", action="store_true", help="Output JSON report")
    args = parser.parse_args(argv)

    store_dir = resolve_assets_dir(args.dir)
    report = check_store(store_dir)

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        status = "OK" if report["ok"] else "FAILED"
        print(
            f"[mcbe-core doctor] {status} | dir={report['store_dir']} "
            f"version={report.get('version_id')} raw={report.get('raw_files')} "
            f"glyphs={report.get('glyph_files')} audio={report.get('audio_files')}"
        )
        for warn in report["warnings"]:
            print(f"  WARN: {warn}")
        for err in report["errors"]:
            print(f"  ERR:  {err}", file=sys.stderr)

    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
