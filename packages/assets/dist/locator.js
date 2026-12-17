import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
export const DEFAULT_ASSET_VERSION = "netease-1.21.50";
export const DEFAULT_ASSETS_ROOT = "/wuxie/data/mc-assets";
/**
 * Resolve the canonical Bedrock asset store directory.
 * Precedence: explicit option > MC_ASSETS_DIR env var > /wuxie/data/mc-assets/<version>.
 */
export function resolveAssetsDir(options = {}) {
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
export function resolveRawDir(options = {}) {
    return join(resolveAssetsDir(options), "raw");
}
export function resolveFontDir(options = {}) {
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
export function resolveAudioDir(options = {}) {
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
export function hasAssetStore(options = {}) {
    const dir = resolveAssetsDir(options);
    return existsSync(join(dir, "manifest.json"));
}
export function loadAssetManifest(options = {}) {
    const manifestPath = join(resolveAssetsDir(options), "manifest.json");
    return JSON.parse(readFileSync(manifestPath, "utf8"));
}
//# sourceMappingURL=locator.js.map