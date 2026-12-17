/**
 * Renderer-agnostic Minecraft Bedrock 1.21.50 lighting, sRGB, and sky math.
 * Zero WebGL / Three.js / WebGPU / DOM dependencies.
 */

export type Vec3 = readonly [number, number, number];

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Bedrock directional face shading:
 * +Y = 1.00, -Y = 0.50, ±Z = 0.80, ±X = 0.60.
 */
export function mcFaceShade(normal: Vec3): number {
  const [, ny, nz] = normal;
  if (ny > 0.5) return 1.0;
  if (ny < -0.5) return 0.5;
  if (Math.abs(nz) > 0.5) return 0.8;
  return 0.6;
}

/**
 * Bedrock 1.21.50 non-linear lightmap response curve.
 */
export function mcLightCurve(v: number): number {
  const c = clamp(v, 0, 1);
  const curved = c / ((1 - c) * 3 + 1);
  return mix(curved, c, 0.48);
}

/**
 * Bedrock vanilla lightmap RGB color for a given sky light level [0..1] and day factor [0..1].
 */
export function vanillaLightmapColor(skyLevel: number, dayFactor: number): Vec3 {
  const day = clamp(dayFactor, 0, 1);
  const skyVal = mcLightCurve(skyLevel);
  const r = clamp(Math.max(0.045, mix(0.24, 0.96, day) * skyVal), 0, 1);
  const g = clamp(Math.max(0.048, mix(0.29, 0.97, day) * skyVal), 0, 1);
  const b = clamp(Math.max(0.058, mix(0.44, 1.0, day) * skyVal), 0, 1);
  return [r, g, b];
}

export function srgbToLinear(c: number): number {
  const v = clamp(c, 0, 1);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(c: number): number {
  const v = clamp(c, 0, 1);
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

/**
 * Maps daylight [0 = midnight, 0.5 = dawn/dusk horizon, 1.0 = high noon]
 * to a normalized sun direction vector.
 */
export function daylightToSunDir(daylight: number): Vec3 {
  const angle = (daylight - 0.5) * Math.PI;
  const sy = Math.sin(angle);
  const sx = Math.cos(angle) * 0.82;
  const sz = Math.cos(angle) * 0.57;
  const len = Math.hypot(sx, sy, sz) || 1;
  return [sx / len, sy / len, sz / len];
}

/**
 * Exact Bedrock horizon fog color in sRGB [0..1]:
 * #ABD2FF at noon, warm dusk glow near daylight ~ 0.47, deep night #0E1321 at midnight.
 */
export function daylightToFogColorSrgb(daylight: number): Vec3 {
  const sun = daylightToSunDir(daylight);
  const day = smoothstep(-0.15, 0.3, sun[1]);
  let r = 0.0549 + (0.6706 - 0.0549) * day;
  let g = 0.0745 + (0.8235 - 0.0745) * day;
  let b = 0.1294 + (1.0 - 0.1294) * day;
  const dusk = Math.exp(-Math.pow((daylight - 0.47) / 0.12, 2)) * 0.3;
  r = Math.min(1, r + dusk * 0.55);
  g = Math.min(1, g + dusk * 0.26);
  b = Math.min(1, b + dusk * 0.12);
  return [r, g, b];
}

/**
 * Canonical GLSL helper functions shared by WebGL / Three.js Bedrock shaders.
 */
export const BEDROCK_LIGHTING_GLSL = /* glsl */ `
float mcLightCurve(float v) {
  float c = clamp(v, 0.0, 1.0);
  float curved = c / ((1.0 - c) * 3.0 + 1.0);
  return mix(curved, c, 0.48);
}

vec3 vanillaLightmapColor(float skyLevel, float dayFactor) {
  vec3 daySky = vec3(0.96, 0.97, 1.00);
  vec3 nightSky = vec3(0.24, 0.29, 0.44);
  vec3 skyBase = mix(nightSky, daySky, dayFactor);
  float skyVal = mcLightCurve(skyLevel);
  vec3 floorAmb = vec3(0.045, 0.048, 0.058);
  return clamp(max(floorAmb, skyBase * skyVal), vec3(0.0), vec3(1.0));
}

float mcFaceShade(vec3 n) {
  return n.y > 0.5 ? 1.00 : (n.y < -0.5 ? 0.50 : (abs(n.z) > 0.5 ? 0.80 : 0.60));
}
`;
