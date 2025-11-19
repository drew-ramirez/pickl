export type PickemComputationStatus = 'open' | 'processing' | 'processed';

export function normalizePickemStatus(
	status?: string | null
): PickemComputationStatus {
	if (status === 'processing') return 'processing';
	if (status === 'processed' || status === 'completed') return 'processed';
	return 'open';
}
