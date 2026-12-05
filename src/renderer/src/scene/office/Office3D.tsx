import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { OrthographicCamera } from 'three';
import { useTranslation } from 'react-i18next';
import { labelKeyByStatus } from '@/components/PixelBadge';
import { agentSliceHook } from '@/store/agentSlices';
import { selectedAgent, useStore } from '@/store/store';
import { useTaskLedger } from '@/store/taskLedger';
import { OfficeTranscript } from './OfficeTranscript';
import { Office3DAvatar, type OfficeMotion, type Point3D } from './Office3DAvatar';
import { Office3DStage } from './Office3DStage';
import {
  CEO_ENTRANCE, DESK_POSITIONS, employeeEntry, isOfficeWalkable, meetingPosition, stationPosition,
} from './office3dLayout';

const useEmployees = agentSliceHook(['name', 'description', 'status', 'currentStation', 'sleeping', 'exit', 'isGod'] as const);
type Employee = ReturnType<typeof useEmployees>[number];
const CEO_ID = 'human';
const CAMERA_POSITION: Point3D = [12, 16, 17];
const DIRECTION_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
const STATUS_COLORS: Record<Employee['status'], string> = {
  idle: '#a4b6c0', working: '#74dfa5', thinking: '#7fbcf3', waiting: '#eac782',
  blocked: '#f9877b', success: '#a3e3a1', ghost: '#a497c6', compacting: '#acb4fc',
  looping: '#f9877b', typing: '#91ceea', sleeping: '#b8c0d0',
};

interface ConversationActivity {
  revision: number;
  speaker: string | null;
  participants: string[];
}

function employeePose(employee: Employee, index: number, conversation: ConversationActivity) {
  const desk = DESK_POSITIONS[index];
  const offline = Boolean(employee.sleeping || employee.exit);
  const station = employee.currentStation ?? 'desk';
  const active = !offline && (employee.status === 'working' || employee.status === 'thinking');
  const seat = Boolean(desk) && (offline || station === 'desk' || station === 'terminal');
  const status = employee.sleeping ? 'sleeping' : employee.exit ? 'ghost' : employee.status;
  const statusColor = STATUS_COLORS[status];
  const participant = conversation.participants.indexOf(employee.id);
  if (!offline && participant >= 0 && participant < DESK_POSITIONS.length) {
    return { destination: meetingPosition(participant), facing: participant % 2 ? Math.PI : 0, talking: conversation.speaker === employee.id, statusColor };
  }
  if (offline || station === 'desk' || station === 'terminal') {
    return {
      destination: desk ?? employeeEntry(index), facing: 0, seat,
      typing: active && employee.status === 'working', engaged: active && !seat, statusColor,
    };
  }
  const facing = station === 'web' || station === 'mcp' ? -Math.PI / 2 : 0;
  return { destination: stationPosition(station, index), facing, engaged: active, statusColor };
}

/** Demand rendering stays asleep until an avatar, input or layout change wakes it.
 * All callers share the next frame and animations request at most 30 Hz. */
function OfficeAnimationClock({ paused, motion }: { paused: boolean; motion: MutableRefObject<OfficeMotion> }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const scene = motion.current;
    if (paused) return;
    let timer: number | undefined;
    scene.wake = () => {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        invalidate();
      }, 1000 / 30);
    };
    scene.wake();
    return () => {
      scene.wake = () => {};
      window.clearTimeout(timer);
    };
  }, [invalidate, motion, paused]);

  return null;
}

function FitOfficeCamera({ zoom }: { zoom: number }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const { width, height } = useThree((state) => state.size);

  useEffect(() => {
    if (!(camera instanceof OrthographicCamera) || !width || !height) return;
    camera.zoom = Math.min(width / 21, height / 16.4) * zoom;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, width, height, zoom, invalidate]);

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

function OfficeDashboard({ employees, panel, onPanel, onTasks }: {
  employees: Employee[];
  panel: 'team' | 'conversations' | null;
  onPanel: (value: 'team' | 'conversations' | null) => void;
  onTasks: () => void;
}) {
  const { t } = useTranslation();
  const selected = useStore(selectedAgent);
  const { tasks } = useTaskLedger();
  const inProgress = tasks?.filter((task) => task.status === 'doing').length ?? 0;
  const active = employees.filter((employee) => !employee.sleeping && !employee.exit &&
    (employee.status === 'working' || employee.status === 'thinking')).length;

  function getStatus(employee: Employee): Employee['status'] {
    return employee.sleeping ? 'sleeping' : employee.exit ? 'ghost' : employee.status;
  }
  return (
    <div className="office3d-dashboard">
      <div className="office3d-dashboard-summary">
        <div className="office3d-dashboard-info">
          <span className="office3d-indicator" style={{ background: selected ? STATUS_COLORS[getStatus(selected)] : '#d8b66a' }} />
          <strong>{selected?.name ?? t('office3d.ceo', 'CEO')}</strong>
        </div>
        <span className="office3d-dashboard-activity">
          {selected?.action || t('office3d.overview', '{{busy}} of {{total}} active · {{doing}} tasks in progress', {
            busy: active, total: employees.length, doing: inProgress,
          })}
        </span>
      </div>
      <nav aria-label={t('office3d.controls', 'Office controls')}>
        <button type="button" className="office3d-control" aria-expanded={panel === 'team'} aria-controls={panel === 'team' ? 'office3d-team' : undefined}
          onClick={() => onPanel(panel === 'team' ? null : 'team')}>
          {t('office3d.team', 'Team')}
        </button>
        <button type="button" className="office3d-control" disabled={!employees.some((employee) => employee.isGod)} onClick={onTasks}>
          {t('office3d.tasks', 'Task board')}
        </button>
        <button type="button" className="office3d-control" aria-expanded={panel === 'conversations'}
          onClick={() => onPanel(panel === 'conversations' ? null : 'conversations')}>
          {t('office3d.conversations', 'Conversations')}
        </button>
      </nav>
      {panel === 'team' && (
        <section className="office3d-team" id="office3d-team" aria-label={t('office3d.team', 'Team')}>
          <ul>
            {employees.map((employee) => {
              const status = getStatus(employee);
              return (
                <li key={employee.id}>
                  <button type="button" aria-current={selected?.id === employee.id || undefined}
                    onClick={() => useStore.getState().select(employee.id)}>
                    <span className="office3d-indicator" style={{ background: STATUS_COLORS[status] }} />
                    <span><strong>{employee.name}</strong><small>{employee.description}</small></span>
                    <span className="office3d-team-status">{t(labelKeyByStatus[status])}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="office3d-control" onClick={() => useStore.getState().setAddAgentOpen(true)}>
            {t('office3d.hire', 'Hire agent')}
          </button>
        </section>
      )}
    </div>
  );
}

export function Office3D({ onContextLost }: { onContextLost: () => void }) {
  const { t } = useTranslation();
  const employees = useEmployees();
  const selectedId = useStore((state) => state.selectedId);
  const fullscreen = useStore((state) => Boolean(state.fullscreenAgentId) || state.ideOpen);
  const [hidden, setHidden] = useState(document.hidden);
  const [windowHidden, setWindowHidden] = useState(false);
  const [focused, setFocused] = useState(document.hasFocus());
  const [zoom, setZoom] = useState(1);
  const motion = useRef<OfficeMotion>({ keys: new Set(), actorPositions: new Map(), destination: null, wake: () => {} });
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [panel, setPanel] = useState<'team' | 'conversations' | null>(null);
  const [conversation, setConversation] = useState<ConversationActivity>({ revision: 0, speaker: null, participants: [] });
  const paused = fullscreen || hidden || windowHidden || !focused;

  const speakerPosition = useCallback((id: string): Point3D => {
    const speaker = motion.current.actorPositions.get(id);
    const ceo = motion.current.actorPositions.get(CEO_ID);
    if (!speaker || !ceo) return [0, 0, -1];
    const x = speaker.x - ceo.x;
    const z = speaker.z - ceo.z;
    // Align stereo left/right with the projected office.
    const length = Math.hypot(CAMERA_POSITION[0], CAMERA_POSITION[2]);
    return [
      (x * CAMERA_POSITION[2] - z * CAMERA_POSITION[0]) / length,
      0,
      (x * CAMERA_POSITION[0] + z * CAMERA_POSITION[2]) / length - 0.2,
    ];
  }, []);

  const walkTo = useCallback((x: number, z: number) => {
    const target = { x, z };
    if (!isOfficeWalkable(target)) return;
    motion.current.destination = target;
    motion.current.wake();
  }, []);

  const showTasks = useCallback(() => {
    const store = useStore.getState();
    const orchestrator = store.agents.find((agent) => agent.isGod);
    if (!orchestrator) return;
    store.select(orchestrator.id);
    store.requestCommandCenterTab('tasks');
  }, []);

  useEffect(() => {
    let timeout: number | undefined;
    const off = window.cth?.onHiveMessage?.((event) => {
      window.clearTimeout(timeout);
      setConversation((previous) => ({
        revision: previous.revision + 1,
        speaker: event.from,
        participants: [...new Set([event.from, ...event.targets])],
      }));
      timeout = window.setTimeout(() => {
        setConversation((previous) => ({ ...previous, speaker: null, participants: [] }));
      }, 8500);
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
      if (visibility.hidden) motion.current.keys.clear();
      setWindowHidden(visibility.hidden);
    });
    void window.cth?.getWindowVisibility?.().then((visibility) => {
      if (active && !receivedEvent) setWindowHidden(visibility?.hidden === true);
    }).catch(() => {});
    const onVisibility = () => {
      if (document.hidden) motion.current.keys.clear();
      setHidden(document.hidden);
    };
    const onFocus = () => setFocused(true);
    const onBlur = () => {
      motion.current.keys.clear();
      setFocused(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      active = false;
      off?.();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  return (
    <section className="office3d" tabIndex={0} aria-label={t('office3d.label', '3D office')}
      aria-describedby="office3d-movement"
      onBlur={() => motion.current.keys.clear()}
      onKeyDown={(event) => {
        const key = event.key.toLowerCase();
        if (event.target !== event.currentTarget || !DIRECTION_KEYS.has(key) ||
          event.metaKey || event.ctrlKey || event.altKey) return;
        event.preventDefault();
        motion.current.keys.add(key);
        motion.current.wake();
      }}
      onKeyUp={(event) => motion.current.keys.delete(event.key.toLowerCase())}
      onPointerDown={(event) => {
        if (event.target instanceof HTMLCanvasElement) event.currentTarget.focus();
      }}
    >
      <Canvas orthographic camera={{ position: CAMERA_POSITION }}
        dpr={[1, 1.4]} gl={{ antialias: true, powerPreference: 'low-power' }}
        frameloop={paused ? 'never' : 'demand'}
      >
        <FitOfficeCamera zoom={zoom} />
        <OfficeAnimationClock paused={paused} motion={motion} />
        <RecoverContext onLost={onContextLost} />
        <hemisphereLight color="#e6f0ff" groundColor="#b29a88" intensity={1.37} />
        <directionalLight position={[-4, 8, 6]} color="#fff2da" intensity={1.95} />
        <Office3DStage onFloorClick={walkTo} onTaskBoardClick={showTasks} />
        {employees.map((employee, index) => {
          const pose = employeePose(employee, index, conversation);
          return (
            <Office3DAvatar key={employee.id} id={employee.id} start={employeeEntry(index)} {...pose}
              talking={pose.talking || speaking === employee.id} selected={employee.id === selectedId}
              motion={motion} onSelect={() => useStore.getState().select(employee.id)} />
          );
        })}
        <Office3DAvatar id={CEO_ID} start={CEO_ENTRANCE} facing={Math.PI} selected={!selectedId}
          talking={speaking === CEO_ID} statusColor="#eabc62" motion={motion} />
      </Canvas>
      <OfficeDashboard employees={employees} panel={panel} onPanel={setPanel} onTasks={showTasks} />
      <div className="office3d-navigation">
        <span id="office3d-movement">{t('office3d.move', 'Click the floor or use WASD / arrow keys to walk')}</span>
        <div aria-label={t('office3d.zoom', 'Camera zoom')} role="group">
          <button type="button" className="office3d-control" aria-label={t('office3d.zoomOut', 'Zoom out')}
            disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.25))}>−</button>
          <button type="button" className="office3d-control" aria-label={t('office3d.resetZoom', 'Reset zoom')}
            disabled={zoom === 1} onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="office3d-control" aria-label={t('office3d.zoomIn', 'Zoom in')}
            disabled={zoom >= 1.75} onClick={() => setZoom(Math.min(1.75, zoom + 0.25))}>+</button>
        </div>
      </div>
      {panel === 'conversations' && (
        <OfficeTranscript revision={conversation.revision} speakerPosition={speakerPosition} onSpeakerChange={setSpeaking} onClose={() => setPanel(null)} />
      )}
    </section>
  );
}
