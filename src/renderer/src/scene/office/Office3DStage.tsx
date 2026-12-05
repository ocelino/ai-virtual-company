import { memo, useLayoutEffect, useRef } from 'react';
import { Color, InstancedMesh, Object3D } from 'three';
import { DESK_POSITIONS, MEETING_TABLE, STATION_FIXTURES } from './office3dLayout';

type Vector = [number, number, number];
type Part = { position: Vector; scale: Vector; color: string; yaw?: number };
type Primitive = 'box' | 'cylinder' | 'foliage';
type Place = (x: number, y: number, z: number, width: number, height: number, depth: number, color: string) => void;

const INK = '#233447';
const METAL = '#42586a';
const OAK = '#d9a06b';
const EDGE = '#b6764e';
const CREAM = '#f4e7cf';
const SCREEN = '#537989';
const TEAL = '#4c827b';
const MOSS = '#69866a';
const CLAY = '#b25c50';

function stageParts() {
  const parts: Record<Primitive, Part[]> = { box: [], cylinder: [], foliage: [] };

  function add(type: Primitive, position: Vector, scale: Vector, color: string, yaw = 0) {
    parts[type].push({ position, scale, color, yaw });
  }

  const box: Place = (x, y, z, w, h, d, color) => add('box', [x, y, z], [w, h, d], color);

  function plant(x: number, y: number, z: number, size: number, pot: string) {
    add('cylinder', [x, y + size * 0.2, z], [size, size * 0.4, size], pot);
    add('foliage', [x, y + size * 0.82, z], [size * 0.9, size * 1.2, size * 0.95], MOSS, 0.7);
    add('foliage', [x + size * 0.28, y + size * 0.62, z + size * 0.12],
      [size * 0.65, size * 0.75, size * 0.65], '#477665', 1.2);
  }

  // Cutaway shell and alternating ash planks. All geometry is procedural.
  box(0, -0.34, 0.875, 14.11, 0.16, 12.84, '#304456');
  box(0, -0.15, 0.875, 14, 0.30, 12.75, '#5a7280');
  const floorColors = ['#e6c9a3', '#edd3ae', '#e2c49f', '#eed7b6', '#e7cba7'];
  for (let row = 0; row < 16; row++) {
    const z = -5.5 + row * 0.796875;
    for (let left = -7 - (row % 2) * 0.875; left < 7; left += 1.75) {
      const start = Math.max(-7, left);
      const end = Math.min(7, left + 1.75);
      const swatch = (row * 3 + Math.round((left + 8) * 4)) % floorColors.length;
      box((start + end) / 2, 0.013, z + 0.3984, end - start - 0.018, 0.026, 0.778, floorColors[swatch]);
    }
  }
  box(0, 1.23, -5.49, 14, 2.46, 0.22, '#ede4cf');
  box(-6.94, 0.54, 0.875, 0.18, 1.08, 12.75, '#d7d8c6');
  box(-6.94, 1.10, 0.875, 0.22, 0.055, 12.75, EDGE);
  box(0, 0.11, -5.35, 14, 0.22, 0.12, EDGE);
  box(0, 2.48, -5.49, 14, 0.09, 0.25, OAK);

  // Glazing is opaque at this scale. Twin tones suggest skylight and ground.
  for (const x of [-4.8, -2.4, 0, 2.4]) {
    box(x, 1.50, -5.345, 2.10, 1.32, 0.085, METAL);
    box(x, 1.58, -5.293, 1.94, 0.99, 0.024, '#9ec4cd');
    box(x, 0.98, -5.289, 1.94, 0.21, 0.024, '#7eacb8');
    box(x - 0.46, 1.50, -5.271, 0.028, 1.19, 0.028, '#cfdae0');
    box(x, 1.09, -5.269, 1.96, 0.030, 0.026, '#cfdae0');
    box(x, 0.81, -5.22, 2.17, 0.085, 0.25, OAK);
  }

  for (const z of [-3.85, -0.75, 2.35, 5.45]) {
    box(-6.829, 0.53, z, 0.047, 0.62, 2.68, '#a9b9aa');
    for (const offset of [-0.85, -0.55, -0.25, 0.05, 0.35, 0.65, 0.95]) {
      box(-6.797, 0.52, z + offset, 0.028, 0.45, 0.055, '#c0cabb');
    }
  }

  const upholstery = [TEAL, '#617694', '#977387', '#98715d'];
  for (const [index, { x, z }] of DESK_POSITIONS.entries()) {
    const accent = upholstery[index % upholstery.length];
    const worktopZ = z - 0.72;
    box(x, 0.82, worktopZ, 1.7, 0.10, 0.82, EDGE);
    box(x, 0.88, worktopZ, 1.64, 0.035, 0.78, OAK);
    for (const side of [-0.70, 0.70]) {
      box(x + side, 0.401, worktopZ, 0.09, 0.79, 0.61, METAL);
      box(x + side, 0.058, worktopZ, 0.24, 0.06, 0.65, INK);
    }
    box(x - 0.50, 0.656, worktopZ, 0.31, 0.28, 0.69, '#d1a17b');
    box(x - 0.50, 0.681, worktopZ + 0.348, 0.15, 0.04, 0.018, '#9e6246');

    box(x + 0.06, 0.93, z - 0.91, 0.35, 0.07, 0.18, INK);
    box(x + 0.06, 1.052, z - 0.94, 0.095, 0.23, 0.072, METAL);
    box(x + 0.06, 1.265, z - 0.94, 0.75, 0.43, 0.095, INK);
    box(x + 0.06, 1.270, z - 0.886, 0.67, 0.35, 0.018, SCREEN);
    box(x + 0.06, 1.405, z - 0.869, 0.64, 0.048, 0.016, accent);
    for (const [line, width] of [0.37, 0.25, 0.45, 0.31].entries()) {
      box(x - 0.22 + width / 2, 1.325 - line * 0.059, z - 0.868, width, 0.023, 0.014, '#99c6ba');
    }
    box(x + 0.035, 0.907, z - 0.442, 0.53, 0.025, 0.19, CREAM);
    box(x + 0.40, 0.909, z - 0.443, 0.13, 0.03, 0.17, '#7a9398');
    if (index % 3 === 0) {
      plant(x + 0.63, 0.895, z - 0.90, 0.24, accent);
    } else {
      box(x + 0.61, 0.913, z - 0.92, 0.19, 0.038, 0.25, accent);
      add('cylinder', [x - 0.55, 0.968, z - 0.87], [0.105, 0.13, 0.105], CREAM);
    }

    // The chair occupies its avatar anchor. Movement collides with the worktop.
    add('cylinder', [x, 0.225, z], [0.105, 0.35, 0.105], INK);
    box(x, 0.08, z, 0.53, 0.055, 0.08, METAL);
    box(x, 0.08, z, 0.08, 0.055, 0.48, METAL);
    box(x, 0.418, z, 0.56, 0.11, 0.49, accent);
    box(x, 0.627, z + 0.243, 0.51, 0.42, 0.09, accent);
    box(x, 0.521, z + 0.296, 0.12, 0.28, 0.04, METAL);
  }

  const { x: tableX, z: tableZ, width: tableWidth, depth: tableDepth } = MEETING_TABLE;
  box(tableX, 0.027, tableZ, 6.88, 0.027, 2.73, '#b78474');
  box(tableX, 0.044, tableZ, 6.70, 0.014, 2.53, '#cf9f88');
  for (const side of [-1, 1]) {
    box(tableX, 0.057, tableZ + side * 1.12, 6.49, 0.009, 0.037, '#ead4b1');
    const legX = tableX + side * (tableWidth * 0.36);
    box(legX, 0.41, tableZ, 0.25, 0.71, 0.62, METAL);
    box(legX, 0.095, tableZ, 0.44, 0.075, 0.77, INK);
  }
  box(tableX, 0.785, tableZ, tableWidth, 0.11, tableDepth, EDGE);
  box(tableX, 0.852, tableZ, tableWidth - 0.06, 0.04, tableDepth - 0.05, OAK);
  box(tableX, 0.877, tableZ, 1.28, 0.016, 0.40, '#d7c7aa');
  plant(tableX, 0.884, tableZ, 0.31, CREAM);
  for (const [index, x] of [-1.85, -1.03, 1.03, 1.85].entries()) {
    const side = index % 2 === 0 ? -1 : 1;
    box(tableX + x, 0.883, tableZ + side * 0.055, 0.36, 0.022, 0.32, upholstery[index]);
    box(tableX + x, 0.899, tableZ + side * 0.036, 0.29, 0.012, 0.25, CREAM);
  }

  // Small entry strip anchors the open side of the room without a wall.
  box(0, 0.027, 6.663, 3.42, 0.032, 0.78, TEAL);
  box(0, 0.048, 6.968, 3.22, 0.012, 0.032, '#a2bdb0');
  box(0, -0.026, 7.19, 3.42, 0.076, 0.11, METAL);

  for (const fixture of STATION_FIXTURES) {
    const { kind, x, z } = fixture;
    const isBoard = kind === 'board';
    const yaw = isBoard ? 0 : x < 0 ? Math.PI / 2 : -Math.PI / 2;
    const width = isBoard ? fixture.width : fixture.depth;
    const depth = isBoard ? fixture.depth : fixture.width;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const item: Place = (u, y, v, w, h, d, color) => add('box', [
      x + u * cos + v * sin, y, z - u * sin + v * cos
    ], [w, h, d], color, yaw);

    if (isBoard) {
      for (const side of [-1, 1]) {
        item(side * 0.53, 0.9, -0.10, 0.09, 1.77, 0.10, METAL);
        item(side * 0.53, 0.06, 0.02, 0.18, 0.095, depth - 0.10, METAL);
      }
      item(0, 1.49, 0.06, width, 1.07, 0.17, EDGE);
      item(0, 1.49, 0.153, width - 0.12, 0.94, 0.027, '#294b56');
      item(0, 1.851, 0.171, width - 0.22, 0.16, 0.024, '#396774');
      for (const [index, card] of [CREAM, '#edc06e', '#cba2b1', '#80ad99', '#e1a089', '#b2c9d1'].entries()) {
        item(-0.43 + (index % 3) * 0.43, 1.59 - Math.floor(index / 3) * 0.31, 0.18,
          0.26, 0.19, 0.027, card);
        item(-0.43 + (index % 3) * 0.43, 1.59 - Math.floor(index / 3) * 0.31, 0.199,
          0.15, 0.027, 0.013, '#a28981');
      }
      continue;
    }

    const finish = kind === 'shelf' ? EDGE : kind === 'mailbox' ? CLAY : METAL;
    item(0, 0.074, 0, width - 0.08, 0.128, depth - 0.10, INK);
    item(0, 0.46, 0, width - 0.02, 0.72, depth - 0.06, finish);
    item(0, 0.852, 0, width, 0.095, depth, OAK);
    item(0, 0.51, depth * 0.49, width - 0.16, 0.49, 0.023, finish === METAL ? INK : '#744d45');

    if (kind === 'shelf') {
      for (const y of [0.92, 1.37, 1.84]) item(0, y, -0.12, width - 0.06, 0.075, depth * 0.64, OAK);
      for (const side of [-1, 1]) item(side * width * 0.46, 1.34, -0.12, 0.08, 0.99, depth * 0.64, EDGE);
      for (const [row, base] of [0.99, 1.44].entries()) {
        for (const [index, color] of [TEAL, CREAM, CLAY, '#8996ac', '#d7a970', '#748d73'].entries()) {
          const h = 0.17 + ((index + row * 2) % 4) * 0.041;
          item(-0.63 + index * 0.235, base + h / 2, -0.025, 0.16, h, 0.27, color);
        }
      }
    }
    if (kind === 'mailbox') {
      for (const y of [0.98, 1.26, 1.54]) {
        for (const u of [-0.43, 0, 0.43]) {
          item(u, y, -0.08, 0.38, 0.24, 0.55, CLAY);
          item(u, y + 0.025, 0.207, 0.27, 0.06, 0.028, '#6b4146');
          item(u, y + 0.008, 0.227, 0.16, 0.025, 0.021, CREAM);
        }
      }
    }
    if (kind === 'web') {
      for (const u of [-0.38, 0.38]) {
        item(u, 0.99, -0.14, 0.08, 0.22, 0.13, INK);
        item(u, 1.22, -0.18, 0.66, 0.40, 0.11, INK);
        item(u, 1.226, -0.114, 0.58, 0.33, 0.03, SCREEN);
        item(u, 1.335, -0.09, 0.54, 0.072, 0.022, '#7eb4af');
        item(u, 1.177, -0.09, 0.43, 0.038, 0.022, '#b0cebe');
      }
      item(0, 0.929, 0.20, 0.54, 0.045, 0.20, CREAM);
    }
    if (kind === 'mcp') {
      item(0, 1.38, -0.03, width - 0.17, 1, depth - 0.16, METAL);
      for (const y of [1.04, 1.27, 1.50, 1.73]) {
        item(0, y, depth * 0.394, width - 0.31, 0.19, 0.09, INK);
        item(-0.28, y, depth * 0.442, 0.36, 0.035, 0.021, SCREEN);
        item(0.27, y, depth * 0.442, 0.052, 0.044, 0.031, '#b1d4a5');
        item(0.39, y, depth * 0.442, 0.052, 0.044, 0.031, '#e8a460');
      }
    }
  }

  return parts;
}

const PARTS = stageParts();

const StageInstances = memo(function StageInstances({ type }: { type: Primitive }) {
  const mesh = useRef<InstancedMesh>(null);
  const parts = PARTS[type];

  useLayoutEffect(() => {
    const instances = mesh.current;
    if (!instances) return;
    const transform = new Object3D();
    const color = new Color();
    parts.forEach((part, index) => {
      transform.position.set(...part.position);
      transform.scale.set(...part.scale);
      transform.rotation.y = part.yaw ?? 0;
      transform.updateMatrix();
      instances.setMatrixAt(index, transform.matrix);
      instances.setColorAt(index, color.set(part.color));
    });
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    instances.computeBoundingSphere();
  }, [parts]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, parts.length]}>
      {type === 'box' && <boxGeometry />}
      {type === 'cylinder' && <cylinderGeometry args={[0.5, 0.39, 1, 8]} />}
      {type === 'foliage' && <icosahedronGeometry args={[0.5, 0]} />}
      <meshStandardMaterial roughness={0.85} flatShading />
    </instancedMesh>
  );
});

interface Office3DStageProps {
  onFloorClick: (x: number, z: number) => void;
  onTaskBoardClick: () => void;
}

const board = STATION_FIXTURES.find((fixture) => fixture.kind === 'board');

export const Office3DStage = memo(function Office3DStage({ onFloorClick, onTaskBoardClick }: Office3DStageProps) {
  return (
    <group>
      <StageInstances type="box" />
      <StageInstances type="cylinder" />
      <StageInstances type="foliage" />
      <mesh position={[0, 0.027, 0.875]} rotation={[-Math.PI / 2, 0, 0]}
        onClick={(event) => {
          event.stopPropagation();
          onFloorClick(event.point.x, event.point.z);
        }}>
        <planeGeometry args={[14, 12.75]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <mesh position={[MEETING_TABLE.x, 0.86, MEETING_TABLE.z]}
        onClick={(event) => {
          event.stopPropagation();
          onTaskBoardClick();
        }}>
        <boxGeometry args={[MEETING_TABLE.width, 0.18, MEETING_TABLE.depth]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      {board && (
        <mesh position={[board.x, 1.49, board.z + 0.06]}
          onClick={(event) => {
            event.stopPropagation();
            onTaskBoardClick();
          }}>
          <boxGeometry args={[board.width + 0.10, 1.17, 0.25]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      )}
    </group>
  );
});
