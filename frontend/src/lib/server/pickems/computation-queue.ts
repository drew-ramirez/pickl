type PickemComputationJob = {
	collectionId: string;
	tournamentId: string;
	requestedBy: string;
	requestedAt: string;
};

// Simple in-memory queue placeholder until a real job runner is attached.
const pendingJobs: PickemComputationJob[] = [];

export async function enqueuePickemComputation(job: PickemComputationJob): Promise<void> {
	pendingJobs.push(job);
	console.info(
		`[pickems] queued computation for ${job.collectionId}/${job.tournamentId} requested by ${job.requestedBy}`
	);
}

export function drainPickemComputationQueue(): PickemComputationJob[] {
	return pendingJobs.splice(0, pendingJobs.length);
}
