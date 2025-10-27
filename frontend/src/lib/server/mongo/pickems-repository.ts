import { env } from '$env/dynamic/private';
import type { Collection, Document, WithId } from 'mongodb';
import { getDatabase } from './client';
import type { PickEmTemplateDocument } from '$lib/types/pickems';

export interface PickEmTemplateMongoDocument extends Document, PickEmTemplateDocument {
	templateId?: string;
}

function getCollectionName(): string {
	return env.MONGODB_PICKEMS_COLLECTION || 'pickem_templates';
}


async function getPickemTemplatesCollection(): Promise<Collection<PickEmTemplateMongoDocument>> {
	const db = await getDatabase();
	return db.collection<PickEmTemplateMongoDocument>(getCollectionName());
}

export async function getPickEmTemplate(
	collectionId: string,
	tournamentId: string
): Promise<PickEmTemplateDocument | null> {
	const collection = await getPickemTemplatesCollection();
	const document = await collection.findOne({ collectionId, tournamentId });
	if (!document) return null;
	const { _id, ...rest } = document;
	return rest;
}

export async function upsertPickEmTemplate(
	template: PickEmTemplateDocument
): Promise<PickEmTemplateDocument> {
	const collection = await getPickemTemplatesCollection();
	const now = new Date();
	const { createdAt: _omitCreatedAt, ...templateWithoutCreatedAt } = template;

	const result = await collection.findOneAndUpdate(
		{
			collectionId: template.collectionId,
			tournamentId: template.tournamentId
		},
		{
			$set: {
				...templateWithoutCreatedAt,
				updatedAt: now
			},
			$setOnInsert: {
				createdAt: now
			}
		},
		{
			upsert: true,
			returnDocument: 'after'
		}
	);

	if (result?.value) {
		const { _id, ...rest } = result.value as WithId<PickEmTemplateMongoDocument>;
		return rest;
	}

	return {
		...template,
		createdAt: template.createdAt ?? now,
		updatedAt: now
	};
}
