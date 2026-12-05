import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Group, MathUtils, OrthographicCamera, Vector3 } from 'three';
import { agentSliceHook } from '@/store/agentSlices';
import { selectedAgent, useStore } from '@/store/store';
import { OfficeTranscript } from './OfficeTranscript';

const useEmployees = agentSliceHook(['status', 'currentStation', 'sleeping', 'exit'] as const);
type Employee = ReturnType<typeof useEmployees>[number];
type Point = [number, number, number];
const CEO_ID = 'human';
const ENTRANCE: Point = [0, 0, 6];

const workplaceColors = ['#287b8d', '#aa5c5e', '#5269ac', '#608365', '#9a674c', '#8261ad'];
const skinColors = ['#e1a77e', '#ab6e51', '#f3c7a8', '#784c38'];
const workstations: Point[] = Array.from({ length: 12 }, (_, index) => [
  (index % 4) * 2.65 - 4, 0, Math.floor(index / 4) * 2.5 - 3.7
]);

function Box({ at, size, color }: { at: Point; size: Point; color: string }) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.86} />
    </mesh>
  );
}

function Desk({ at }: { at: Point }) {
  return (
    <group position={at}>
      <Box at={[0, 0.8, -0.7]} size={[1.7, 0.13, 0.85]} color="#cf9b67" />
      <Box at={[-0.65, 0.38, -0.7]} size={[0.12, 0.77, 0.68]} color="#59727a" />
      <Box at={[0.65, 0.38, -0.7]} size={[0.12, 0.77, 0.68]} color="#59727a" />
      <Box at={[0, 1.13, -0.96]} size={[0.72, 0.47, 0.1]} color="#273e4b" />
      <Box at={[0, 1.14, -0.902]} size={[0.62, 0.36, 0.018]} color="#8ecad5" />
      <Box at={[0, 0.46, 0]} size={[0.65, 0.13, 0.63]} color="#576889" />
      <Box at={[0, 0.74, 0.32]} size={[0.65, 0.6, 0.09]} color="#576889" />
    </group>
  );
}

function EmployeeAvatar({ employee, index, keys, positions, inHandoff = false }: {
  employee?: Employee;
  inHandoff?: boolean;
  index: number;
  keys: MutableRefObject<Set<string>>;
  positions: MutableRefObject<Map<string, Vector3>>;
}) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const legs = useRef<Group>(null);
  const arms = useRef<Group>(null);
  const target = useRef(new Vector3());
  const phase = useRef(0);
  const ceo = !employee;
  const desk = workstations[index];
  const meeting = !employee?.sleeping && !employee?.exit && (inHandoff || employee?.currentStation === 'board');
  const atDesk = !!desk && !meeting && (!employee?.currentStation || employee.currentStation === 'desk' || employee.currentStation === 'terminal');
  const typing = atDesk && employee?.status === 'working' && !employee.sleeping && !employee.exit;
  const color = ceo ? '#336250' : workplaceColors[index % workplaceColors.length];
  const skin = skinColors[(index + skinColors.length) % skinColors.length];
  const id = employee?.id ?? CEO_ID;

  useEffect(() => {
    const avatar = root.current;
    const map = positions.current;
    if (!avatar) return;
    map.set(id, avatar.position);
    return () => { map.delete(id); };
  }, [id, positions]);

  useFrame((_, elapsed) => {
    const avatar = root.current;
    if (!avatar || !body.current || !arms.current || !legs.current) return;
    const delta = Math.min(elapsed, 0.05);
    const pressed = keys.current;
    let moving = false;
    if (ceo) {
      const dx = Number(pressed.has('d') || pressed.has('arrowright')) - Number(pressed.has('a') || pressed.has('arrowleft'));
      const dz = Number(pressed.has('s') || pressed.has('arrowdown')) - Number(pressed.has('w') || pressed.has('arrowup'));
      const length = Math.hypot(dx, dz);
      if (length > 0) {
        avatar.position.x = MathUtils.clamp(avatar.position.x + dx / length * delta * 3.5, -6.4, 6.4);
        avatar.position.z = MathUtils.clamp(avatar.position.z + dz / length * delta * 3.5, -4.8, 6.7);
        avatar.rotation.y = Math.atan2(-dx, -dz);
        moving = true;
      }
    } else {
      const meetingSide = index % 2 === 0;
      const destination = meeting ? [Math.floor(index / 2) % 7 * 0.9 - 2.7, 0, meetingSide ? 3.92 : 2.13] :
        atDesk ? desk : [(index % 12) * 1.04 - 5.7, 0, 5.8 - Math.floor(index / 12) * 0.72];
      const offset = target.current.set(destination[0], 0, destination[2]).sub(avatar.position);
      const distance = offset.length();
      moving = distance > 0.05;
      if (moving) {
        avatar.rotation.y = Math.atan2(-offset.x, -offset.z);
        avatar.position.addScaledVector(offset, Math.min(1, delta * 2.5 / distance));
      } else {
        avatar.rotation.y = meeting && !meetingSide ? Math.PI : 0;
      }
    }

    phase.current += delta;
    const seated = !ceo && !moving && atDesk;
    const step = moving ? Math.sin(phase.current * 12) : 0;
    body.current.position.y = MathUtils.damp(body.current.position.y, seated ? -0.28 : Math.abs(step) * 0.075, 12, delta);
    arms.current.children.forEach((arm, side) => {
      const swing = side === 0 ? step : -step;
      const gesture = meeting && !moving && (inHandoff || employee?.status === 'working') ? -0.5 + Math.sin(phase.current * 4 + side) * 0.32 : 0;
      arm.rotation.x = seated && typing ? -0.85 + Math.sin(phase.current * 18 + side * 2) * 0.24 : swing * 0.45 + gesture;
    });
    legs.current.children.forEach((leg, side) => {
      leg.rotation.x = MathUtils.damp(leg.rotation.x, seated ? -1.1 : (side === 0 ? -step : step) * 0.5, 15, delta);
    });
  });

  return (
    <group ref={root} position={ENTRANCE} onClick={employee ? (event) => {
      event.stopPropagation();
      useStore.getState().select(employee.id);
    } : undefined}>
      <group ref={body}>
        <group ref={legs} position={[0, 0.53, 0]}>
          {[-0.14, 0.14].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <Box at={[0, -0.23, 0]} size={[0.2, 0.48, 0.23]} color="#314656" />
              <Box at={[0, -0.46, -0.06]} size={[0.23, 0.13, 0.34]} color="#243542" />
            </group>
          ))}
        </group>
        <Box at={[0, 0.76, 0]} size={[0.49, 0.52, 0.32]} color={color} />
        <group ref={arms}>
          {[-0.32, 0.32].map((x) => (
            <group key={x} position={[x, 0.97, 0]}>
              <Box at={[0, -0.15, 0]} size={[0.17, 0.34, 0.19]} color={color} />
              <Box at={[0, -0.37, 0]} size={[0.15, 0.14, 0.16]} color={skin} />
            </group>
          ))}
        </group>
        <mesh position={[0, 1.23, 0]}>
          <sphereGeometry args={[0.25, 12, 8]} />
          <meshStandardMaterial color={skin} />
        </mesh>
        <mesh position={[0, 1.31, 0.025]}>
          <sphereGeometry args={[0.254, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
          <meshStandardMaterial color={index % 2 ? '#3c302d' : '#554039'} />
        </mesh>
        <Box at={[-0.082, 1.24, -0.229]} size={[0.04, 0.045, 0.022]} color="#243542" />
        <Box at={[0.082, 1.24, -0.229]} size={[0.04, 0.045, 0.022]} color="#243542" />
        {ceo && <Box at={[0.11, 0.87, -0.168]} size={[0.13, 0.07, 0.025]} color="#f4ce76" />}
      </group>
    </group>
  );
}

function OfficeAnimationClock({ paused }: { paused: boolean }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(invalidate, 1000 / 30);
    return () => window.clearInterval(timer);
  }, [invalidate, paused]);

  return null;
}

function FitOfficeCamera() {
  const camera = useThree((state) => state.camera);
  const { width, height } = useThree((state) => state.size);

  useEffect(() => {
    if (!(camera instanceof OrthographicCamera) || !width || !height) return;
    camera.zoom = Math.min(width / 20, height / 17);
    camera.updateProjectionMatrix();
  }, [camera, width, height]);

  return null;
}

function RecoverContext({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.addEventListener('webglcontextlost', onLost);
    return () => canvas.removeEventListener('webglcontextlost', onLost);
  }, [canvas, onLost]);
  return null;
}

export function Office3D({ onContextLost }: { onContextLost: () => void }) {
  const employees = useEmployees();
  const selected = useStore(selectedAgent);
  const commandCenterId = useStore((s) => s.agents.find((agent) => agent.isGod)?.id);
  const fullscreen = useStore((s) => Boolean(s.fullscreenAgentId) || s.ideOpen);
  const [hidden, setHidden] = useState(document.hidden);
  const [windowHidden, setWindowHidden] = useState(false);
  const keys = useRef(new Set<string>());
  const positions = useRef(new Map<string, Vector3>());

  const speakerPosition = useCallback((id: string): Point => {
    const speaker = positions.current.get(id);
    const ceo = positions.current.get(CEO_ID);
    if (!speaker || !ceo) return [0, 0, -1];
    return [speaker.x - ceo.x, 0, speaker.z - ceo.z - 0.2];
  }, []);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [conversation, setConversation] = useState<{ revision: number; participants: string[] }>({
    revision: 0,
    participants: []
  });

  useEffect(() => {
    let timeout: number | undefined;
    const off = window.cth?.onHiveMessage?.((event) => {
      window.clearTimeout(timeout);
      setConversation((previous) => ({
        revision: previous.revision + 1,
        participants: [event.from, ...event.targets]
      }));
      timeout = window.setTimeout(() => {
        setConversation((previous) => ({ ...previous, participants: [] }));
      }, 7500);
    });
    return () => {
      off?.();
      window.clearTimeout(timeout);
    };
  }, []);


  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    const off = window.cth?.onWindowVisibility?.((visibility) => {
      receivedEvent = true;
      setWindowHidden(visibility?.hidden === true);
    });
    void window.cth?.getWindowVisibility?.().then((visibility) => {
      if (active && !receivedEvent) setWindowHidden(visibility?.hidden === true);
    }).catch(() => {});
    return () => {
      active = false;
      off?.();
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <section className="office3d" tabIndex={0} aria-label="3D office. Focus this area and use WASD or arrow keys to move the CEO."
      onBlur={() => keys.current.clear()}
      onKeyDown={(event) => {
        const key = event.key.toLowerCase();
        if (event.target !== event.currentTarget || !['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key) ||
          event.metaKey || event.ctrlKey || event.altKey) return;
        event.preventDefault();
        keys.current.add(key);
      }}
      onKeyUp={(event) => keys.current.delete(event.key.toLowerCase())}
      onPointerDown={(event) => {
        if (event.target instanceof HTMLCanvasElement) event.currentTarget.focus();
      }}
    >
      <Canvas
        orthographic camera={{ position: [12, 16, 17] }}
        dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'low-power' }}
        frameloop="demand"
      >
        <FitOfficeCamera />
        <OfficeAnimationClock paused={fullscreen || hidden || windowHidden} />
        <RecoverContext onLost={onContextLost} />
        <ambientLight intensity={1.65} />
        <directionalLight position={[-5, 9, 4]} intensity={2.2} />
        <Box at={[0, -0.16, 0.9]} size={[14, 0.32, 12.8]} color="#b8c8bb" />
        <Box at={[0, 0.95, -5.43]} size={[14, 1.9, 0.18]} color="#7fa29d" />
        <Box at={[-6.9, 0.95, 0.9]} size={[0.19, 1.9, 12.8]} color="#7fa29d" />
        <Box at={[0, 0.018, 3.9]} size={[7.2, 0.036, 2.6]} color="#819db4" />
        <Box at={[0, 0.8, 3.04]} size={[5.8, 0.12, 0.78]} color="#cfa476" />
        <Box at={[-2.4, 0.39, 3.04]} size={[0.25, 0.78, 0.58]} color="#697c82" />
        <Box at={[2.4, 0.39, 3.04]} size={[0.25, 0.78, 0.58]} color="#697c82" />
        {workstations.map((at) => <Desk key={at.join(',')} at={at} />)}
        {employees.map((employee, index) => (
          <EmployeeAvatar key={employee.id} employee={employee} index={index} keys={keys} positions={positions}
            inHandoff={conversation.participants.includes(employee.id)} />
        ))}
        <EmployeeAvatar index={-1} keys={keys} positions={positions} />
      </Canvas>
      <div className="office3d-employee">
        <strong>{selected?.name ?? 'CEO'}</strong>
        <span>{selected?.action || 'Click an employee to open their workspace'}</span>
        <span>WASD or arrow keys · Move CEO</span>
        <button type="button" className="office3d-control office3d-dashboard"
          aria-expanded={transcriptOpen} onClick={() => setTranscriptOpen((open) => !open)}>
          Conversations
        </button>
        {commandCenterId && (
          <button type="button" className="office3d-control office3d-dashboard"
            onClick={() => useStore.getState().select(commandCenterId)}>
            Command Center
          </button>
        )}
      </div>
      {transcriptOpen && (
        <OfficeTranscript revision={conversation.revision} speakerPosition={speakerPosition} onClose={() => setTranscriptOpen(false)} />
      )}
    </section>
  );
}
