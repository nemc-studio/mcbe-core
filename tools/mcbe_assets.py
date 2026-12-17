"""Zero-dependency canonical Minecraft Bedrock asset store locator for Python consumers."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

DEFAULT_ASSET_VERSION = "netease-1.21.50"
DEFAULT_ASSETS_ROOT = Path("/wuxie/data/mc-assets")


def resolve_assets_dir(
    explicit: str | os.PathLike[str] | None = None,
    version: str = DEFAULT_ASSET_VERSION,
) -> Path:
    """Resolve the canonical Bedrock asset store directory.

    Precedence:
      1. Explicit CLI/caller argument
      2. MC_ASSETS_DIR environment variable
      3. /wuxie/data/mc-assets/<version>
    """
    if explicit:
        return Path(explicit).expanduser().resolve()
    env_dir = os.environ.get("MC_ASSETS_DIR", "").strip()
    if env_dir:
        return Path(env_dir).expanduser().resolve()
    return DEFAULT_ASSETS_ROOT / version


def resolve_raw_dir(
    explicit: str | os.PathLike[str] | None = None,
    version: str = DEFAULT_ASSET_VERSION,
) -> Path:
    return resolve_assets_dir(explicit, version) / "raw"


def resolve_font_dir(
    explicit_font: str | os.PathLike[str] | None = None,
    explicit_assets: str | os.PathLike[str] | None = None,
    version: str = DEFAULT_ASSET_VERSION,
) -> Path:
    """Resolve derived font directory (glyph_*.png + font_widths.dat).

    Precedence:
      1. explicit_font
      2. MCBE_FONT_DIR env var
      3. <resolved MC_ASSETS_DIR>/derived/font
    """
    if explicit_font:
        return Path(explicit_font).expanduser().resolve()
    env_font = os.environ.get("MCBE_FONT_DIR", "").strip()
    if env_font:
        return Path(env_font).expanduser().resolve()
    return resolve_assets_dir(explicit_assets, version) / "derived" / "font"


def resolve_audio_dir(
    explicit_audio: str | os.PathLike[str] | None = None,
    explicit_assets: str | os.PathLike[str] | None = None,
    version: str = DEFAULT_ASSET_VERSION,
) -> Path:
    if explicit_audio:
        return Path(explicit_audio).expanduser().resolve()
    env_audio = os.environ.get("MCWS_AUDIO_ASSETS_DIR", "").strip()
    if env_audio:
        return Path(env_audio).expanduser().resolve()
    return resolve_assets_dir(explicit_assets, version) / "derived" / "audio"


def load_manifest(
    explicit: str | os.PathLike[str] | None = None,
    version: str = DEFAULT_ASSET_VERSION,
) -> dict[str, Any]:
    manifest_path = resolve_assets_dir(explicit, version) / "manifest.json"
    return json.loads(manifest_path.read_text(encoding="utf-8"))
