import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { redactSecrets } from '../shared/redactSecrets';

let rendering = false;

export async function renderOfficeSpeech(text: unknown, rate: unknown): Promise<Uint8Array | null> {
  if (process.platform !== 'darwin' || rendering || typeof text !== 'string' || !text.trim()) return null;

  rendering = true;
  let directory: string | undefined;
  try {
    directory = await mkdtemp(join(tmpdir(), 'md-office-speech-'));
    const output = join(directory, 'message.wav');
    const wordsPerMinute = typeof rate === 'number' && Number.isFinite(rate)
      ? Math.round(Math.max(140, Math.min(rate, 230)))
      : 180;
    const message = redactSecrets(text).slice(0, 2400).replace(/[\[\]]/g, '');
    // Read from stdin so the plaintext stays out of process arguments and files.
    // Brackets are speech command syntax.
    await new Promise<void>((resolve, reject) => {
      let inputError: Error | undefined;
      const child = execFile('/usr/bin/say', [
        '-f', '-', '-o', output, '--file-format=WAVE', '--data-format=LEI16@22050', '-r', String(wordsPerMinute)
      ], { timeout: 20000 }, (error) => {
        const failure = error ?? inputError;
        if (failure) reject(failure);
        else resolve();
      });
      child.stdin?.on('error', (error) => { inputError = error; });
      child.stdin?.end(message, 'utf8');
    });
    return await readFile(output);
  } catch {
    return null;
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => {});
    rendering = false;
  }
}
