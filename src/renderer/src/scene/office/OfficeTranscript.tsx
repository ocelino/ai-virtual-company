import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@/store/store';
import { createOfficeVoice } from './officeVoice';

type Line = Awaited<ReturnType<Window['cth']['hiveMessages']>>[number];
const MESSAGE_LIMIT = 40;

export function OfficeTranscript({ revision, speakerPosition, onSpeakerChange, onClose }: {
  revision: number;
  speakerPosition: (id: string) => [number, number, number];
  onSpeakerChange: (speaker: string | null) => void;
  onClose: () => void;
}) {
  const agents = useStore((state) => state.agents);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [conversation, setConversation] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const [liveAudio, setLiveAudio] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const queuedIds = useRef(new Set<string>());
  const voice = useMemo(createOfficeVoice, []);

  useEffect(() => {
    let current = true;
    window.cth.hiveMessages({ limit: MESSAGE_LIMIT }).then((messages) => {
      if (!current) return;
      setLines([...new Map(messages.map((line) => [line.id, line])).values()]
        .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))));
      setStatus('ready');
    }).catch(() => { if (current) setStatus('failed'); });
    return () => { current = false; };
  }, [revision]);

  useEffect(() => {
    if (!liveAudio) return;
    const off = window.cth.onHiveMessage((event) => {
      const queue = queuedIds.current;
      queue.add(event.id);
      if (queue.size > MESSAGE_LIMIT) {
        const oldest = queue.values().next().value;
        if (oldest !== undefined) queue.delete(oldest);
      }
    });
    return () => {
      off();
      queuedIds.current.clear();
    };
  }, [liveAudio]);

  useEffect(() => () => {
    voice.dispose();
    onSpeakerChange(null);
  }, [onSpeakerChange, voice]);

  function name(id: string) {
    if (id === 'human') return 'CEO';
    if (id === 'broadcast') return 'Office';
    return agents.find((agent) => agent.id === id)?.name ?? id;
  }

  const play = useCallback((line: Line) => {
    queuedIds.current.delete(line.id);
    onSpeakerChange(null);
    setAudioFailed(false);
    setPlaying(line.id);
    const text = [line.subject, line.body].filter(Boolean).join('. ').slice(0, 2400);
    void voice.play(text, line.from, () => speakerPosition(line.from), (available) => {
      onSpeakerChange(null);
      setAudioFailed(!available);
      if (!available) setLiveAudio(false);
      setPlaying(null);
    }, () => onSpeakerChange(line.from));
  }, [onSpeakerChange, speakerPosition, voice]);

  const conversations = new Map<string, Line>();
  for (const line of lines) {
    if (line.conversation) conversations.set(line.conversation, line);
  }
  const selectedConversation = conversations.has(conversation) ? conversation : '';
  const visibleLines = selectedConversation ? lines.filter((line) => line.conversation === selectedConversation) : lines;

  useEffect(() => {
    if (!liveAudio || playing) return;
    const line = visibleLines.find((entry) => queuedIds.current.has(entry.id) && (entry.subject || entry.body));
    if (line) play(line);
  }, [liveAudio, play, playing, visibleLines]);

  function stopAudio() {
    setLiveAudio(false);
    voice.stop();
    onSpeakerChange(null);
    setPlaying(null);
  }

  function toggleLiveAudio() {
    if (liveAudio) {
      stopAudio();
      return;
    }
    setAudioFailed(false);
    void voice.prepare();
    setLiveAudio(true);
  }

  return (
    <aside aria-label="Conversation transcript" className="office3d-transcript">
      <header>
        <strong>Conversation transcript</strong>
        {playing && <button type="button" className="office3d-control" onClick={stopAudio}>Stop audio</button>}
        <button type="button" className="office3d-control" onClick={() => { voice.stop(); onClose(); }}>Close</button>
      </header>
      <button type="button" className="office3d-control" aria-pressed={liveAudio} onClick={toggleLiveAudio}>
        {liveAudio ? 'Mute new messages' : 'Speak new messages'}
      </button>
      {conversations.size > 1 && (
        <select aria-label="Filter by conversation" className="office3d-control" value={selectedConversation}
          onChange={(event) => {
            queuedIds.current.clear();
            voice.stop();
            onSpeakerChange(null);
            setPlaying(null);
            setConversation(event.target.value);
          }}>
          <option value="">All conversations</option>
          {[...conversations.values()].reverse().map((line) => (
            <option key={line.conversation} value={line.conversation}>
              {line.subject || `${name(line.from)} → ${name(line.to)}`}
            </option>
          ))}
        </select>
      )}
      {audioFailed && <p role="status">Local speech playback is unavailable.</p>}
      {status === 'loading' && <p role="status">Loading conversations…</p>}
      {status === 'failed' && <p role="status">Could not load the transcript.</p>}
      {status === 'ready' && !visibleLines.length && <p>No routed messages yet.</p>}
      <ol>
        {visibleLines.map((line) => (
          <li key={line.id}>
            <strong>{name(line.from)} → {name(line.to)}</strong>
            {line.subject && <div>{line.subject}</div>}
            {line.body && <p>{line.body}</p>}
            {(line.subject || line.body) && (
              <button type="button" className="office3d-control" disabled={playing === line.id} onClick={() => play(line)}>
                {playing === line.id ? 'Playing message…' : 'Play message'}
              </button>
            )}
          </li>
        ))}
      </ol>
    </aside>
  );
}
