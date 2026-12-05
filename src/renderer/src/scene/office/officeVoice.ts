const speechSettings = (speaker: string) => {
  let hash = 0;
  for (const character of speaker) hash = (Math.imul(31, hash) + character.charCodeAt(0)) >>> 0;
  return { rate: 155 + hash % 6 * 10, pitch: 0.85 + hash % 5 * 0.075 };
};

export function createOfficeVoice() {
  let context: AudioContext | undefined;
  let cancelPlayback: (() => void) | undefined;
  let generation = 0;

  function stop() {
    generation++;
    cancelPlayback?.();
    cancelPlayback = undefined;
  }

  async function prepare(): Promise<AudioContext | undefined> {
    try {
      const audio = context ??= new AudioContext();
      await audio.resume();
      return audio;
    } catch {
      return undefined;
    }
  }

  async function play(
    text: string,
    speaker: string,
    position: () => [number, number, number],
    onEnd: (available: boolean) => void,
    onStart?: () => void
  ) {
    stop();
    const playback = generation;
    const { rate, pitch } = speechSettings(speaker);
    function finish(available: boolean) {
      if (playback !== generation) return;
      cancelPlayback = undefined;
      onEnd(available);
    }

    try {
      const audio = await prepare();
      if (playback !== generation) return;
      const bytes = audio && await window.cth.renderOfficeSpeech(text, rate);
      if (playback !== generation) return;
      if (audio && bytes?.length) {
        const buffer = await audio.decodeAudioData(Uint8Array.from(bytes).buffer);
        if (playback !== generation) return;
        const source = audio.createBufferSource();
        const [positionX, positionY, positionZ] = position();
        const panner = new PannerNode(audio, {
          panningModel: 'HRTF', refDistance: 3, rolloffFactor: 0.45,
          positionX, positionY, positionZ
        });
        let positionTimer: number | undefined;
        const disconnect = () => {
          window.clearInterval(positionTimer);
          source.disconnect();
          panner.disconnect();
        };
        source.buffer = buffer;
        source.connect(panner).connect(audio.destination);
        source.onended = () => {
          disconnect();
          finish(true);
        };
        try {
          source.start();
        } catch (error) {
          disconnect();
          throw error;
        }
        positionTimer = window.setInterval(() => {
          const [x, y, z] = position();
          panner.positionX.setTargetAtTime(x, audio.currentTime, 0.05);
          panner.positionY.setTargetAtTime(y, audio.currentTime, 0.05);
          panner.positionZ.setTargetAtTime(z, audio.currentTime, 0.05);
        }, 100);
        cancelPlayback = () => {
          source.onended = null;
          source.stop();
          disconnect();
        };
        onStart?.();
        return;
      }
    } catch {
      // An installed local Web Speech voice can play the message if native synthesis fails.
    }

    if (playback !== generation) return;
    try {
      const synthesis = window.speechSynthesis;
      const localVoices = synthesis?.getVoices().filter((voice) => voice.localService);
      const localVoice = localVoices?.find((voice) => voice.default) ?? localVoices?.[0];
      if (synthesis && localVoice) {
        const speech = new SpeechSynthesisUtterance(text);
        speech.voice = localVoice;
        speech.rate = rate / 180;
        speech.pitch = pitch;
        speech.onstart = () => { if (playback === generation) onStart?.(); };
        speech.onend = () => finish(true);
        speech.onerror = () => finish(false);
        synthesis.speak(speech);
        cancelPlayback = () => {
          speech.onstart = null;
          speech.onend = null;
          speech.onerror = null;
          synthesis.cancel();
        };
        return;
      }
    } catch {
      // The system may have no installed text-to-speech service.
    }
    finish(false);
  }

  function dispose() {
    stop();
    void context?.close().catch(() => {});
    context = undefined;
  }

  return { play, prepare, stop, dispose };
}
