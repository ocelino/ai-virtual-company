import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '@/store/store';

type Line = Awaited<ReturnType<Window['cth']['hiveMessages']>>[number];

export function OfficeTranscript({ revision, speakerPosition, onClose }: {
  revision: number;
  speakerPosition: (id: string) => [number, number, number];
  onClose: () => void;
}) {
  const agents = useStore((state) => state.agents);
  const [lines, setLines] = useState<Line[]>([]);
  const [failed, setFailed] = useState(false);
  const audio = useRef<AudioContext>();
  const active = useRef<AudioBufferSourceNode>();
  const request = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [liveAudio, setLiveAudio] = useState(false);
  const spoken = useRef(new Set<string>());

  const stopPlayback = useCallback(() => {
    request.current++;
    active.current?.stop();
    active.current = undefined;
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    let active = true;
    window.cth.hiveMessages({ limit: 40 }).then((messages) => {
      if (!active) return;
      setFailed(false);
      setLines([...new Map(messages.map((line) => [line.id, line])).values()]
        .sort((a, b) => a.created_at.localeCompare(b.created_at)));
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [revision]);

  function name(id: string) {
    return id === 'human' ? 'CEO' : agents.find((agent) => agent.id === id)?.name ?? id;
  }

  const play = useCallback(async (line: Line) => {
    stopPlayback();
    spoken.current.add(line.id);
    const generation = request.current;
    const text = [line.subject, line.body].filter(Boolean).join('. ').slice(0, 2400);
    const rate = 155 + (line.from.length % 5) * 12;
    setPlaying(true);
    try {
      audio.current ??= new AudioContext();
      const context = audio.current;
      await context.resume();
      const bytes = await window.cth.renderOfficeSpeech(text, rate);
      if (generation !== request.current) return;
      if (bytes?.length) {
        const buffer = await context.decodeAudioData(Uint8Array.from(bytes).buffer);
        if (generation !== request.current) return;
        const source = context.createBufferSource();
        const [positionX, positionY, positionZ] = speakerPosition(line.from);
        const panner = new PannerNode(context, {
          panningModel: 'HRTF', refDistance: 3, rolloffFactor: 0.45,
          positionX, positionY, positionZ
        });
        source.buffer = buffer;
        source.connect(panner).connect(context.destination);
        source.onended = () => {
          source.disconnect();
          panner.disconnect();
          if (generation === request.current) {
            active.current = undefined;
            setPlaying(false);
          }
        };
        source.start();
        active.current = source;
        return;
      }
    } catch {
      // Browser speech remains available if native generation or Web Audio fails.
    }
    if (generation !== request.current) return;
    if (window.speechSynthesis) {
      const speech = new SpeechSynthesisUtterance(text);
      speech.rate = rate / 180;
      const done = () => { if (generation === request.current) setPlaying(false); };
      speech.onend = done;
      speech.onerror = done;
      window.speechSynthesis.speak(speech);
    } else {
      setPlaying(false);
    }
  }, [speakerPosition, stopPlayback]);

  useEffect(() => {
    if (!liveAudio || playing) return;
    const line = lines.find((entry) => !spoken.current.has(entry.id) && (entry.subject || entry.body));
    if (line) void play(line);
  }, [lines, liveAudio, play, playing]);

  function toggleLiveAudio() {
    if (liveAudio) {
      setLiveAudio(false);
      return;
    }
    spoken.current = new Set(lines.map((line) => line.id));
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => {});
    } catch {
      // Manual speech playback is still available through browser synthesis.
    }
    setLiveAudio(true);
  }

  useEffect(() => () => {
    stopPlayback();
    void audio.current?.close();
    audio.current = undefined;
  }, [stopPlayback]);

  return (
    <aside aria-label="Conversation transcript" className="office3d-transcript">
      <header>
        <strong>Conversation transcript</strong>
        {playing && <button type="button" className="office3d-control" onClick={() => {
          setLiveAudio(false);
          stopPlayback();
          setPlaying(false);
        }}>Stop audio</button>}
        <button type="button" className="office3d-control" onClick={onClose}>Close</button>
      </header>
      <button type="button" className="office3d-control" aria-pressed={liveAudio} onClick={toggleLiveAudio}>
        {liveAudio ? 'Mute new messages' : 'Speak new messages'}
      </button>
      {failed && <p role="status">Could not load the transcript.</p>}
      {!failed && !lines.length && <p>No routed messages yet.</p>}
      <ol>
        {lines.map((line) => (
          <li key={line.id}>
            <strong>{name(line.from)} → {name(line.to)}</strong>
            {line.subject && <div>{line.subject}</div>}
            {line.body && <p>{line.body}</p>}
            {(line.subject || line.body) && (
              <button type="button" className="office3d-control" onClick={() => play(line)}>Play message</button>
            )}
          </li>
        ))}
      </ol>
    </aside>
  );
}
