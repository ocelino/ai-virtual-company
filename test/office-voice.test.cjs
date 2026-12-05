'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Writable } = require('node:stream');
const test = require('node:test');
const loadTs = require('./load-ts.cjs');

const { renderOfficeSpeech } = loadTs('src/main/officeSpeech.ts');
const { createOfficeVoice } = loadTs('src/renderer/src/scene/office/officeVoice.ts');

test('native voice synthesizes redacted stdin in a private directory and cleans up', async (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { ...descriptor, value: 'darwin' });
  t.after(() => Object.defineProperty(process, 'platform', descriptor));

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'test-office-voice-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  t.mock.method(os, 'tmpdir', () => root);

  const wav = Buffer.from('fixture wav');
  let spoken = '';
  let command;
  let files;
  let observedMode;
  t.mock.method(childProcess, 'execFile', (exe, args, _options, done) => {
    command = [exe, ...args];
    const output = args[args.indexOf('-o') + 1];
    const directory = path.dirname(output);
    const stdin = new Writable({
      write(chunk, _encoding, callback) {
        spoken += chunk.toString();
        callback();
      }
    });
    stdin.on('finish', () => {
      void (async () => {
        files = await fs.readdir(directory);
        observedMode = (await fs.stat(directory)).mode & 0o777;
        await fs.writeFile(output, wav);
      })().then(() => done(null), done);
    });
    return { stdin };
  });

  const secret = 'fixture-local-access-token';
  const first = renderOfficeSpeech(`Check [[command]] token=${secret}`, 900);
  assert.equal(await renderOfficeSpeech('simultaneous message', 180), null);
  assert.deepEqual(await first, wav);
  assert.deepEqual(command.slice(0, 3), ['/usr/bin/say', '-f', '-']);
  assert.ok(command.includes('--file-format=WAVE'));
  assert.equal(command.at(-1), '230');
  assert.equal(command.some((arg) => arg.includes('Check')), false);
  assert.equal(spoken, 'Check command token=redacted');
  assert.deepEqual(files, []);
  if (descriptor.value !== 'win32') assert.equal(observedMode, 0o700);
  assert.deepEqual(await fs.readdir(root), []);
});

function voiceEnvironment(t, voices, renderOfficeSpeech = async () => null) {
  const globals = {
    AudioContext: class {
      async resume() {}
      async close() {}
    },
    SpeechSynthesisUtterance: class {
      constructor(text) { this.text = text; }
    },
    window: { cth: { renderOfficeSpeech } }
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const spoken = [];
  globals.window.speechSynthesis = {
    getVoices: () => voices,
    speak: (utterance) => { spoken.push(utterance); },
    cancel: t.mock.fn()
  };
  return { spoken, synthesis: globals.window.speechSynthesis };
}

const position = () => [0, 0, -1];

test('browser fallback chooses an installed voice and cancels only its own playback', async (t) => {
  const remote = { localService: false, default: true };
  const local = { localService: true, default: false };
  const { spoken, synthesis } = voiceEnvironment(t, [remote, local]);
  const player = createOfficeVoice();
  const onEnd = t.mock.fn();

  player.stop();
  assert.equal(synthesis.cancel.mock.callCount(), 0);
  await player.play('Release status', 'designer', position, onEnd);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].voice, local);
  player.dispose();
  assert.equal(spoken[0].onend, null);
  assert.equal(synthesis.cancel.mock.callCount(), 1);
  assert.equal(onEnd.mock.callCount(), 0);
});

test('browser fallback leaves remotely synthesized voices unused', async (t) => {
  const { spoken } = voiceEnvironment(t, [{ localService: false, default: true }]);
  const player = createOfficeVoice();
  const onEnd = t.mock.fn();

  await player.play('Release status', 'designer', position, onEnd);
  assert.deepEqual(spoken, []);
  assert.deepEqual(onEnd.mock.calls[0]?.arguments, [false]);
  player.dispose();
});

test('canceling while native synthesis is in flight prevents later speech', async (t) => {
  let complete;
  let started;
  const rendering = new Promise((resolve) => { started = resolve; });
  const { spoken } = voiceEnvironment(t, [{ localService: true }], () => {
    started();
    return new Promise((resolve) => { complete = resolve; });
  });
  const player = createOfficeVoice();
  const onEnd = t.mock.fn();

  const playback = player.play('Release status', 'designer', position, onEnd);
  await rendering;
  player.stop();
  complete(null);
  await playback;
  assert.deepEqual(spoken, []);
  assert.equal(onEnd.mock.callCount(), 0);
  player.dispose();
});
