/**
 * Renderer-agnostic Bedrock `geometry.humanoid.custom` Steve 64×64 rig specification,
 * pixel-exact box UV mapping, and Molang walk/idle pose evaluation.
 * Zero Three.js / WebGPU / DOM dependencies.
 */
import type { Vec3 } from "./lighting.js";
export declare const PX_TO_BLOCK: number;
export declare const SKIN_SIZE = 64;
export declare const PLAYER_SCALE = 0.9375;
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
export declare function computeBedrockBoxFaceUvs(dx: number, dy: number, dz: number, u: number, v: number, texW?: number, texH?: number): readonly BedrockFaceUvRect[];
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
export declare const STEVE_BONE_SPECS: readonly SteveBoneSpec[];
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
export declare function createSteveAnimState(): SteveAnimState;
/**
 * Advances Steve's Bedrock Molang walk + idle breathing state and returns Euler XYZ rotations (radians).
 */
export declare function evaluateStevePose(state: SteveAnimState, dt: number, simTime: number, walking: boolean, speedBlocksPerSec?: number): StevePose;
//# sourceMappingURL=steve-rig.d.ts.map