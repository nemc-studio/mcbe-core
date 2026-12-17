/**
 * Renderer-agnostic Minecraft Bedrock 1.21.50 lighting, sRGB, and sky math.
 * Zero WebGL / Three.js / WebGPU / DOM dependencies.
 */
export type Vec3 = readonly [number, number, number];
export declare function clamp(v: number, lo: number, hi: number): number;
export declare function mix(a: number, b: number, t: number): number;
export declare function smoothstep(edge0: number, edge1: number, x: number): number;
/**
 * Bedrock directional face shading:
 * +Y = 1.00, -Y = 0.50, ±Z = 0.80, ±X = 0.60.
 */
export declare function mcFaceShade(normal: Vec3): number;
/**
 * Bedrock 1.21.50 non-linear lightmap response curve.
 */
export declare function mcLightCurve(v: number): number;
/**
 * Bedrock vanilla lightmap RGB color for a given sky light level [0..1] and day factor [0..1].
 */
export declare function vanillaLightmapColor(skyLevel: number, dayFactor: number): Vec3;
export declare function srgbToLinear(c: number): number;
export declare function linearToSrgb(c: number): number;
/**
 * Maps daylight [0 = midnight, 0.5 = dawn/dusk horizon, 1.0 = high noon]
 * to a normalized sun direction vector.
 */
export declare function daylightToSunDir(daylight: number): Vec3;
/**
 * Exact Bedrock horizon fog color in sRGB [0..1]:
 * #ABD2FF at noon, warm dusk glow near daylight ~ 0.47, deep night #0E1321 at midnight.
 */
export declare function daylightToFogColorSrgb(daylight: number): Vec3;
/**
 * Canonical GLSL helper functions shared by WebGL / Three.js Bedrock shaders.
 */
export declare const BEDROCK_LIGHTING_GLSL = "\nfloat mcLightCurve(float v) {\n  float c = clamp(v, 0.0, 1.0);\n  float curved = c / ((1.0 - c) * 3.0 + 1.0);\n  return mix(curved, c, 0.48);\n}\n\nvec3 vanillaLightmapColor(float skyLevel, float dayFactor) {\n  vec3 daySky = vec3(0.96, 0.97, 1.00);\n  vec3 nightSky = vec3(0.24, 0.29, 0.44);\n  vec3 skyBase = mix(nightSky, daySky, dayFactor);\n  float skyVal = mcLightCurve(skyLevel);\n  vec3 floorAmb = vec3(0.045, 0.048, 0.058);\n  return clamp(max(floorAmb, skyBase * skyVal), vec3(0.0), vec3(1.0));\n}\n\nfloat mcFaceShade(vec3 n) {\n  return n.y > 0.5 ? 1.00 : (n.y < -0.5 ? 0.50 : (abs(n.z) > 0.5 ? 0.80 : 0.60));\n}\n";
//# sourceMappingURL=lighting.d.ts.map