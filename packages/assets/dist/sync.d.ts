export interface AssetSyncEntry {
    /** Destination relative path under outDir (e.g. "steve.png") */
    dest: string;
    /** Source relative path under the asset store (e.g. "raw/resource_packs/vanilla/textures/entity/steve.png") */
    src: string;
    /** Optional hex multiply tint (e.g. "#92BC58") applied to PNG RGB channels while preserving alpha */
    tint?: string;
    /** Skip silently if this single entry is missing in the store */
    optional?: boolean;
}
export interface AssetSyncManifest {
    version?: string;
    entries: AssetSyncEntry[];
}
export interface SyncAssetsOptions {
    manifestPath: string;
    outDir: string;
    assetsDir?: string;
    optional?: boolean;
    env?: NodeJS.ProcessEnv;
}
export interface SyncAssetsResult {
    skipped: boolean;
    assetsDir: string;
    outDir: string;
    synced: number;
    files: Array<{
        dest: string;
        src: string;
        sha256: string;
        tinted?: string;
    }>;
}
/**
 * Deterministically multiply-tint an 8-bit PNG (grayscale, grayscale+alpha, RGB, RGBA, or indexed)
 * and output an 8-bit RGBA PNG, preserving original alpha channel.
 */
export declare function tintPngBuffer(png: Buffer, tintHex: string): Buffer;
/**
 * Decode an uncompressed 24-bit or 32-bit TGA buffer (common in Bedrock resource_packs)
 * into an 8-bit RGBA PNG buffer, optionally applying a hex multiply tint.
 */
export declare function tgaToPngBuffer(tga: Buffer, tintHex?: string): Buffer;
export declare function syncAssets(options: SyncAssetsOptions): SyncAssetsResult;
//# sourceMappingURL=sync.d.ts.map