export declare const DEFAULT_ASSET_VERSION = "netease-1.21.50";
export declare const DEFAULT_ASSETS_ROOT = "/wuxie/data/mc-assets";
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
        categories: Record<string, {
            files: number;
            bytes: number;
        }>;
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
    key_assets: Record<string, {
        path: string;
        size: number;
        sha256: string;
    }>;
}
/**
 * Resolve the canonical Bedrock asset store directory.
 * Precedence: explicit option > MC_ASSETS_DIR env var > /wuxie/data/mc-assets/<version>.
 */
export declare function resolveAssetsDir(options?: ResolveAssetsOptions): string;
export declare function resolveRawDir(options?: ResolveAssetsOptions): string;
export declare function resolveFontDir(options?: ResolveAssetsOptions & {
    explicitFont?: string;
}): string;
export declare function resolveAudioDir(options?: ResolveAssetsOptions & {
    explicitAudio?: string;
}): string;
export declare function hasAssetStore(options?: ResolveAssetsOptions): boolean;
export declare function loadAssetManifest(options?: ResolveAssetsOptions): AssetStoreManifest;
//# sourceMappingURL=locator.d.ts.map