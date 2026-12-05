import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, type MutableRefObject } from 'react';
import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, RingGeometry, SphereGeometry } from 'three';
import { advanceAlongPath } from './pathfinding';
import { moveAcrossOffice, planOfficeWalk, type FloorPoint } from './office3dLayout';

const uniformColors = ['#296676', '#ab564e', '#54649b', '#5f7950', '#bc7e52', '#795c93'];
const skinColors = ['#e4a178', '#a26750', '#f3c7a8', '#764a38', '#cb8961'];
const hairColors = ['#372729', '#694536', '#251e27', '#94603d'];
const box = new BoxGeometry(1, 1, 1);
const head = new SphereGeometry(0.245, 12, 8);
const hair = new SphereGeometry(0.251, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48);
const halo = new RingGeometry(0.36, 0.42, 24);
const materials = new Map<string, MeshStandardMaterial>();
const positionForWaypoint = ({ x, z }: FloorPoint) => ({ x, y: z });

export type Point3D = [number, number, number];
export interface OfficeMotion {
  keys: Set<string>;
  destination: FloorPoint | null;
  wake: () => void;
  actorPositions: Map<string, FloorPoint>;
}

function matte(color: string): MeshStandardMaterial {
  const existing = materials.get(color);
  if (existing) return existing;
  const material = new MeshStandardMaterial({ color, roughness: 0.88 });
  materials.set(color, material);
  return material;
}

function Shape({ at, size, color }: { at: Point3D; size: Point3D; color: string }) {
  return <mesh geometry={box} material={matte(color)} position={at} scale={size} />;
}

function appearanceSeed(id: string): number {
  let hash = 0;
  for (const char of id) hash = (Math.imul(31, hash) + char.charCodeAt(0)) >>> 0;
  return hash;
}

function keyboardDirection(keys: Set<string>) {
  const across = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
  const down = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
  return { across, down };
}

export function Office3DAvatar({
  id, start, destination, facing, seat, typing, talking, engaged, selected, statusColor, motion, onSelect,
}: {
  id: string;
  start: FloorPoint;
  destination?: FloorPoint;
  facing: number;
  seat?: boolean;
  typing?: boolean;
  talking?: boolean;
  engaged?: boolean;
  selected?: boolean;
  statusColor: string;
  motion: MutableRefObject<OfficeMotion>;
  onSelect?: () => void;
}) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const legs = useRef<Group>(null);
  const arms = useRef<Group>(null);
  const mouth = useRef<Mesh>(null);
  const planned = useRef<FloorPoint | null>(null);
  const route = useRef<FloorPoint[]>([]);
  const phase = useRef(0);
  const ceo = !onSelect;
  const seed = appearanceSeed(id);
  const uniform = ceo ? '#173d45' : uniformColors[seed % uniformColors.length];
  const skin = skinColors[(seed >>> 4) % skinColors.length];
  const hairstyle = (seed >>> 8) % 3;
  const hairColor = hairColors[(seed >>> 12) % hairColors.length];
  const initialPosition = useRef<Point3D>([start.x, 0, start.z]);
  const initialFacing = useRef(facing);

  useEffect(() => {
    const avatar = root.current;
    const scene = motion.current;
    if (!avatar) return;
    scene.actorPositions.set(id, avatar.position);
    return () => { scene.actorPositions.delete(id); };
  }, [id, motion]);

  const targetX = destination?.x;
  const targetZ = destination?.z;
  useEffect(() => { motion.current.wake(); }, [motion, targetX, targetZ, facing, seat, typing, talking, engaged]);

  useFrame(({ camera }, elapsed) => {
    const avatar = root.current;
    const rig = body.current;
    const armRig = arms.current;
    const legRig = legs.current;
    if (!avatar || !rig || !armRig || !legRig) return;

    const delta = Math.min(elapsed, 0.05);
    const scene = motion.current;
    const oldX = avatar.position.x;
    const oldZ = avatar.position.z;
    const { across, down } = ceo ? keyboardDirection(scene.keys) : { across: 0, down: 0 };
    const inputLength = Math.hypot(across, down);

    if (inputLength) {
      // Map movement to the camera's ground-plane axes so Right means screen right.
      const cameraLength = Math.hypot(camera.position.x, camera.position.z) || 1;
      const speed = delta * 3.6 / (inputLength * cameraLength);
      const dx = (across * camera.position.z + down * camera.position.x) * speed;
      const dz = (-across * camera.position.x + down * camera.position.z) * speed;
      const next = moveAcrossOffice(avatar.position, dx, dz);
      avatar.position.x = next.x;
      avatar.position.z = next.z;
      scene.destination = null;
      planned.current = null;
      route.current = [];
    } else {
      const target = ceo ? scene.destination : destination;
      if (target?.x !== planned.current?.x || target?.z !== planned.current?.z) {
        route.current = target ? planOfficeWalk(avatar.position, target) ?? [] : [];
        planned.current = target ?? null;
      }

      if (route.current.length) {
        const step = advanceAlongPath(oldX, oldZ, route.current, positionForWaypoint, (ceo ? 3.6 : 3.05) * delta);
        avatar.position.x = step.x;
        avatar.position.z = step.y;
        if (step.consumed) route.current.splice(0, step.consumed);
      }
    }

    const dx = avatar.position.x - oldX;
    const dz = avatar.position.z - oldZ;
    const moving = Math.hypot(dx, dz) > 0.001;
    if (moving) avatar.rotation.y = Math.atan2(-dx, -dz);
    else if (!ceo) avatar.rotation.y = facing;

    const seated = seat && !moving && !route.current.length;
    const bob = moving ? Math.sin(phase.current * 13) : 0;
    const height = seated ? -0.25 : Math.abs(bob) * 0.065;
    phase.current += delta;
    rig.position.y = MathUtils.damp(rig.position.y, height, 14, delta);
    let settling = Math.abs(rig.position.y - height) > 0.003;
    if (!settling) rig.position.y = height;
    const typeMotion = seated && typing && !talking;
    const gestures = !moving && (talking || engaged);
    for (let side = 0; side < 2; side++) {
      const swing = side === 0 ? bob : -bob;
      const armAngle = typeMotion ? -0.89 + Math.sin(phase.current * 17 + side * 2) * 0.18
        : gestures ? -0.36 + Math.sin(phase.current * 5 + side) * 0.29 : swing * 0.44;
      const legAngle = seated ? -1.12 : -swing * 0.48;
      const arm = armRig.children[side];
      const leg = legRig.children[side];
      arm.rotation.x = MathUtils.damp(arm.rotation.x, armAngle, 18, delta);
      leg.rotation.x = MathUtils.damp(leg.rotation.x, legAngle, 18, delta);
      if (Math.abs(arm.rotation.x - armAngle) > 0.003 || Math.abs(leg.rotation.x - legAngle) > 0.003) settling = true;
    }
    if (mouth.current) mouth.current.scale.y = talking ? 0.024 + Math.abs(Math.sin(phase.current * 18)) * 0.025 : 0.017;
    if (inputLength || moving || route.current.length || typeMotion || gestures || talking || settling) scene.wake();
  });

  const select = onSelect ? (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect();
  } : undefined;
  return (
    <group ref={root} position={initialPosition.current} rotation-y={initialFacing.current} onClick={select}>
      {selected && (
        <mesh geometry={halo} position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial color="#fff2bc" />
        </mesh>
      )}
      <group ref={body}>
        <group ref={legs} position={[0, 0.53, 0]}>
          {[-0.14, 0.14].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <Shape at={[0, -0.23, 0]} size={[0.2, 0.48, 0.23]} color="#314252" />
              <Shape at={[0, -0.46, -0.065]} size={[0.225, 0.13, 0.34]} color="#17272f" />
            </group>
          ))}
        </group>
        <Shape at={[0, 0.76, 0]} size={[0.48, 0.52, 0.31]} color={uniform} />
        <Shape at={[0, 0.97, -0.158]} size={[0.15, 0.15, 0.025]} color={ceo ? '#d4aa62' : '#e6d4b7'} />
        <group ref={arms}>
          {[-0.315, 0.315].map((x) => (
            <group key={x} position={[x, 0.97, 0]}>
              <Shape at={[0, -0.15, 0]} size={[0.17, 0.34, 0.19]} color={uniform} />
              <Shape at={[0, -0.37, 0]} size={[0.145, 0.14, 0.16]} color={skin} />
            </group>
          ))}
        </group>
        <mesh geometry={head} material={matte(skin)} position={[0, 1.23, 0]} />
        <mesh geometry={hair} material={matte(hairColor)} position={[0.024 * hairstyle, 1.29 + 0.025 * hairstyle, 0.023]} />
        {hairstyle === 2 && <mesh geometry={head} material={matte(hairColor)} position={[0, 1.26, 0.19]} scale={0.51} />}
        <Shape at={[-0.081, 1.235, -0.229]} size={[0.034, 0.048, 0.026]} color="#1c2931" />
        <Shape at={[0.081, 1.235, -0.229]} size={[0.034, 0.048, 0.026]} color="#1c2931" />
        <mesh ref={mouth} geometry={box} material={matte("#633930")} position={[0, 1.135, -0.224]} scale={[0.06, 0.017, 0.028]} />
        <mesh geometry={head} position={[0, 1.63, 0]} scale={talking ? 0.31 : 0.22}>
          <meshBasicMaterial color={statusColor} />
        </mesh>
      </group>
    </group>
  );
}
