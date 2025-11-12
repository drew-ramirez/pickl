import { json } from '@sveltejs/kit';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { RequestHandler } from './$types';

const parserRoot = path.resolve(process.cwd(), '..', 'lol-screenshot-parser');
const parserEntry = path.join(parserRoot, 'app.py');
const pythonBin = process.env.PICKL_PYTHON ?? 'python';
const SAFE_TEXT_MAX = 80;

const sanitizeText = (value: unknown) => {
	if (typeof value !== 'string') return '';
	return value
		.replace(/[\u0000-\u001F\u007F]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, SAFE_TEXT_MAX);
};

const normalizeRoster = (roster: unknown) => {
	if (!Array.isArray(roster)) return [];
	return roster
		.map((entry) => {
			if (typeof entry !== 'object' || entry === null) return null;
			const record = entry as Record<string, unknown>;
			const team = sanitizeText(record.team ?? '');
			const summoner = sanitizeText(record.summoner ?? '');
			const champion = sanitizeText(record.champion ?? '');
			if (!team || !summoner || !champion) return null;
			return { team, summoner, champion };
		})
		.filter(Boolean) as Array<{ team: string; summoner: string; champion: string }>;
};

const runProcess = (args: string[]) => {
	return new Promise<void>((resolve, reject) => {
		const proc = spawn(pythonBin, args, {
			cwd: parserRoot,
			stdio: 'inherit'
		});
		proc.on('error', (error) => reject(error));
		proc.on('exit', (code) => {
			if (code === 0) {
				resolve();
			} else {
				reject(new Error(`python exited with code ${code ?? 'unknown'}`));
			}
		});
	});
};

export const POST: RequestHandler = async ({ request }) => {
	const formData = await request.formData();
	const configPayload = formData.get('config');
	const files = formData.getAll('images[]').filter((item): item is File => item instanceof File);

	if (typeof configPayload !== 'string') {
		return json({ error: 'Missing config payload' }, { status: 400 });
	}

	if (!files.length) {
		return json({ error: 'No screenshots uploaded' }, { status: 400 });
	}

	let configJson: any;
	try {
		configJson = JSON.parse(configPayload);
	} catch (error) {
		return json({ error: 'Config payload is not valid JSON' }, { status: 400 });
	}

	const sanitizedConfig = {
		team1_side: sanitizeText(configJson.team1_side) || 'Blue Side',
		blue_bans: Array.isArray(configJson.blue_bans)
			? configJson.blue_bans.map((ban: unknown) => sanitizeText(ban)).filter(Boolean)
			: [],
		red_bans: Array.isArray(configJson.red_bans)
			? configJson.red_bans.map((ban: unknown) => sanitizeText(ban)).filter(Boolean)
			: [],
		roster: normalizeRoster(configJson.roster)
	};

	if (!sanitizedConfig.roster.length) {
		return json({ error: 'Config roster is empty after sanitization' }, { status: 400 });
	}

	if (!sanitizedConfig.blue_bans.length) sanitizedConfig.blue_bans = [];
	if (!sanitizedConfig.red_bans.length) sanitizedConfig.red_bans = [];

	const tmpRoot = await mkdtemp(path.join(tmpdir(), 'lol-parser-'));
	const imagesDir = path.join(tmpRoot, 'images');
	const configPath = path.join(tmpRoot, 'config.json');
	const outPath = path.join(tmpRoot, 'out.json');

	try {
		await mkdir(imagesDir, { recursive: true });

		await Promise.all(
			files.map(async (file, index) => {
				const buffer = Buffer.from(await file.arrayBuffer());
				const ext = path.extname(file.name) || '.png';
				const filename = `${String(index).padStart(2, '0')}${ext}`;
				await writeFile(path.join(imagesDir, filename), buffer);
			})
		);

		await writeFile(configPath, JSON.stringify(sanitizedConfig, null, 2), 'utf-8');

		const args = [
			parserEntry,
			'--images',
			imagesDir,
			'--config',
			configPath,
			'--out',
			outPath,
			'--nameorder'
		];

		if (formData.get('debug') === 'true') {
			args.push('--debug');
			const debugDir = formData.get('debugDir');
			if (typeof debugDir === 'string' && debugDir.trim().length) {
				args.push('--debug-dir', debugDir.trim());
			}
			if (formData.get('dumpCrops') === 'true') {
				args.push('--dump-crops');
			}
			if (formData.get('ocrBoxes') === 'true') {
				args.push('--ocr-boxes');
			}
		}

		await runProcess(args);
		const output = await readFile(outPath, 'utf-8');
		return json(JSON.parse(output));
	} catch (error) {
		console.error('[parser] run failed', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Unknown error' },
			{ status: 500 }
		);
	} finally {
		await rm(tmpRoot, { recursive: true, force: true }).catch(() => {
			// ignore cleanup errors
		});
	}
};
