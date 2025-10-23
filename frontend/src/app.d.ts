import type { SessionPayload } from '$lib/server/auth/session';
import type { UserPickems } from '$lib/types/pickems';

declare global {
	namespace App {
		interface Locals {
			session: SessionPayload | null;
		}

		interface PageData {
			user?: {
				id: string;
				username: string;
				globalName: string | null;
				avatar: string | null;
				email: string | null;
				collections: string[];
				discriminator: string | null;
				pickems?: UserPickems;
			} | null;
		}
	}
}

export {};
