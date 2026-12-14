/**
 * Pure geometry, seeded PRNG, deterministic shape generation,
 * Sutherland-Hodgman half-plane clipping, and Shoelace area scoring.
 */

const SEED_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const EPS = 1e-7;

export const ROUND_THEMES = [
  {
    name: 'Turkuaz',
    baseFill: '#2dd4bf',
    leftFill: '#5eead4',
    rightFill: '#14b8a6',
    stroke: '#ccfbf1',
    glow: 'rgba(45, 212, 191, 0.32)',
  },
  {
    name: 'Mercan',
    baseFill: '#fb7185',
    leftFill: '#fda4af',
    rightFill: '#f43f5e',
    stroke: '#ffe4e6',
    glow: 'rgba(251, 113, 133, 0.32)',
  },
  {
    name: 'Lavanta',
    baseFill: '#a78bfa',
    leftFill: '#c4b5fd',
    rightFill: '#8b5cf6',
    stroke: '#ede9fe',
    glow: 'rgba(167, 139, 250, 0.32)',
  },
  {
    name: 'Kehribar',
    baseFill: '#fbbf24',
    leftFill: '#fde68a',
    rightFill: '#f59e0b',
    stroke: '#fef3c7',
    glow: 'rgba(251, 191, 36, 0.30)',
  },
  {
    name: 'Gök Mavisi',
    baseFill: '#38bdf8',
    leftFill: '#7dd3fc',
    rightFill: '#0ea5e9',
    stroke: '#e0f2fe',
    glow: 'rgba(56, 189, 248, 0.32)',
  },
];

/**
 * Generates a random 6-character uppercase seed.
 * @returns {string}
 */
export function generateSeed() {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += SEED_ALPHABET[Math.floor(Math.random() * SEED_ALPHABET.length)];
  }
  return out;
}

/**
 * FNV-1a 32-bit hash converting any string seed to an unsigned 32-bit integer.
 * @param {string} str
 * @returns {number}
 */
export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning floats in [0, 1).
 * @param {number} seedInt
 * @returns {() => number}
 */
export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Signed Shoelace area (positive for CCW polygons in standard y-up or screen coords).
 * @param {{x: number, y: number}[]} pts
 * @returns {number}
 */
export function polygonSignedArea(pts) {
  const n = pts.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/**
 * Absolute polygon area via Shoelace formula.
 * @param {{x: number, y: number}[]} pts
 * @returns {number}
 */
export function polygonArea(pts) {
  return Math.abs(polygonSignedArea(pts));
}

/**
 * Shoelace centroid of a simple polygon.
 * @param {{x: number, y: number}[]} pts
 * @returns {{x: number, y: number}}
 */
export function polygonCentroid(pts) {
  const n = pts.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n < 3) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / n, y: sy / n };
  }

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    twiceArea += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }

  if (Math.abs(twiceArea) < 1e-9) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / n, y: sy / n };
  }

  const factor = 1 / (3 * twiceArea);
  return { x: cx * factor, y: cy * factor };
}

/**
 * Ray-casting point-in-polygon check.
 * @param {{x: number, y: number}} pt
 * @param {{x: number, y: number}[]} pts
 * @returns {boolean}
 */
export function pointInPolygon(pt, pts) {
  let inside = false;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function cross2D(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

function distToSegment(p, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = p.x - a.x;
  const wy = p.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = (wx * vx + wy * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + t * vx;
  const py = a.y + t * vy;
  return Math.hypot(p.x - px, p.y - py);
}

function findInteriorLabelPosition(poly) {
  const centroid = polygonCentroid(poly);
  if (pointInPolygon(centroid, poly)) {
    // Check if centroid isn't hugging an edge too tightly
    let minEdgeDist = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const d = distToSegment(centroid, poly[i], poly[(i + 1) % poly.length]);
      if (d < minEdgeDist) minEdgeDist = d;
    }
    if (minEdgeDist > 12) return centroid;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const steps = 14;
  let bestPt = centroid;
  let bestDist = -1;

  for (let ix = 1; ix < steps; ix++) {
    const x = minX + ((maxX - minX) * ix) / steps;
    for (let iy = 1; iy < steps; iy++) {
      const y = minY + ((maxY - minY) * iy) / steps;
      const cand = { x, y };
      if (!pointInPolygon(cand, poly)) continue;
      let minEdgeDist = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const d = distToSegment(cand, poly[i], poly[(i + 1) % poly.length]);
        if (d < minEdgeDist) minEdgeDist = d;
      }
      if (minEdgeDist > bestDist) {
        bestDist = minEdgeDist;
        bestPt = cand;
      }
    }
  }

  return bestPt;
}

function buildPolygonWithSpec(rng, spec, skewStrength) {
  const n = spec.minV + Math.floor(rng() * (spec.maxV - spec.minV + 1));

  // Generate positive angular deltas summing to 2*PI so angles are strictly increasing
  const rawDeltas = [];
  let deltaSum = 0;
  for (let i = 0; i < n; i++) {
    const d = 1 + (rng() - 0.5) * 2 * spec.jitter;
    rawDeltas.push(Math.max(0.28, d));
    deltaSum += rawDeltas[rawDeltas.length - 1];
  }

  const baseRotation = rng() * Math.PI * 2;
  let angle = baseRotation;
  const pts = [];

  // Directional skew for stronger asymmetry
  const skewAngle = rng() * Math.PI * 2;

  for (let i = 0; i < n; i++) {
    let r;
    if (rng() < spec.notchChance) {
      // Concave indent
      r = spec.minR + rng() * (0.58 - spec.minR);
    } else {
      r = 0.62 + rng() * (spec.maxR - 0.62);
    }
    const directionalFactor = 1 + skewStrength * Math.cos(angle - skewAngle);
    r *= directionalFactor;

    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
    });

    angle += (rawDeltas[i] / deltaSum) * Math.PI * 2;
  }

  // Ensure CCW orientation
  if (polygonSignedArea(pts) < 0) {
    pts.reverse();
  }

  // Normalize bounding box to center (0, 0) and max dimension 1.64 ([-0.82, 0.82])
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = 1.64 / span;

  return pts.map((p) => ({
    x: (p.x - cx) * scale,
    y: (p.y - cy) * scale,
  }));
}

/**
 * Generates 5 deterministic asymmetric polygons in normalized [-0.82, 0.82] coordinates.
 * Strictly increasing polar angles guarantee zero self-intersections.
 * @param {string} seed
 * @returns {{ round: number, points: {x: number, y: number}[], theme: object }[]}
 */
export function generateShapes(seed) {
  const rng = mulberry32(hashSeed(String(seed)));

  // Difficulty progression from Round 1 (easier) to Round 5 (more irregular & concave)
  const specs = [
    { minV: 5, maxV: 6, minR: 0.58, maxR: 1.0, jitter: 0.22, notchChance: 0.15 },
    { minV: 6, maxV: 7, minR: 0.46, maxR: 1.0, jitter: 0.30, notchChance: 0.30 },
    { minV: 7, maxV: 8, minR: 0.38, maxR: 1.0, jitter: 0.36, notchChance: 0.42 },
    { minV: 8, maxV: 9, minR: 0.30, maxR: 1.0, jitter: 0.42, notchChance: 0.50 },
    { minV: 9, maxV: 10, minR: 0.24, maxR: 1.0, jitter: 0.48, notchChance: 0.55 },
  ];

  const shapes = [];

  for (let roundIdx = 0; roundIdx < 5; roundIdx++) {
    const normalized = buildPolygonWithSpec(
      rng,
      specs[roundIdx],
      0.12 + roundIdx * 0.04
    );

    shapes.push({
      round: roundIdx + 1,
      points: normalized,
      theme: ROUND_THEMES[roundIdx],
    });
  }

  return shapes;
}

/**
 * Generates a single progressive Endless-mode polygon for a 0-based roundIndex.
 * Irregularity scales smoothly from mild (round 0) up to highly concave/spiky shapes.
 * @param {string} seed
 * @param {number} roundIndex
 * @returns {{ round: number, points: {x: number, y: number}[], theme: object }}
 */
export function generateEndlessShape(seed, roundIndex) {
  const idx = Math.max(0, Math.floor(roundIndex));
  const rng = mulberry32(hashSeed(`${seed}_E_${idx}`));
  const progress = Math.min(1, idx / 18);

  const minV = 5 + Math.floor(progress * 5); // 5 -> 10
  const maxV = 6 + Math.floor(progress * 7); // 6 -> 13
  const spec = {
    minV,
    maxV,
    minR: 0.58 - progress * 0.38, // 0.58 -> 0.20
    maxR: 1.0,
    jitter: 0.22 + progress * 0.32, // 0.22 -> 0.54
    notchChance: 0.15 + progress * 0.47, // 0.15 -> 0.62
  };
  const skewStrength = 0.12 + progress * 0.22; // 0.12 -> 0.34

  return {
    round: idx + 1,
    points: buildPolygonWithSpec(rng, spec, skewStrength),
    theme: ROUND_THEMES[idx % ROUND_THEMES.length],
  };
}

/**
 * Sutherland-Hodgman half-plane clipping for side = +1 (left of p1->p2) or -1 (right).
 * Returns both the clipped closed polygon (for fill & Shoelace area) and the surviving
 * original boundary edges (so concave exterior gaps are never stroked as false bridges).
 * @param {{x: number, y: number}[]} pts
 * @param {{x: number, y: number}} p1
 * @param {{x: number, y: number}} p2
 * @param {1|-1} side
 * @returns {{ poly: {x: number, y: number}[], originalEdges: [{x: number, y: number}, {x: number, y: number}][] }}
 */
export function clipPolygonHalfPlane(pts, p1, p2, side) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const n = pts.length;
  if (n < 3) return { poly: [], originalEdges: [] };

  const evalSide = (p) => side * cross2D(dx, dy, p.x - p1.x, p.y - p1.y);

  const intersectEdge = (a, b, va, vb) => {
    const denom = va - vb;
    if (Math.abs(denom) < 1e-12) return { x: a.x, y: a.y };
    const t = Math.max(0, Math.min(1, va / denom));
    return {
      x: a.x + t * (b.x - a.x),
      y: a.y + t * (b.y - a.y),
    };
  };

  const outPts = [];
  const originalEdges = [];

  for (let i = 0; i < n; i++) {
    const s = pts[i];
    const e = pts[(i + 1) % n];
    const vs = evalSide(s);
    const ve = evalSide(e);
    const sIn = vs >= -EPS;
    const eIn = ve >= -EPS;

    if (sIn && eIn) {
      outPts.push(e);
      if (Math.hypot(e.x - s.x, e.y - s.y) > 1e-5) {
        originalEdges.push([s, e]);
      }
    } else if (sIn && !eIn) {
      const inter = intersectEdge(s, e, vs, ve);
      outPts.push(inter);
      if (Math.hypot(inter.x - s.x, inter.y - s.y) > 1e-5) {
        originalEdges.push([s, inter]);
      }
    } else if (!sIn && eIn) {
      const inter = intersectEdge(s, e, vs, ve);
      outPts.push(inter);
      outPts.push(e);
      if (Math.hypot(e.x - inter.x, e.y - inter.y) > 1e-5) {
        originalEdges.push([inter, e]);
      }
    }
  }

  // Deduplicate consecutive identical points
  const poly = [];
  for (const p of outPts) {
    if (
      poly.length === 0 ||
      Math.hypot(p.x - poly[poly.length - 1].x, p.y - poly[poly.length - 1].y) >
        1e-5
    ) {
      poly.push(p);
    }
  }
  if (
    poly.length > 1 &&
    Math.hypot(poly[0].x - poly[poly.length - 1].x, poly[0].y - poly[poly.length - 1].y) <=
      1e-5
  ) {
    poly.pop();
  }

  return { poly, originalEdges };
}

/**
 * Finds all distinct intersections of infinite line p1->p2 with polygon edges,
 * sorted by line parameter t along p1 + t*(p2 - p1), plus interior cut chords.
 * @param {{x: number, y: number}[]} pts
 * @param {{x: number, y: number}} p1
 * @param {{x: number, y: number}} p2
 */
export function linePolygonIntersections(pts, p1, p2) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return { hits: [], cutSegments: [] };

  const rawHits = [];
  const n = pts.length;

  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const da = cross2D(dx, dy, a.x - p1.x, a.y - p1.y);
    const db = cross2D(dx, dy, b.x - p1.x, b.y - p1.y);

    // Skip collinear edge
    if (Math.abs(da) <= EPS && Math.abs(db) <= EPS) continue;

    if ((da <= EPS && db >= -EPS) || (da >= -EPS && db <= EPS)) {
      const denom = da - db;
      if (Math.abs(denom) < 1e-12) continue;
      const u = Math.max(0, Math.min(1, da / denom));
      const x = a.x + u * (b.x - a.x);
      const y = a.y + u * (b.y - a.y);
      const t = ((x - p1.x) * dx + (y - p1.y) * dy) / lenSq;
      rawHits.push({ t, x, y });
    }
  }

  rawHits.sort((h1, h2) => h1.t - h2.t);

  // Deduplicate vertex hits
  const hits = [];
  for (const h of rawHits) {
    if (hits.length === 0 || Math.abs(h.t - hits[hits.length - 1].t) > 1e-4) {
      hits.push(h);
    }
  }

  // Build true interior cut chords by checking midpoint inclusion
  const cutSegments = [];
  for (let i = 0; i + 1 < hits.length; i++) {
    const hA = hits[i];
    const hB = hits[i + 1];
    const mid = { x: (hA.x + hB.x) * 0.5, y: (hA.y + hB.y) * 0.5 };
    if (pointInPolygon(mid, pts)) {
      cutSegments.push([
        { x: hA.x, y: hA.y },
        { x: hB.x, y: hB.y },
      ]);
    }
  }

  return { hits, cutSegments };
}

/**
 * Validates and evaluates a player cut line p1 -> p2 against a polygon.
 * Guarantees leftPct + rightPct === 100.0 exactly.
 * @param {{x: number, y: number}[]} poly
 * @param {{x: number, y: number}} p1
 * @param {{x: number, y: number}} p2
 * @param {number} [minLength=20]
 */
export function evaluateCut(poly, p1, p2, minLength = 20) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const segLen = Math.hypot(dx, dy);

  if (segLen < minLength) {
    return { valid: false, reason: 'too_short' };
  }

  if (pointInPolygon(p1, poly) || pointInPolygon(p2, poly)) {
    return { valid: false, reason: 'endpoint_inside' };
  }

  const { hits, cutSegments } = linePolygonIntersections(poly, p1, p2);
  if (hits.length < 2 || cutSegments.length === 0) {
    return { valid: false, reason: 'insufficient_intersections' };
  }

  // Every intersection must fall along the drawn segment (with tiny tolerance)
  for (const hit of hits) {
    if (hit.t < -0.02 || hit.t > 1.02) {
      return { valid: false, reason: 'incomplete_cut' };
    }
  }

  const totalArea = polygonArea(poly);
  if (totalArea <= 1e-6) {
    return { valid: false, reason: 'degenerate_polygon' };
  }

  const leftClip = clipPolygonHalfPlane(poly, p1, p2, 1);
  const rightClip = clipPolygonHalfPlane(poly, p1, p2, -1);

  const leftArea = polygonArea(leftClip.poly);
  const rightArea = polygonArea(rightClip.poly);

  if (leftArea <= 0.0005 * totalArea || rightArea <= 0.0005 * totalArea) {
    return { valid: false, reason: 'degenerate_slice' };
  }

  // Integer tenths guarantee leftPct + rightPct === 100.0
  const leftTenths = Math.round((leftArea / totalArea) * 1000);
  const rightTenths = 1000 - leftTenths;
  const leftPct = leftTenths / 10;
  const rightPct = rightTenths / 10;

  const accuracy = Math.max(0, (1000 - Math.abs(leftTenths - 500) * 2) / 10);
  const isPerfect = leftTenths >= 495 && leftTenths <= 505;

  // Unit normal pointing toward left half-plane (in screen coords: (-dy, dx) or (dy, -dx))
  // Evaluate sign of cross(d, n): cross((dx,dy), (-dy,dx)) = dx*dx + dy*dy > 0 -> left half-plane (+1)!
  const normal = { x: -dy / segLen, y: dx / segLen };

  const leftLabelPos = findInteriorLabelPosition(leftClip.poly);
  const rightLabelPos = findInteriorLabelPosition(rightClip.poly);

  return {
    valid: true,
    leftPoly: leftClip.poly,
    rightPoly: rightClip.poly,
    leftOriginalEdges: leftClip.originalEdges,
    rightOriginalEdges: rightClip.originalEdges,
    cutSegments,
    leftArea,
    rightArea,
    totalArea,
    leftPct,
    rightPct,
    accuracy,
    isPerfect,
    normal,
    leftLabelPos,
    rightLabelPos,
  };
}
