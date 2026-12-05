import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
let rendering = false;

export async function renderOfficeSpeech(text: unknown, rate: unknown): Promise<Uint8Array | null> {
  if (process.platform !== 'darwin' || rendering || typeof text !== 'string' || !text.trim()) return null;

  rendering = true;
  let directory: string | undefined;
  try {
    directory = await mkdtemp(join(tmpdir(), 'md-office-speech-'));
    const input = join(directory, 'message.txt');
    const output = join(directory, 'message.wav');
    const wordsPerMinute = typeof rate === 'number' && Number.isFinite(rate)
      ? Math.round(Math.max(140, Math.min(rate, 230)))
      : 180;
    await writeFile(input, text.slice(0, 2400).replace(/[\[\]]/g, ''), { mode: 0o600 });
    await run('/usr/bin/say', [
      '-f', input, '-o', output, '--data-format=LEI16@22050', '-r', String(wordsPerMinute)
    ], { timeout: 20000 });
    return await readFile(output);
  } catch {
    return null;
  } finally {
    try {
      if (directory) await rm(directory, { recursive: true, force: true });
    } finally {
      rendering = false;
    }
  }
}
