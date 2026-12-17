/**
 * Renderer-agnostic Bedrock `geometry.humanoid.custom` Steve 64×64 rig specification,
 * pixel-exact box UV mapping, and Molang walk/idle pose evaluation.
 * Zero Three.js / WebGPU / DOM dependencies.
 */

import type { Vec3 } from "./lighting.js";

export const PX_TO_BLOCK = 1 / 16;
export const SKIN_SIZE = 64;
export const PLAYER_SCALE = 0.9375;

export interface BedrockFaceUvRect {
  readonly face: "+X" | "-X" | "+Y" | "-Y" | "+Z" | "-Z";
  readonly uLeft: number;
  readonly uRight: number;
  readonly vTop: number;
  readonly vBottom: number;
  readonly invertTopBottom: boolean;
}

/**
 * Computes exact Bedrock 64×64 box UV rectangles across all 6 faces
 * in standard order `[+X, -X, +Y, -Y, +Z, -Z]` (for `flipY = false` textures where v=0 is top).
 */
export function computeBedrockBoxFaceUvs(
  dx: number,
  dy: number,
  dz: number,
  u: number,
  v: number,
  texW = SKIN_SIZE,
  texH = SKIN_SIZE,
): readonly BedrockFaceUvRect[] {
  const uDx = Math.floor(dx);
  const uDy = Math.floor(dy);
  const uDz = Math.floor(dz);

  const rect = (
    face: BedrockFaceUvRect["face"],
    pu0: number,
    pv0: number,
    pw: number,
    ph: number,
    invertTopBottom = false,
  ): BedrockFaceUvRect => ({
    face,
    uLeft: pu0 / texW,
    uRight: (pu0 + pw) / texW,
    vTop: pv0 / texH,
    vBottom: (pv0 + ph) / texH,
    invertTopBottom,
  });

  return [
    rect("+X", u, v + uDz, uDz, uDy),
    rect("-X", u + uDz + uDx, v + uDz, uDz, uDy),
    rect("+Y", u + uDz, v, uDx, uDz, true),
    rect("-Y", u + uDz + uDx, v, uDx, uDz, true),
    rect("+Z", u + uDz + uDx + uDz, v + uDz, uDx, uDy),
    rect("-Z", u + uDz, v + uDz, uDx, uDy),
  ];
}

export interface SteveCubeSpec {
  readonly sizePx: Vec3;
  readonly uv: readonly [number, number];
  readonly offsetPx: Vec3;
  readonly inflatePx?: number;
  readonly isOverlay?: boolean;
}

export interface SteveBoneSpec {
  readonly name: "root" | "waist" | "body" | "head" | "leftArm" | "rightArm" | "leftLeg" | "rightLeg";
  readonly parent: SteveBoneSpec["name"] | null;
  /** Pivot offset relative to parent bone, in Bedrock pixels (multiply by PX_TO_BLOCK for blocks). */
  readonly pivotOffsetPx: Vec3;
  readonly cubes: readonly SteveCubeSpec[];
}

export const STEVE_BONE_SPECS: readonly SteveBoneSpec[] = [
  { name: "root", parent: null, pivotOffsetPx: [0, 0, 0], cubes: [] },
  { name: "waist", parent: "root", pivotOffsetPx: [0, 12, 0], cubes: [] },
  {
    name: "body",
    parent: "waist",
    pivotOffsetPx: [0, 12, 0],
    cubes: [{ sizePx: [8, 12, 4], uv: [16, 16], offsetPx: [0, -6, 0] }],
  },
  {
    name: "head",
    parent: "body",
    pivotOffsetPx: [0, 0, 0],
    cubes: [
      { sizePx: [8, 8, 8], uv: [0, 0], offsetPx: [0, 4, 0] },
      { sizePx: [8, 8, 8], uv: [32, 0], offsetPx: [0, 4, 0], inflatePx: 0.5, isOverlay: true },
    ],
  },
  {
    name: "leftArm",
    parent: "body",
    pivotOffsetPx: [5, -2, 0],
    cubes: [{ sizePx: [4, 12, 4], uv: [32, 48], offsetPx: [1, -4, 0] }],
  },
  {
    name: "rightArm",
    parent: "body",
    pivotOffsetPx: [-5, -2, 0],
    cubes: [{ sizePx: [4, 12, 4], uv: [40, 16], offsetPx: [-1, -4, 0] }],
  },
  {
    name: "leftLeg",
    parent: "root",
    pivotOffsetPx: [1.9, 12, 0],
    cubes: [{ sizePx: [4, 12, 4], uv: [16, 48], offsetPx: [0, -6, 0] }],
  },
  {
    name: "rightLeg",
    parent: "root",
    pivotOffsetPx: [-1.9, 12, 0],
    cubes: [{ sizePx: [4, 12, 4], uv: [0, 16], offsetPx: [0, -6, 0] }],
  },
];

export interface SteveAnimState {
  smoothSpeed: number;
  distMoved: number;
}

export interface StevePose {
  readonly head: Vec3;
  readonly leftArm: Vec3;
  readonly rightArm: Vec3;
  readonly leftLeg: Vec3;
  readonly rightLeg: Vec3;
}

export function createSteveAnimState(): SteveAnimState {
  return { smoothSpeed: 0, distMoved: 0 };
}

/**
 * Advances Steve's Bedrock Molang walk + idle breathing state and returns Euler XYZ rotations (radians).
 */
export function evaluateStevePose(
  state: SteveAnimState,
  dt: number,
  simTime: number,
  walking: boolean,
  speedBlocksPerSec = 4.317,
): StevePose {
  const safeDt = Math.max(0, Math.min(dt, 0.1));
  const targetSpeed = walking
    ? Math.min(0.6, Math.max(0.35, (speedBlocksPerSec / 4.317) * 0.58))
    : 0.0;
  const damp = 1 - Math.exp(-safeDt * 10);
  state.smoothSpeed += (targetSpeed - state.smoothSpeed) * damp;
  if (!walking && state.smoothSpeed < 0.001) {
    state.smoothSpeed = 0;
  }

  state.distMoved += safeDt * speedBlocksPerSec * state.smoothSpeed;

  // Exact Bedrock Molang humanoid walk swing
  const tcos0 = Math.cos(state.distMoved * 0.6662) * state.smoothSpeed;
  // Exact Bedrock idle breathing arm bob
  const armBob = Math.cos(simTime * 1.801) * 0.05 + 0.05;

  return {
    head: [Math.sin(simTime * 0.37) * 0.04, Math.sin(simTime * 0.55) * 0.14, 0],
    leftArm: [tcos0, 0, -armBob],
    rightArm: [-tcos0, 0, armBob],
    leftLeg: [-tcos0 * 1.4, 0, 0],
    rightLeg: [tcos0 * 1.4, 0, 0],
  };
}
