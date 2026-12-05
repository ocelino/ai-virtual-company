import { findPath, type Walkable } from './pathfinding';

export interface FloorPoint {
  x: number;
  z: number;
}

interface Footprint extends FloorPoint {
  width: number;
  depth: number;
}

export type SharedStation = 'shelf' | 'web' | 'mailbox' | 'mcp' | 'board';

export const OFFICE_BOUNDS = { left: -7, right: 7, back: -5.5, front: 7.25 };
export const CEO_ENTRANCE: FloorPoint = { x: 0, z: 6.5 };
export const TASK_TABLE_CENTER = { x: 0, z: 3.25 };
export const MEETING_TABLE = { ...TASK_TABLE_CENTER, width: 5.25, depth: 1 };
export const DESK_POSITIONS: readonly FloorPoint[] = Array.from({ length: 12 }, (_, index) => ({
  x: index % 4 * 2.5 - 4,
  z: Math.floor(index / 4) * 2.5 - 3.75,
}));

export const STATION_FIXTURES: readonly (Footprint & { kind: SharedStation })[] = [
  { kind: 'shelf', x: -5.75, z: -2.25, width: 1.1, depth: 1.7 },
  { kind: 'web', x: 5.75, z: -1.25, width: 1.1, depth: 1.7 },
  { kind: 'mailbox', x: -5.75, z: 1.5, width: 1.1, depth: 1.5 },
  { kind: 'mcp', x: 5.75, z: 3, width: 1.1, depth: 1.5 },
  { kind: 'board', x: 5.5, z: -4.75, width: 1.5, depth: 0.7 },
];

const CLEARANCE = 0.22;
const TILE = 0.25;
const GRID_ORIGIN = { x: -6.75, z: -5.25 };
const GRID_WIDTH = 55;
const GRID_HEIGHT = 50;
const boxes = [
  MEETING_TABLE,
  ...STATION_FIXTURES,
  ...DESK_POSITIONS.map(({ x, z }) => ({ x, z: z - 0.72, width: 1.7, depth: 0.82 })),
].map(({ x, z, width, depth }) => ({
  left: x - width / 2 - CLEARANCE,
  right: x + width / 2 + CLEARANCE,
  back: z - depth / 2 - CLEARANCE,
  front: z + depth / 2 + CLEARANCE,
}));

export function isOfficeWalkable({ x, z }: FloorPoint): boolean {
  return Number.isFinite(x) && Number.isFinite(z) &&
    x >= OFFICE_BOUNDS.left + CLEARANCE && x <= OFFICE_BOUNDS.right - CLEARANCE &&
    z >= OFFICE_BOUNDS.back + CLEARANCE && z <= OFFICE_BOUNDS.front - CLEARANCE &&
    boxes.every((box) => x <= box.left || x >= box.right || z <= box.back || z >= box.front);
}

/** Segment vs. expanded furniture bounds. Including the avatar's clearance in
 * the boxes keeps shortcuts from cutting across a corner during a walk. */
function clearSegment(start: FloorPoint, end: FloorPoint): boolean {
  if (!isOfficeWalkable(end)) return false;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  return boxes.every(({ left, right, back, front }) => {
    if (!dx && (start.x <= left || start.x >= right)) return true;
    if (!dz && (start.z <= back || start.z >= front)) return true;
    const x1 = dx ? (left - start.x) / dx : -Infinity;
    const x2 = dx ? (right - start.x) / dx : Infinity;
    const z1 = dz ? (back - start.z) / dz : -Infinity;
    const z2 = dz ? (front - start.z) / dz : Infinity;
    const enter = Math.max(0, Math.min(x1, x2), Math.min(z1, z2));
    const exit = Math.min(1, Math.max(x1, x2), Math.max(z1, z2));
    return enter >= exit;
  });
}

function floorPoint(tile: { x: number; y: number }): FloorPoint {
  return { x: GRID_ORIGIN.x + tile.x * TILE, z: GRID_ORIGIN.z + tile.y * TILE };
}

const tiles = Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, index) => {
  return isOfficeWalkable(floorPoint({ x: index % GRID_WIDTH, y: Math.floor(index / GRID_WIDTH) }));
});
const grid: Walkable = {
  width: GRID_WIDTH,
  height: GRID_HEIGHT,
  isWalkable: (x, y) => x >= 0 && x < GRID_WIDTH && y >= 0 && y < GRID_HEIGHT && tiles[y * GRID_WIDTH + x],
};

function nearestTile(point: FloorPoint): { x: number; y: number } | null {
  const x = Math.round((point.x - GRID_ORIGIN.x) / TILE);
  const y = Math.round((point.z - GRID_ORIGIN.z) / TILE);
  let best: { x: number; y: number } | null = null;
  let distance = Infinity;
  for (let row = y - 2; row <= y + 2; row++) {
    for (let col = x - 2; col <= x + 2; col++) {
      if (!grid.isWalkable(col, row)) continue;
      const tile = { x: col, y: row };
      const target = floorPoint(tile);
      const separation = Math.hypot(target.x - point.x, target.z - point.z);
      if (separation < distance && clearSegment(point, target)) {
        best = tile;
        distance = separation;
      }
    }
  }
  return best;
}

/** Find an unobstructed path using the same grid search as the 2D office,
 * then remove intermediate turns where a direct segment is clear. */
export function planOfficeWalk(start: FloorPoint, end: FloorPoint): FloorPoint[] | null {
  if (!isOfficeWalkable(start) || !isOfficeWalkable(end)) return null;
  if (clearSegment(start, end)) return [end];
  const from = nearestTile(start);
  const to = nearestTile(end);
  if (!from || !to) return null;
  const path = findPath(grid, from, to);
  if (!path) return null;
  const waypoints = [floorPoint(from), ...path.map(floorPoint), end];
  const route: FloorPoint[] = [];
  let current = start;
  for (let index = 0; index < waypoints.length;) {
    let next = waypoints.length - 1;
    while (next > index && !clearSegment(current, waypoints[next])) next--;
    current = waypoints[next];
    route.push(current);
    index = next + 1;
  }
  return route;
}

/** Try both axes separately so keyboard movement slides along furniture. */
export function moveAcrossOffice(from: FloorPoint, dx: number, dz: number): FloorPoint {
  const across = { x: from.x + dx, z: from.z };
  const first = clearSegment(from, across) ? across : from;
  const forward = { x: first.x, z: first.z + dz };
  return clearSegment(first, forward) ? forward : first;
}

export function employeeEntry(index: number): FloorPoint {
  return { x: index % 12 * 0.94 - 5.25, z: 5.35 + Math.floor(index / 12) % 3 * 0.53 };
}

export function meetingPosition(index: number): FloorPoint {
  return { x: Math.floor(index / 2) % 6 * 0.82 - 2.05, z: index % 2 ? 2.25 : 4.25 };
}

export function stationPosition(kind: SharedStation, index: number): FloorPoint {
  const station = STATION_FIXTURES.find((fixture) => fixture.kind === kind)!;
  const offset = index % 3 * 0.37 - 0.37;
  if (kind === 'board' || station.x < 0) {
    return { x: station.x + offset, z: station.z + station.depth / 2 + 0.45 };
  }
  return { x: 4.75, z: station.z + offset };
}
