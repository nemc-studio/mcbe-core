import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { resolveAssetsDir, resolveFontDir, syncAssets, tgaToPngBuffer, tintPngBuffer } from "./index.js";

function makeSolidGrayPng(width: number, height: number, gray: number): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const t = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([t, data]);
    let c = 0xffffffff;
    for (let i = 0; i < body.length; i++) c = crcTable[(c ^ body[i]) & 0xff] ^ (c >>> 8);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 0; // grayscale
  const raw = Buffer.alloc(height * (width + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    for (let x = 0; x < width; x++) raw[y * (width + 1) + 1 + x] = gray;
  }
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

describe("@mcbe-core/assets", () => {
  const temps: string[] = [];
  afterEach(() => {
    while (temps.length) {
      rmSync(temps.pop()!, { recursive: true, force: true });
    }
  });

  it("resolves assets and font dirs with explicit > env > default precedence", () => {
    expect(resolveAssetsDir({ explicit: "/tmp/a", env: { MC_ASSETS_DIR: "/tmp/b" } })).toBe("/tmp/a");
    expect(resolveAssetsDir({ env: { MC_ASSETS_DIR: "/tmp/b" } })).toBe("/tmp/b");
    expect(resolveAssetsDir({ env: {} })).toBe("/wuxie/data/mc-assets/netease-1.21.50");
    expect(resolveFontDir({ env: { MC_ASSETS_DIR: "/tmp/b" } })).toBe("/tmp/b/derived/font");
    expect(resolveFontDir({ env: { MC_ASSETS_DIR: "/tmp/b", MCBE_FONT_DIR: "/tmp/f" } })).toBe("/tmp/f");
  });

  it("syncs declared files, applies deterministic PNG tinting, and respects optional store mode", () => {
    const root = mkdtempSync(join(tmpdir(), "mcbe-assets-test-"));
    temps.push(root);

    const store = join(root, "store");
    const out = join(root, "out");
    const manifestPath = join(root, "sync.json");

    mkdirSync(join(store, "raw/resource_packs/vanilla/textures/blocks"), { recursive: true });
    writeFileSync(join(store, "manifest.json"), JSON.stringify({ schema_version: 1 }));
    writeFileSync(
      join(store, "raw/resource_packs/vanilla/textures/blocks/grass_top.png"),
      makeSolidGrayPng(2, 2, 255),
    );
    writeFileSync(
      join(store, "raw/resource_packs/vanilla/textures/blocks/dirt.png"),
      Buffer.from("RAW-DIRT"),
    );

    writeFileSync(
      manifestPath,
      JSON.stringify({
        entries: [
          {
            dest: "grass_top.png",
            src: "raw/resource_packs/vanilla/textures/blocks/grass_top.png",
            tint: "#92BC58",
          },
          {
            dest: "dirt.png",
            src: "raw/resource_packs/vanilla/textures/blocks/dirt.png",
          },
        ],
      }),
    );

    // Optional mode skips cleanly when store does not exist
    const skipped = syncAssets({ manifestPath, outDir: out, assetsDir: join(root, "missing"), optional: true });
    expect(skipped.skipped).toBe(true);
    expect(skipped.synced).toBe(0);

    // Strict mode throws when store does not exist
    expect(() =>
      syncAssets({ manifestPath, outDir: out, assetsDir: join(root, "missing"), optional: false }),
    ).toThrow(/not found/i);

    // Real sync copies dirt verbatim and tints grass_top to #92BC58 (146, 188, 88, 255)
    const res = syncAssets({ manifestPath, outDir: out, assetsDir: store });
    expect(res.skipped).toBe(false);
    expect(res.synced).toBe(2);
    expect(readFileSync(join(out, "dirt.png"), "utf8")).toBe("RAW-DIRT");
    expect(existsSync(join(out, "grass_top.png"))).toBe(true);
    expect(statSync(join(out, "dirt.png")).mode & 0o444).toBe(0o444);
    expect(statSync(join(out, "grass_top.png")).mode & 0o444).toBe(0o444);

    const tintedPng = readFileSync(join(out, "grass_top.png"));
    // Extract first pixel from RGBA IDAT
    const idatIdx = tintedPng.indexOf(Buffer.from("IDAT", "ascii"));
    const idatLen = tintedPng.readUInt32BE(idatIdx - 4);
    const inflated = inflateSync(tintedPng.subarray(idatIdx + 4, idatIdx + 4 + idatLen));
    expect([inflated[1], inflated[2], inflated[3], inflated[4]]).toEqual([0x92, 0xbc, 0x58, 255]);
  });

  it("rejects invalid hex tint", () => {
    expect(() => tintPngBuffer(makeSolidGrayPng(1, 1, 200), "not-a-color")).toThrow(/Invalid hex tint/);
  });

  it("decodes 32-bit uncompressed TGA to tinted RGBA PNG preserving cutout alpha", () => {
    // 2x1 32-bit top-origin TGA: pixel 0 = white opaque (255,255,255,255), pixel 1 = transparent (0,0,0,0)
    const tga = Buffer.alloc(18 + 8);
    tga[2] = 2; // uncompressed true-color
    tga.writeUInt16LE(2, 12); // width
    tga.writeUInt16LE(1, 14); // height
    tga[16] = 32; // bpp
    tga[17] = 0x20; // top-origin
    // pixel 0 BGRA
    tga[18] = 255; tga[19] = 255; tga[20] = 255; tga[21] = 255;
    // pixel 1 BGRA (transparent)
    tga[22] = 0; tga[23] = 0; tga[24] = 0; tga[25] = 0;

    const png = tgaToPngBuffer(tga, "#77AB2F");
    const idatIdx = png.indexOf(Buffer.from("IDAT", "ascii"));
    const idatLen = png.readUInt32BE(idatIdx - 4);
    const inflated = inflateSync(png.subarray(idatIdx + 4, idatIdx + 4 + idatLen));
    expect([inflated[1], inflated[2], inflated[3], inflated[4]]).toEqual([0x77, 0xab, 0x2f, 255]);
    expect([inflated[5], inflated[6], inflated[7], inflated[8]]).toEqual([0, 0, 0, 0]);
  });
});
