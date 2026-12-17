#!/usr/bin/env node
import { syncAssets } from "./sync.js";
function parseArgs(argv) {
    let manifestPath;
    let outDir;
    let assetsDir;
    let optional = false;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--manifest" && argv[i + 1]) {
            manifestPath = argv[++i];
        }
        else if (arg === "--out" && argv[i + 1]) {
            outDir = argv[++i];
        }
        else if (arg === "--assets-dir" && argv[i + 1]) {
            assetsDir = argv[++i];
        }
        else if (arg === "--optional") {
            optional = true;
        }
    }
    return { manifestPath, outDir, assetsDir, optional };
}
const args = parseArgs(process.argv.slice(2));
if (!args.manifestPath || !args.outDir) {
    console.error("Usage: sync-assets --manifest <manifest.json> --out <dir> [--assets-dir <dir>] [--optional]");
    process.exit(2);
}
const result = syncAssets({
    manifestPath: args.manifestPath,
    outDir: args.outDir,
    assetsDir: args.assetsDir,
    optional: args.optional,
});
if (result.skipped) {
    console.log(`[mcbe-core sync-assets] SKIPPED (optional): asset store not found at ${result.assetsDir}`);
}
else {
    console.log(`[mcbe-core sync-assets] OK: synced ${result.synced} files from ${result.assetsDir} -> ${result.outDir}`);
}
//# sourceMappingURL=cli.js.map