export interface NavPoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
  entranceLat?: number | null;
  entranceLng?: number | null;
  isVerified?: boolean;
}

export interface PathwaySegment {
  id: string;
  name: string;
  points: Array<[number, number]>;
  isVerified?: boolean;
}

export interface ComputedRoute {
  points: [number, number][];
  distanceMeters: number;
  walkingMinutes: number;
  steps: string[];
  error?: string;
}

export const MAIN_GATE_POINT: NavPoint = {
  id: 'loc-gate1',
  label: 'Main Gate 1',
  lat: 14.330016,
  lng: 78.53631,
  isVerified: true,
};

export const CAMPUS_CENTER: [number, number] = [14.335706, 78.538408];

export const DEFAULT_CAMPUS_BOUNDS = {
  minLat: 14.329112,
  minLng: 78.52536,
  maxLat: 14.340666,
  maxLng: 78.545482,
};

/** Haversine distance in meters between two lat/lng points. */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isPointInsidePolygon(
  lat: number,
  lng: number,
  polygon: Array<[number, number]>
): boolean {
  if (!polygon || polygon.length < 3) return true;
  let inside = false;
  let minEdgeDist = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
    const proj = projectPointToSegment(lat, lng, yi, xi, yj, xj);
    const d = haversineMeters(lat, lng, proj.lat, proj.lng);
    if (d < minEdgeDist) minEdgeDist = d;
  }
  return inside || minEdgeDist <= 25;
}

function compassDirection(lat1: number, lng1: number, lat2: number, lng2: number): string {
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
  const normalized = (angle + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return 'north';
  if (normalized < 67.5) return 'north-east';
  if (normalized < 112.5) return 'east';
  if (normalized < 157.5) return 'south-east';
  if (normalized < 202.5) return 'south';
  if (normalized < 247.5) return 'south-west';
  if (normalized < 292.5) return 'west';
  return 'north-west';
}

interface GraphNode {
  id: string;
  lat: number;
  lng: number;
  pathwayName?: string;
}

function projectPointToSegment(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): { lat: number; lng: number; t: number } {
  const dx = bLat - aLat;
  const dy = bLng - aLng;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { lat: aLat, lng: aLng, t: 0 };
  const t = Math.max(0, Math.min(1, ((pLat - aLat) * dx + (pLng - aLng) * dy) / lenSq));
  return { lat: aLat + t * dx, lng: aLng + t * dy, t };
}

function buildPathwayGraph(pathways: PathwaySegment[]) {
  const nodes: GraphNode[] = [];
  const adj: Record<string, Array<{ id: string; weight: number }>> = {};
  const segments: Array<{ aId: string; bId: string }> = [];

  const addNode = (lat: number, lng: number, pathwayName?: string): string => {
    const key = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    if (!adj[key]) {
      adj[key] = [];
      nodes.push({ id: key, lat, lng, pathwayName });
    }
    return key;
  };

  const addEdge = (idA: string, idB: string, w: number) => {
    if (idA === idB) return;
    if (!adj[idA].some((e) => e.id === idB)) adj[idA].push({ id: idB, weight: w });
    if (!adj[idB].some((e) => e.id === idA)) adj[idB].push({ id: idA, weight: w });
  };

  for (const pw of pathways) {
    if (pw.isVerified === false || pw.points.length < 2) continue;
    for (let i = 0; i < pw.points.length; i++) {
      const [lat, lng] = pw.points[i];
      const currId = addNode(lat, lng, pw.name);
      if (i > 0) {
        const [pLat, pLng] = pw.points[i - 1];
        const prevId = addNode(pLat, pLng, pw.name);
        addEdge(prevId, currId, haversineMeters(pLat, pLng, lat, lng));
        segments.push({ aId: prevId, bId: currId });
      }
    }
  }

  // Connect nearby pathway intersections (within 28m)
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = haversineMeters(nodes[i].lat, nodes[i].lng, nodes[j].lat, nodes[j].lng);
      if (d <= 28) {
        addEdge(nodes[i].id, nodes[j].id, d);
      }
    }
  }

  return { nodes, adj, segments };
}

function snapPointToGraph(
  nodes: GraphNode[],
  adj: Record<string, Array<{ id: string; weight: number }>>,
  segments: Array<{ aId: string; bId: string }>,
  lat: number,
  lng: number
): { nodeId: string | null; dist: number } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  let bestDist = Infinity;
  let bestProj: { lat: number; lng: number; aId: string; bId: string } | null = null;

  for (const seg of segments) {
    const a = nodeMap.get(seg.aId);
    const b = nodeMap.get(seg.bId);
    if (!a || !b) continue;
    const proj = projectPointToSegment(lat, lng, a.lat, a.lng, b.lat, b.lng);
    const d = haversineMeters(lat, lng, proj.lat, proj.lng);
    if (d < bestDist) {
      bestDist = d;
      bestProj = { lat: proj.lat, lng: proj.lng, aId: seg.aId, bId: seg.bId };
    }
  }

  if (!bestProj) return { nodeId: null, dist: Infinity };

  const key = `${bestProj.lat.toFixed(6)},${bestProj.lng.toFixed(6)}`;
  if (!adj[key]) {
    adj[key] = [];
    nodes.push({ id: key, lat: bestProj.lat, lng: bestProj.lng });
  }
  const a = nodeMap.get(bestProj.aId)!;
  const b = nodeMap.get(bestProj.bId)!;
  const dA = haversineMeters(bestProj.lat, bestProj.lng, a.lat, a.lng);
  const dB = haversineMeters(bestProj.lat, bestProj.lng, b.lat, b.lng);
  if (key !== bestProj.aId) {
    adj[key].push({ id: bestProj.aId, weight: dA });
    adj[bestProj.aId].push({ id: key, weight: dA });
  }
  if (key !== bestProj.bId) {
    adj[key].push({ id: bestProj.bId, weight: dB });
    adj[bestProj.bId].push({ id: key, weight: dB });
  }

  return { nodeId: key, dist: bestDist };
}

function dijkstra(
  nodes: GraphNode[],
  adj: Record<string, Array<{ id: string; weight: number }>>,
  startId: string,
  endId: string
): GraphNode[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  const unvisited = new Set(nodes.map((n) => n.id));

  for (const id of unvisited) {
    dist[id] = Infinity;
    prev[id] = null;
  }
  dist[startId] = 0;

  while (unvisited.size > 0) {
    let curr: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      if (dist[id] < best) {
        best = dist[id];
        curr = id;
      }
    }
    if (!curr || curr === endId || best === Infinity) break;
    unvisited.delete(curr);

    for (const edge of adj[curr] || []) {
      if (!unvisited.has(edge.id)) continue;
      const alt = dist[curr] + edge.weight;
      if (alt < dist[edge.id]) {
        dist[edge.id] = alt;
        prev[edge.id] = curr;
      }
    }
  }

  if (dist[endId] === Infinity) return [];

  const path: GraphNode[] = [];
  let trace: string | null = endId;
  while (trace) {
    const n = nodeMap.get(trace);
    if (n) path.unshift(n);
    trace = prev[trace] ?? null;
  }
  return path;
}

/**
 * Computes an internal campus pedestrian route between two verified campus locations.
 * Returns an error if either point is outside the campus boundary or no internal pathway connects them.
 */
export function computeCampusRoute(
  from: NavPoint,
  to: NavPoint,
  pathways: PathwaySegment[],
  boundaryPolygon: Array<[number, number]>
): ComputedRoute {
  const fromLat = from.entranceLat ?? from.lat;
  const fromLng = from.entranceLng ?? from.lng;
  const toLat = to.entranceLat ?? to.lat;
  const toLng = to.entranceLng ?? to.lng;

  if (!isPointInsidePolygon(fromLat, fromLng, boundaryPolygon)) {
    return {
      points: [],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [],
      error: `Starting location "${from.label}" is outside the official IIIT RGUKT RK Valley campus boundary. Internal navigation is restricted to campus grounds.`,
    };
  }

  if (!isPointInsidePolygon(toLat, toLng, boundaryPolygon)) {
    return {
      points: [],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [],
      error: `Destination "${to.label}" is outside the official IIIT RGUKT RK Valley campus boundary.`,
    };
  }

  if (from.id === to.id) {
    return {
      points: [[from.lat, from.lng]],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [`You are already at ${to.label}.`],
    };
  }

  if (!pathways.length) {
    return {
      points: [],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [],
      error: 'No verified internal pedestrian pathways are loaded yet.',
    };
  }

  const { nodes, adj, segments } = buildPathwayGraph(pathways);
  const startSnap = snapPointToGraph(nodes, adj, segments, fromLat, fromLng);
  const endSnap = snapPointToGraph(nodes, adj, segments, toLat, toLng);

  if (!startSnap.nodeId || !endSnap.nodeId) {
    return {
      points: [],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [],
      error: 'Unable to snap locations to a verified internal pedestrian pathway.',
    };
  }

  if (startSnap.dist > 850 || endSnap.dist > 850) {
    return {
      points: [],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [],
      error: 'No nearby verified pedestrian pathway connects this location inside the campus.',
    };
  }

  const corePath = dijkstra(nodes, adj, startSnap.nodeId, endSnap.nodeId);
  if (!corePath.length) {
    return {
      points: [],
      distanceMeters: 0,
      walkingMinutes: 0,
      steps: [],
      error: `No connected internal pedestrian route found between ${from.label} and ${to.label}.`,
    };
  }

  const points: [number, number][] = [[from.lat, from.lng]];
  if (from.entranceLat && from.entranceLng) {
    points.push([from.entranceLat, from.entranceLng]);
  }
  for (const n of corePath) {
    const last = points[points.length - 1];
    if (haversineMeters(last[0], last[1], n.lat, n.lng) > 2) {
      points.push([n.lat, n.lng]);
    }
  }
  if (to.entranceLat && to.entranceLng) {
    points.push([to.entranceLat, to.entranceLng]);
  }
  const lastPt = points[points.length - 1];
  if (haversineMeters(lastPt[0], lastPt[1], to.lat, to.lng) > 2) {
    points.push([to.lat, to.lng]);
  }

  let totalMeters = 0;
  const steps: string[] = [];
  let accumDist = 0;
  let lastDir = '';

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segDist = haversineMeters(a[0], a[1], b[0], b[1]);
    totalMeters += segDist;
    const dir = compassDirection(a[0], a[1], b[0], b[1]);

    if (i === 0) {
      lastDir = dir;
      accumDist = segDist;
    } else if (dir === lastDir && i < points.length - 2) {
      accumDist += segDist;
    } else {
      steps.push(`Walk ${lastDir} (~${Math.round(accumDist)} m) along campus pathway`);
      lastDir = dir;
      accumDist = segDist;
    }
  }
  if (accumDist > 0) {
    steps.push(`Head ${lastDir} (~${Math.round(accumDist)} m) to arrive at ${to.label}`);
  }

  const distanceMeters = Math.round(totalMeters);
  const walkingMinutes = Math.max(1, Math.round(distanceMeters / 75));

  return {
    points,
    distanceMeters,
    walkingMinutes,
    steps,
  };
}
