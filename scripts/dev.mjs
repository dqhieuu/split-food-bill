import { spawn } from 'node:child_process';

// Firebase owns startup and child command lifetime for the local Auth emulator.
const emulatorOnly = process.argv.includes('--emulators-only');
const args = [emulatorOnly ? 'emulators:start' : 'emulators:exec', '--project', 'demo-split-food-bill'];
if (!emulatorOnly) args.push('node scripts/serve-local.mjs');
const child = spawn(process.execPath, ['node_modules/firebase-tools/lib/bin/firebase.js', ...args], {
	stdio: 'inherit',
	env: {
		...process.env,
		FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
		GCLOUD_PROJECT: 'demo-split-food-bill'
	}
});
process.on('SIGINT', () => {});
process.on('SIGTERM', () => {
	if (process.platform !== 'win32') child.kill('SIGTERM');
});
child.on('error', (error) => {
	console.error(error.message);
	process.exitCode = 1;
});
child.on('exit', (code) => {
	process.exitCode = code || 0;
});
