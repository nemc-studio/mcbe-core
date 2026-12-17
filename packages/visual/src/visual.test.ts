import { describe, expect, it } from "vitest";
import {
  PLAYER_SCALE,
  SKIN_SIZE,
  STEVE_BONE_SPECS,
  computeBedrockBoxFaceUvs,
  createSteveAnimState,
  daylightToFogColorSrgb,
  daylightToSunDir,
  evaluateStevePose,
  extrudeSpriteToMeshData,
  linearToSrgb,
  mcFaceShade,
  mcLightCurve,
  srgbToLinear,
  vanillaLightmapColor,
} from "./index.js";

describe("@mcbe-core/visual", () => {
  it("computes Bedrock directional face shading and monotonic lightmap curve", () => {
    expect(mcFaceShade([0, 1, 0])).toBe(1.0);
    expect(mcFaceShade([0, -1, 0])).toBe(0.5);
    expect(mcFaceShade([0, 0, 1])).toBe(0.8);
    expect(mcFaceShade([1, 0, 0])).toBe(0.6);

    expect(mcLightCurve(0)).toBe(0);
    expect(mcLightCurve(1)).toBe(1);
    expect(mcLightCurve(0.5)).toBeGreaterThan(mcLightCurve(0.25));
    expect(mcLightCurve(0.75)).toBeGreaterThan(mcLightCurve(0.5));

    const night = vanillaLightmapColor(0.96, 0);
    const day = vanillaLightmapColor(0.96, 1);
    expect(day[0]).toBeGreaterThan(night[0]);
    expect(day[2]).toBeGreaterThan(night[2]);
  });

  it("round-trips sRGB/linear and computes noon vs midnight fog & sun", () => {
    for (const v of [0, 0.02, 0.25, 0.5, 0.85, 1]) {
      expect(linearToSrgb(srgbToLinear(v))).toBeCloseTo(v, 5);
    }
    const noonSun = daylightToSunDir(1.0);
    const midnightSun = daylightToSunDir(0.0);
    expect(noonSun[1]).toBeCloseTo(1, 5);
    expect(midnightSun[1]).toBeCloseTo(-1, 5);

    const noonFog = daylightToFogColorSrgb(1.0);
    const nightFog = daylightToFogColorSrgb(0.0);
    expect(noonFog[2]).toBeGreaterThan(0.95);
    expect(nightFog[2]).toBeLessThan(0.2);
  });

  it("defines 8 Steve bones, exact 64x64 box UVs, and symmetric Molang walk swing", () => {
    expect(PLAYER_SCALE).toBeCloseTo(0.9375, 5);
    expect(STEVE_BONE_SPECS).toHaveLength(8);

    const headUvs = computeBedrockBoxFaceUvs(8, 8, 8, 0, 0);
    expect(headUvs).toHaveLength(6);
    const front = headUvs.find((f) => f.face === "-Z")!;
    expect(front.uLeft).toBeCloseTo(8 / SKIN_SIZE, 6);
    expect(front.uRight).toBeCloseTo(16 / SKIN_SIZE, 6);
    expect(front.vTop).toBeCloseTo(8 / SKIN_SIZE, 6);
    expect(front.vBottom).toBeCloseTo(16 / SKIN_SIZE, 6);

    const state = createSteveAnimState();
    const pose = evaluateStevePose(state, 0.05, 1.0, true);
    expect(pose.leftArm[0]).toBeCloseTo(-pose.rightArm[0], 6);
    expect(pose.leftLeg[0]).toBeCloseTo(-pose.rightLeg[0], 6);
    expect(Math.abs(pose.leftLeg[0])).toBeCloseTo(Math.abs(pose.leftArm[0]) * 1.4, 6);
  });

  it("extrudes a 2D sprite into valid 3D triangles with boundary culling", () => {
    // Single opaque pixel in a 2x2 image -> 6 faces (front, back, 4 side walls) = 24 verts, 12 tris
    const rgba = new Uint8Array(2 * 2 * 4);
    rgba[0] = 255;
    rgba[1] = 0;
    rgba[2] = 0;
    rgba[3] = 255;

    const single = extrudeSpriteToMeshData(rgba, 2, 2, { scale: 1 });
    expect(single.vertexCount).toBe(24);
    expect(single.triangleCount).toBe(12);
    expect(single.positions.length).toBe(24 * 3);
    expect(single.normals.length).toBe(24 * 3);
    expect(single.uvs.length).toBe(24 * 2);

    // Two adjacent opaque pixels share 1 internal wall -> 2*6 - 2 = 10 quads = 40 verts, 20 tris
    rgba[4] = 0;
    rgba[5] = 255;
    rgba[6] = 0;
    rgba[7] = 255;
    const pair = extrudeSpriteToMeshData(rgba, 2, 2, { scale: 1 });
    expect(pair.vertexCount).toBe(40);
    expect(pair.triangleCount).toBe(20);
  });
});
