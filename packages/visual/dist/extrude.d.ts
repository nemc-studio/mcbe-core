/**
 * Renderer-agnostic 2D pixel sprite to 3D extruded voxel mesh generator.
 * Produces pure typed arrays usable by both Three.js (BufferGeometry) and WebGPU (Vertex/Index buffers).
 */
export interface ExtrudedMeshOptions {
    /** World-space width/height of the sprite (default: 1.0, thickness = scale / 16). */
    scale?: number;
    /** Minimum alpha [0..255] considered opaque (default: 128). */
    alphaThreshold?: number;
    /**
     * Whether V=1 is top of image (Three.js default flipY=true -> true; WebGPU/flipY=false -> false).
     * Default: true.
     */
    flipV?: boolean;
}
export interface ExtrudedMeshData {
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    readonly uvs: Float32Array;
    readonly indices: Uint32Array;
    readonly vertexCount: number;
    readonly triangleCount: number;
}
export declare function extrudeSpriteToMeshData(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, options?: ExtrudedMeshOptions): ExtrudedMeshData;
//# sourceMappingURL=extrude.d.ts.map