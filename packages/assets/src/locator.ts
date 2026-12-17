import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const DEFAULT_ASSET_VERSION = "netease-1.21.50";
export const DEFAULT_ASSETS_ROOT = "/wuxie/data/mc-assets";

export interface ResolveAssetsOptions {
  explicit?: string;
  version?: string;
  env?: NodeJS.ProcessEnv;
}

export interface AssetStoreManifest {
  schema_version: number;
  version_id: string;
  extracted_at_utc: string;
  source_apk: {
    filename: string;
    size: number;
    sha256: string;
  };
  raw: {
    categories: Record<string, { files: number; bytes: number }>;
    total_files: number;
    total_bytes: number;
  };
  derived: {
    font: {
      glyph_files: number;
      has_font_widths: boolean;
    };
    audio: {
      available: boolean;
      files: number;
    };
  };
  key_assets: Record<string, { path: string; size: number; sha256: string }>;
}

/**
 * Resolve the canonical Bedrock asset store directory.
 * Precedence: explicit option > MC_ASSETS_DIR env var > /wuxie/data/mc-assets/<version>.
 */
export function resolveAssetsDir(options: ResolveAssetsOptions = {}): string {
  if (options.explicit && options.explicit.trim().length > 0) {
    return resolve(options.explicit.trim());
  }
  const env = options.env ?? process.env;
  const fromEnv = env.MC_ASSETS_DIR?.trim();
  if (fromEnv) {
    return resolve(fromEnv);
  }
  const version = options.version?.trim() || DEFAULT_ASSET_VERSION;
  return resolve(join(DEFAULT_ASSETS_ROOT, version));
}

export function resolveRawDir(options: ResolveAssetsOptions = {}): string {
  return join(resolveAssetsDir(options), "raw");
}

export function resolveFontDir(
  options: ResolveAssetsOptions & { explicitFont?: string } = {},
): string {
  if (options.explicitFont && options.explicitFont.trim().length > 0) {
    return resolve(options.explicitFont.trim());
  }
  const env = options.env ?? process.env;
  const fromEnv = env.MCBE_FONT_DIR?.trim();
  if (fromEnv) {
    return resolve(fromEnv);
  }
  return join(resolveAssetsDir(options), "derived", "font");
}

export function resolveAudioDir(
  options: ResolveAssetsOptions & { explicitAudio?: string } = {},
): string {
  if (options.explicitAudio && options.explicitAudio.trim().length > 0) {
    return resolve(options.explicitAudio.trim());
  }
  const env = options.env ?? process.env;
  const fromEnv = env.MCWS_AUDIO_ASSETS_DIR?.trim();
  if (fromEnv) {
    return resolve(fromEnv);
  }
  return join(resolveAssetsDir(options), "derived", "audio");
}

export function hasAssetStore(options: ResolveAssetsOptions = {}): boolean {
  const dir = resolveAssetsDir(options);
  return existsSync(join(dir, "manifest.json"));
}

export function loadAssetManifest(options: ResolveAssetsOptions = {}): AssetStoreManifest {
  const manifestPath = join(resolveAssetsDir(options), "manifest.json");
  return JSON.parse(readFileSync(manifestPath, "utf8")) as AssetStoreManifest;
}
