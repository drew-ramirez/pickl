import { runPickemComputation } from './computation-runner';

export type PickemComputationJob = {
	collectionId: string;
	tournamentId: string;
	requestedBy: string;
	requestedAt: string;
};

const pendingJobs: PickemComputationJob[] = [];
let isProcessing = false;

async function processQueue() {
	if (isProcessing) return;
	const next = pendingJobs.shift();
	if (!next) {
		isProcessing = false;
		return;
	}
	isProcessing = true;
	try {
		console.info(
			`[pickems] processing computation job for ${next.collectionId}/${next.tournamentId}`
		);
		await runPickemComputation(next);
	} catch (error) {
		console.error(
			`[pickems] computation failed for ${next.collectionId}/${next.tournamentId}`,
			error
		);
	} finally {
		isProcessing = false;
		if (pendingJobs.length) {
			void processQueue();
		}
	}
}

export async function enqueuePickemComputation(job: PickemComputationJob): Promise<void> {
	pendingJobs.push(job);
	console.info(
		`[pickems] queued computation for ${job.collectionId}/${job.tournamentId} requested by ${job.requestedBy}`
	);
	void processQueue();
}
