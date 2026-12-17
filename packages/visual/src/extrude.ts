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

export function extrudeSpriteToMeshData(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: ExtrudedMeshOptions = {},
): ExtrudedMeshData {
  const scale = options.scale ?? 1;
  const alphaThreshold = options.alphaThreshold ?? 128;
  const flipV = options.flipV ?? true;

  const halfZ = (scale / 16) * 0.5;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexCount = 0;

  const isOpaque = (x: number, y: number): boolean => {
    if (x < 0 || x >= width || y < 0 || y >= height) return false;
    return rgba[(y * width + x) * 4 + 3] >= alphaThreshold;
  };

  const pushQuad = (
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    p3: readonly [number, number, number],
    n: readonly [number, number, number],
    uv0: readonly [number, number],
    uv1: readonly [number, number],
    uv2: readonly [number, number],
    uv3: readonly [number, number],
  ): void => {
    const base = vertexCount;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2],
    );
    normals.push(
      n[0], n[1], n[2],
      n[0], n[1], n[2],
      n[0], n[1], n[2],
      n[0], n[1], n[2],
    );
    uvs.push(
      uv0[0], uv0[1],
      uv1[0], uv1[1],
      uv2[0], uv2[1],
      uv3[0], uv3[1],
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    vertexCount += 4;
  };

  for (let y = 0; y < height; y++) {
    const yTop = (0.5 - y / height) * scale;
    const yBot = (0.5 - (y + 1) / height) * scale;
    const vTop = flipV ? 1 - y / height : y / height;
    const vBot = flipV ? 1 - (y + 1) / height : (y + 1) / height;
    const vMid = flipV ? 1 - (y + 0.5) / height : (y + 0.5) / height;

    for (let x = 0; x < width; x++) {
      if (!isOpaque(x, y)) continue;

      const x0 = (x / width - 0.5) * scale;
      const x1 = ((x + 1) / width - 0.5) * scale;
      const u0 = x / width;
      const u1 = (x + 1) / width;
      const uMid = (x + 0.5) / width;
      const sideUv: readonly [number, number] = [uMid, vMid];

      // Front face (+Z)
      pushQuad(
        [x0, yBot, halfZ],
        [x1, yBot, halfZ],
        [x1, yTop, halfZ],
        [x0, yTop, halfZ],
        [0, 0, 1],
        [u0, vBot],
        [u1, vBot],
        [u1, vTop],
        [u0, vTop],
      );

      // Back face (-Z)
      pushQuad(
        [x1, yBot, -halfZ],
        [x0, yBot, -halfZ],
        [x0, yTop, -halfZ],
        [x1, yTop, -halfZ],
        [0, 0, -1],
        [u1, vBot],
        [u0, vBot],
        [u0, vTop],
        [u1, vTop],
      );

      // Exposed -X wall
      if (!isOpaque(x - 1, y)) {
        pushQuad(
          [x0, yBot, -halfZ],
          [x0, yBot, halfZ],
          [x0, yTop, halfZ],
          [x0, yTop, -halfZ],
          [-1, 0, 0],
          sideUv,
          sideUv,
          sideUv,
          sideUv,
        );
      }

      // Exposed +X wall
      if (!isOpaque(x + 1, y)) {
        pushQuad(
          [x1, yBot, halfZ],
          [x1, yBot, -halfZ],
          [x1, yTop, -halfZ],
          [x1, yTop, halfZ],
          [1, 0, 0],
          sideUv,
          sideUv,
          sideUv,
          sideUv,
        );
      }

      // Exposed +Y wall
      if (!isOpaque(x, y - 1)) {
        pushQuad(
          [x0, yTop, halfZ],
          [x1, yTop, halfZ],
          [x1, yTop, -halfZ],
          [x0, yTop, -halfZ],
          [0, 1, 0],
          sideUv,
          sideUv,
          sideUv,
          sideUv,
        );
      }

      // Exposed -Y wall
      if (!isOpaque(x, y + 1)) {
        pushQuad(
          [x0, yBot, -halfZ],
          [x1, yBot, -halfZ],
          [x1, yBot, halfZ],
          [x0, yBot, halfZ],
          [0, -1, 0],
          sideUv,
          sideUv,
          sideUv,
          sideUv,
        );
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    vertexCount,
    triangleCount: indices.length / 3,
  };
}
