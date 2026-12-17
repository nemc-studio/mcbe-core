"""Behavior tests for mcbe-core Python tools (extract, doctor, mcbe_assets, leak guard)."""

from __future__ import annotations

import os
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

from doctor import check_store
from extract import extract_apk
from mcbe_assets import resolve_assets_dir, resolve_font_dir

REPO_ROOT = Path(__file__).resolve().parent.parent


def _make_synthetic_apk(apk_path: Path) -> None:
    with zipfile.ZipFile(apk_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("assets/assets/resource_packs/vanilla/textures/entity/steve.png", b"FAKEPNG-STEVE")
        zf.writestr("assets/assets/resource_packs/vanilla/textures/blocks/grass_top.png", b"FAKEPNG-GRASS")
        zf.writestr("assets/assets/resource_packs/vanilla/textures/items/diamond_sword.png", b"FAKEPNG-SWORD")
        zf.writestr("assets/assets/resource_packs/vanilla/blocks.json", b'{"grass":{}}')
        zf.writestr("assets/assets/resource_packs/vanilla/font/glyph_00.png", b"FAKEPNG-GLYPH00")
        zf.writestr("assets/assets/resource_packs/vanilla/font/glyph_4E.png", b"FAKEPNG-GLYPH4E")
        zf.writestr("assets/assets/shaders/glsl/terrain.fragment", b"// fake glsl\n")
        zf.writestr("assets/assets/behavior_packs/vanilla/manifest.json", b'{"format_version":2}')
        zf.writestr("META-INF/MANIFEST.MF", b"Manifest-Version: 1.0\n")


class ExtractAndDoctorTests(unittest.TestCase):
    def test_extract_and_doctor_synthetic_apk_idempotent(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            apk = tmp_path / "synthetic.apk"
            out = tmp_path / "store"
            audio_seed = tmp_path / "audio_seed"
            (audio_seed / "files").mkdir(parents=True)
            (audio_seed / "sound-manifest.json").write_text('{"available":true}', encoding="utf-8")
            (audio_seed / "files" / "click.mp3").write_bytes(b"FAKEMP3")

            _make_synthetic_apk(apk)

            m1 = extract_apk(apk, out, version_id="test-1.21.50", audio_seed=audio_seed)
            self.assertEqual(m1["version_id"], "test-1.21.50")
            self.assertEqual(m1["raw"]["total_files"], 8)
            self.assertEqual(m1["derived"]["font"]["glyph_files"], 2)
            self.assertTrue(m1["derived"]["font"]["has_font_widths"])
            self.assertTrue(m1["derived"]["audio"]["available"])
            self.assertEqual(m1["derived"]["audio"]["files"], 2)

            report = check_store(out)
            self.assertTrue(report["ok"], f"Doctor failed: {report}")

            # Re-running extract must be idempotent and keep doctor green
            m2 = extract_apk(apk, out, version_id="test-1.21.50", audio_seed=audio_seed)
            self.assertEqual(m2["key_assets"]["steve_skin"]["sha256"], m1["key_assets"]["steve_skin"]["sha256"])
            self.assertTrue(check_store(out)["ok"])

    def test_doctor_detects_corrupted_asset(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            apk = tmp_path / "synthetic.apk"
            out = tmp_path / "store"
            _make_synthetic_apk(apk)
            extract_apk(apk, out, version_id="test-1.21.50")

            steve = out / "raw" / "resource_packs" / "vanilla" / "textures" / "entity" / "steve.png"
            steve.write_bytes(b"TAMPERED")

            report = check_store(out)
            self.assertFalse(report["ok"])
            self.assertTrue(any("SHA-256 mismatch" in e for e in report["errors"]))

    def test_env_precedence(self) -> None:
        old_assets = os.environ.get("MC_ASSETS_DIR")
        old_font = os.environ.get("MCBE_FONT_DIR")
        try:
            os.environ["MC_ASSETS_DIR"] = "/tmp/custom-mc-assets"
            os.environ.pop("MCBE_FONT_DIR", None)
            self.assertEqual(resolve_assets_dir(), Path("/tmp/custom-mc-assets").resolve())
            self.assertEqual(resolve_font_dir(), Path("/tmp/custom-mc-assets/derived/font").resolve())
            self.assertEqual(resolve_assets_dir("/tmp/explicit-dir"), Path("/tmp/explicit-dir").resolve())
        finally:
            if old_assets is None:
                os.environ.pop("MC_ASSETS_DIR", None)
            else:
                os.environ["MC_ASSETS_DIR"] = old_assets
            if old_font is None:
                os.environ.pop("MCBE_FONT_DIR", None)
            else:
                os.environ["MCBE_FONT_DIR"] = old_font

    def test_repo_contains_zero_apks_or_game_assets(self) -> None:
        if not (REPO_ROOT / ".git").exists():
            return
        tracked = subprocess.check_output(
            ["git", "-C", str(REPO_ROOT), "ls-files"], text=True
        ).splitlines()
        forbidden_ext = (".apk", ".mcpack", ".mcworld", ".fsb", ".png", ".ogg", ".mp3", ".ttf", ".dat")
        leaked = [f for f in tracked if f.lower().endswith(forbidden_ext)]
        self.assertEqual(leaked, [], f"Forbidden binary/asset files tracked in mcbe-core: {leaked}")


if __name__ == "__main__":
    unittest.main()
