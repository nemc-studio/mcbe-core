import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { inflateSync, deflateSync } from "node:zlib";
import { hasAssetStore, resolveAssetsDir } from "./locator.js";
function sha256Buffer(buf) {
    return createHash("sha256").update(buf).digest("hex");
}
function parseHexTint(hex) {
    const clean = hex.replace(/^#/, "").trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
        throw new Error(`Invalid hex tint color: ${hex}`);
    }
    return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255,
    ];
}
// CRC32 table for PNG chunk encoding
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[n] = c >>> 0;
    }
    return table;
})();
function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}
function makePngChunk(type, data) {
    const typeBuf = Buffer.from(type, "ascii");
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcInput = Buffer.concat([typeBuf, data]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}
function paethPredictor(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc)
        return a;
    if (pb <= pc)
        return b;
    return c;
}
/**
 * Deterministically multiply-tint an 8-bit PNG (grayscale, grayscale+alpha, RGB, RGBA, or indexed)
 * and output an 8-bit RGBA PNG, preserving original alpha channel.
 */
export function tintPngBuffer(png, tintHex) {
    const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (png.length < 8 || !png.subarray(0, 8).equals(SIG)) {
        throw new Error("Input buffer is not a valid PNG");
    }
    let width = 0;
    let height = 0;
    let bitDepth = 0;
    let colorType = 0;
    let palette = null;
    let trns = null;
    const idatParts = [];
    let offset = 8;
    while (offset + 8 <= png.length) {
        const length = png.readUInt32BE(offset);
        const type = png.subarray(offset + 4, offset + 8).toString("ascii");
        const data = png.subarray(offset + 8, offset + 8 + length);
        offset += 12 + length;
        if (type === "IHDR") {
            width = data.readUInt32BE(0);
            height = data.readUInt32BE(4);
            bitDepth = data[8];
            colorType = data[9];
        }
        else if (type === "PLTE") {
            palette = data;
        }
        else if (type === "tRNS") {
            trns = data;
        }
        else if (type === "IDAT") {
            idatParts.push(data);
        }
        else if (type === "IEND") {
            break;
        }
    }
    if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth for tinting: ${bitDepth}`);
    }
    const bpp = colorType === 0 ? 1 :
        colorType === 2 ? 3 :
            colorType === 3 ? 1 :
                colorType === 4 ? 2 :
                    colorType === 6 ? 4 : 0;
    if (bpp === 0) {
        throw new Error(`Unsupported PNG color type for tinting: ${colorType}`);
    }
    const raw = inflateSync(Buffer.concat(idatParts));
    const stride = width * bpp;
    const recon = Buffer.alloc(height * stride);
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)];
        const srcOff = y * (stride + 1) + 1;
        const dstOff = y * stride;
        for (let x = 0; x < stride; x++) {
            const val = raw[srcOff + x];
            const a = x >= bpp ? recon[dstOff + x - bpp] : 0;
            const b = y > 0 ? recon[dstOff - stride + x] : 0;
            const c = x >= bpp && y > 0 ? recon[dstOff - stride + x - bpp] : 0;
            let outByte = val;
            if (filter === 1)
                outByte = (val + a) & 0xff;
            else if (filter === 2)
                outByte = (val + b) & 0xff;
            else if (filter === 3)
                outByte = (val + ((a + b) >> 1)) & 0xff;
            else if (filter === 4)
                outByte = (val + paethPredictor(a, b, c)) & 0xff;
            recon[dstOff + x] = outByte;
        }
    }
    const [tr, tg, tb] = parseHexTint(tintHex);
    const rgbaStride = width * 4;
    const outRaw = Buffer.alloc(height * (rgbaStride + 1));
    for (let y = 0; y < height; y++) {
        outRaw[y * (rgbaStride + 1)] = 0; // filter None
        for (let x = 0; x < width; x++) {
            const si = y * stride + x * bpp;
            let r = 0;
            let g = 0;
            let b = 0;
            let a = 255;
            if (colorType === 0) {
                r = g = b = recon[si];
            }
            else if (colorType === 2) {
                r = recon[si];
                g = recon[si + 1];
                b = recon[si + 2];
            }
            else if (colorType === 3) {
                const idx = recon[si];
                if (!palette || idx * 3 + 2 >= palette.length) {
                    throw new Error(`Invalid palette index ${idx}`);
                }
                r = palette[idx * 3];
                g = palette[idx * 3 + 1];
                b = palette[idx * 3 + 2];
                if (trns && idx < trns.length) {
                    a = trns[idx];
                }
            }
            else if (colorType === 4) {
                r = g = b = recon[si];
                a = recon[si + 1];
            }
            else if (colorType === 6) {
                r = recon[si];
                g = recon[si + 1];
                b = recon[si + 2];
                a = recon[si + 3];
            }
            const di = y * (rgbaStride + 1) + 1 + x * 4;
            outRaw[di] = Math.max(0, Math.min(255, Math.round(r * tr)));
            outRaw[di + 1] = Math.max(0, Math.min(255, Math.round(g * tg)));
            outRaw[di + 2] = Math.max(0, Math.min(255, Math.round(b * tb)));
            outRaw[di + 3] = a;
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    return Buffer.concat([
        SIG,
        makePngChunk("IHDR", ihdr),
        makePngChunk("IDAT", deflateSync(outRaw, { level: 9 })),
        makePngChunk("IEND", Buffer.alloc(0)),
    ]);
}
/**
 * Decode an uncompressed 24-bit or 32-bit TGA buffer (common in Bedrock resource_packs)
 * into an 8-bit RGBA PNG buffer, optionally applying a hex multiply tint.
 */
export function tgaToPngBuffer(tga, tintHex) {
    if (tga.length < 18) {
        throw new Error("Invalid TGA buffer (too short)");
    }
    const idLength = tga[0];
    const colorMapType = tga[1];
    const imageType = tga[2];
    if (colorMapType !== 0 || (imageType !== 2 && imageType !== 10)) {
        throw new Error(`Unsupported TGA imageType=${imageType}, colorMapType=${colorMapType}`);
    }
    const width = tga.readUInt16LE(12);
    const height = tga.readUInt16LE(14);
    const bpp = tga[16];
    const descriptor = tga[17];
    if (bpp !== 24 && bpp !== 32) {
        throw new Error(`Unsupported TGA bpp=${bpp}`);
    }
    const bytesPerPixel = bpp / 8;
    const topOrigin = (descriptor & 0x20) !== 0;
    let offset = 18 + idLength;
    const pixelCount = width * height;
    const pixels = Buffer.alloc(pixelCount * 4);
    let p = 0;
    if (imageType === 2) {
        for (; p < pixelCount; p++) {
            const b = tga[offset++];
            const g = tga[offset++];
            const r = tga[offset++];
            const a = bytesPerPixel === 4 ? tga[offset++] : 255;
            const o = p * 4;
            pixels[o] = r;
            pixels[o + 1] = g;
            pixels[o + 2] = b;
            pixels[o + 3] = a;
        }
    }
    else {
        // RLE true-color TGA (type 10)
        while (p < pixelCount && offset < tga.length) {
            const header = tga[offset++];
            const count = (header & 0x7f) + 1;
            if (header & 0x80) {
                const b = tga[offset++];
                const g = tga[offset++];
                const r = tga[offset++];
                const a = bytesPerPixel === 4 ? tga[offset++] : 255;
                for (let k = 0; k < count && p < pixelCount; k++, p++) {
                    const o = p * 4;
                    pixels[o] = r;
                    pixels[o + 1] = g;
                    pixels[o + 2] = b;
                    pixels[o + 3] = a;
                }
            }
            else {
                for (let k = 0; k < count && p < pixelCount; k++, p++) {
                    const b = tga[offset++];
                    const g = tga[offset++];
                    const r = tga[offset++];
                    const a = bytesPerPixel === 4 ? tga[offset++] : 255;
                    const o = p * 4;
                    pixels[o] = r;
                    pixels[o + 1] = g;
                    pixels[o + 2] = b;
                    pixels[o + 3] = a;
                }
            }
        }
    }
    const [tr, tg, tb] = tintHex ? parseHexTint(tintHex) : [1, 1, 1];
    const rgbaStride = width * 4;
    const outRaw = Buffer.alloc(height * (rgbaStride + 1));
    for (let y = 0; y < height; y++) {
        const srcY = topOrigin ? y : height - 1 - y;
        outRaw[y * (rgbaStride + 1)] = 0;
        for (let x = 0; x < width; x++) {
            const si = (srcY * width + x) * 4;
            const di = y * (rgbaStride + 1) + 1 + x * 4;
            outRaw[di] = Math.max(0, Math.min(255, Math.round(pixels[si] * tr)));
            outRaw[di + 1] = Math.max(0, Math.min(255, Math.round(pixels[si + 1] * tg)));
            outRaw[di + 2] = Math.max(0, Math.min(255, Math.round(pixels[si + 2] * tb)));
            outRaw[di + 3] = pixels[si + 3];
        }
    }
    const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    return Buffer.concat([
        SIG,
        makePngChunk("IHDR", ihdr),
        makePngChunk("IDAT", deflateSync(outRaw, { level: 9 })),
        makePngChunk("IEND", Buffer.alloc(0)),
    ]);
}
export function syncAssets(options) {
    const manifestPath = resolve(options.manifestPath);
    const outDir = resolve(options.outDir);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const assetsDir = resolveAssetsDir({
        explicit: options.assetsDir,
        version: manifest.version,
        env: options.env,
    });
    if (!hasAssetStore({ explicit: assetsDir })) {
        if (options.optional) {
            return { skipped: true, assetsDir, outDir, synced: 0, files: [] };
        }
        throw new Error(`Canonical MC asset store not found at ${assetsDir}. Run mcbe-core extract or set MC_ASSETS_DIR.`);
    }
    mkdirSync(outDir, { recursive: true });
    const files = [];
    for (const entry of manifest.entries) {
        const srcPath = join(assetsDir, entry.src);
        const destPath = join(outDir, entry.dest);
        if (!existsSync(srcPath)) {
            if (entry.optional)
                continue;
            throw new Error(`Missing source asset in store: ${entry.src} (resolved: ${srcPath})`);
        }
        mkdirSync(dirname(destPath), { recursive: true, mode: 0o755 });
        let outBuf;
        const isTgaToPng = entry.src.toLowerCase().endsWith(".tga") && entry.dest.toLowerCase().endsWith(".png");
        if (isTgaToPng) {
            const srcBuf = readFileSync(srcPath);
            outBuf = tgaToPngBuffer(srcBuf, entry.tint);
            writeFileSync(destPath, outBuf);
        }
        else if (entry.tint) {
            const srcBuf = readFileSync(srcPath);
            outBuf = tintPngBuffer(srcBuf, entry.tint);
            writeFileSync(destPath, outBuf);
        }
        else {
            copyFileSync(srcPath, destPath);
            outBuf = readFileSync(destPath);
        }
        chmodSync(destPath, 0o644);
        files.push({
            dest: entry.dest,
            src: entry.src,
            sha256: sha256Buffer(outBuf),
            ...(entry.tint ? { tinted: entry.tint } : {}),
        });
    }
    return {
        skipped: false,
        assetsDir,
        outDir,
        synced: files.length,
        files,
    };
}
//# sourceMappingURL=sync.js.map