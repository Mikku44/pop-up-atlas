// Pop-up Atlas — tile geometry shared by the ground print, the piece placement and the walk field (one spec drives
// all three). Tile (i, j) covers x in [i*S, (i+1)*S], z in [j*S, (j+1)*S]. Edges N(-z) E(+x) S(+z) W(-x).
export const S = 10;
export const tileCenter = (i, j) => [(i + 0.5) * S, (j + 0.5) * S];
export const tileOf = (x, z) => [Math.floor(x / S), Math.floor(z / S)];
const MID = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]];       // edge midpoints in tile units, N E S W

/** Smooth centrelines of a tile's roads ('p') or rivers ('r') in WORLD coordinates: a list of polylines.
 *  Degree 2: one curve edge to edge through the centre (a bend or a straight); otherwise each edge to the centre.
 *  A gentle wobble that vanishes at the edges keeps seams exact while nothing is ruler-straight. */
export function lines(i, j, edges, sock, wob = 0.07) {
  const [cx, cz] = tileCenter(i, j), es = [0, 1, 2, 3].filter((e) => edges[e] === sock);
  if (!es.length) return [];
  const ph = ((i * 92821) ^ (j * 68917) ^ (sock === 'r' ? 7 : 3)) % 628 / 100;
  const curve = (a, b) => {   // quadratic from edge a's midpoint via the centre to b (b = null: end at the centre)
    const A = MID[a], B = b === null ? [0, 0] : MID[b], C = b === null ? [A[0] * 0.5, A[1] * 0.5] : [0, 0], pts = [];
    const n = 24;
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      let x = u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], z = u * u * A[1] + 2 * u * t * C[1] + t * t * B[1];
      // wobble across the line, zero at both ends (seams) - smaller where it ends in the centre
      const dx = 2 * u * (C[0] - A[0]) + 2 * t * (B[0] - C[0]), dz = 2 * u * (C[1] - A[1]) + 2 * t * (B[1] - C[1]), L = Math.hypot(dx, dz) || 1;
      const w = Math.sin(Math.PI * t) * wob * (b === null ? 0.4 : 1) * Math.sin(t * 5.1 + ph);
      x += -dz / L * w; z += dx / L * w;
      pts.push([cx + x * S, cz + z * S]);
    }
    return pts;
  };
  if (es.length === 2) return [curve(es[0], es[1])];
  return es.map((e) => curve(e, null));
}

/** Distance from (x, z) to a set of polylines. */
export function distTo(polys, x, z) {
  let d = Infinity;
  for (const P of polys) for (let k = 1; k < P.length; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
}

export const ROAD_HALF = 1.15, RIVER_HALF = 1.55, BANK = 0.45;
