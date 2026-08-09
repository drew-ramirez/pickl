import { spawn } from 'node:child_process';
import path from 'node:path';

type ParserRunOptions = {
  imagesDir: string;
  configPath?: string;
  outPath: string;
  qualityPath?: string;
  debug?: boolean;
  debugDir?: string | null;
  dumpCrops?: boolean;
  ocrBoxes?: boolean;
  timeoutMs?: number;
};

const parserRoot = path.resolve(process.cwd(), '..', 'lol-screenshot-parser');
const parserEntry = path.join(parserRoot, 'app.py');
const pythonBin = process.env.PICKL_PYTHON ?? 'python';
const DEFAULT_TIMEOUT_MS = 1000 * 60 * 4;
const MAX_CAPTURE_CHARS = 4000;

function trimCapture(value: string): string {
  return value.length > MAX_CAPTURE_CHARS
    ? value.slice(-MAX_CAPTURE_CHARS)
    : value;
}

export const buildParserArgs = (options: ParserRunOptions): string[] => {
  const args = [
    parserEntry,
    '--images',
    options.imagesDir,
    '--out',
    options.outPath,
    '--nameorder',
  ];
  if (options.configPath?.trim()) {
    args.splice(3, 0, '--config', options.configPath.trim());
  }
  if (options.qualityPath) {
    args.push('--quality-report', options.qualityPath);
  }

  if (options.debug) {
    args.push('--debug');
    if (options.debugDir?.trim()) {
      args.push('--debug-dir', options.debugDir.trim());
    }
    if (options.dumpCrops) {
      args.push('--dump-crops');
    }
    if (options.ocrBoxes) {
      args.push('--ocr-boxes');
    }
  }

  return args;
};

export const runParserCli = (options: ParserRunOptions) =>
  new Promise<void>((resolve, reject) => {
    const args = buildParserArgs(options);
    const proc = spawn(pythonBin, args, {
      cwd: parserRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill('SIGTERM');
      reject(new Error('Parser timed out.'));
    }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    proc.stdout?.on('data', (chunk) => {
      stdout = trimCapture(stdout + String(chunk));
    });
    proc.stderr?.on('data', (chunk) => {
      stderr = trimCapture(stderr + String(chunk));
    });
    proc.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });
    proc.on('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (code === 0) {
        resolve();
        return;
      }
      const detail = stderr || stdout;
      reject(
        new Error(
          detail
            ? `Parser exited with code ${code}: ${detail}`
            : `Parser exited with code ${code}`,
        ),
      );
    });
  });
