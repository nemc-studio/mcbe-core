export {
  BEDROCK_LIGHTING_GLSL,
  clamp,
  daylightToFogColorSrgb,
  daylightToSunDir,
  linearToSrgb,
  mcFaceShade,
  mcLightCurve,
  mix,
  smoothstep,
  srgbToLinear,
  vanillaLightmapColor,
  type Vec3,
} from "./lighting.js";

export {
  PLAYER_SCALE,
  PX_TO_BLOCK,
  SKIN_SIZE,
  STEVE_BONE_SPECS,
  computeBedrockBoxFaceUvs,
  createSteveAnimState,
  evaluateStevePose,
  type BedrockFaceUvRect,
  type SteveAnimState,
  type SteveBoneSpec,
  type SteveCubeSpec,
  type StevePose,
} from "./steve-rig.js";

export {
  extrudeSpriteToMeshData,
  type ExtrudedMeshData,
  type ExtrudedMeshOptions,
} from "./extrude.js";
