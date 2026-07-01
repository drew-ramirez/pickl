import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const require = createRequire(import.meta.url);
const nftRoot = path.dirname(require.resolve('@vercel/nft/package.json'));
const nftTrace = require(path.join(nftRoot, 'out', 'node-file-trace.js'));

if (process.platform === 'win32') {
	const nodeFileTrace = nftTrace.nodeFileTrace;
	const symlinkSync = fs.symlinkSync.bind(fs);

	fs.symlinkSync = (target, linkPath, type) => {
		try {
			return symlinkSync(target, linkPath, type);
		} catch (error) {
			if (!(error instanceof Error) || !('code' in error) || error.code !== 'EPERM') {
				throw error;
			}

			const resolvedTarget = path.isAbsolute(String(target))
				? String(target)
				: path.resolve(path.dirname(String(linkPath)), String(target));
			const stats = fs.statSync(resolvedTarget);

			if (stats.isDirectory()) {
				try {
					return symlinkSync(resolvedTarget, linkPath, 'junction');
				} catch {
					fs.cpSync(resolvedTarget, linkPath, { recursive: true, force: true });
					return;
				}
			}

			fs.copyFileSync(resolvedTarget, linkPath);
		}
	};

	const translateTrace = (trace, fromBase, toBase) => {
		const translatePath = (relativePath) =>
			path.relative(toBase, path.resolve(fromBase, relativePath));
		const reasons = new Map();

		for (const [relativePath, reason] of trace.reasons) {
			reasons.set(translatePath(relativePath), {
				...reason,
				parents: new Set([...reason.parents].map(translatePath))
			});
		}

		return {
			...trace,
			fileList: new Set([...trace.fileList].map(translatePath)),
			esmFileList: new Set([...trace.esmFileList].map(translatePath)),
			reasons
		};
	};

	nftTrace.nodeFileTrace = async (files, options = {}) => {
		const adapterBase = path.resolve(options.base ?? process.cwd());
		const projectBase = process.cwd();
		const tracingDriveRoot = /^[A-Za-z]:[\\/]?$/.test(adapterBase);
		const filesStayInProject = files.every((file) => path.resolve(file).startsWith(projectBase));

		if (!tracingDriveRoot || !filesStayInProject) {
			return nodeFileTrace(files, options);
		}

		const trace = await nodeFileTrace(files, { ...options, base: projectBase });
		return translateTrace(trace, projectBase, adapterBase);
	};
}

const { default: adapter } = await import('@sveltejs/adapter-vercel');

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://svelte.dev/docs/kit/integrations
	// for more information about preprocessors
	preprocess: vitePreprocess(),
	kit: { adapter: adapter({ runtime: 'nodejs22.x' }) }
};

export default config;
