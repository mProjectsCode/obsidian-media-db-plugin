import { expect, test } from 'bun:test';
import type { TFile } from 'obsidian';
import { TFolder } from 'obsidian';
import { MediaDbFileHelper } from 'packages/obsidian/src/utils/MediaDbFileHelper';
import type { MDBError } from 'packages/obsidian/src/utils/MDBError';

function createHelper(fileContent = '', frontmatter: Record<string, unknown> = {}): MediaDbFileHelper {
	return new MediaDbFileHelper({
		app: {
			metadataCache: {
				getFileCache: () => ({ frontmatter }),
			},
			vault: {
				read: async () => fileContent,
			},
		},
	} as never);
}

test('getMetaDataFromFileContent parses frontmatter and ignores body-only files', () => {
	const helper = createHelper();

	expect(helper.getMetaDataFromFileContent('---\ntitle: Arrival\nyear: 2016\nwatched: true\n---\nBody')).toEqual({
		title: 'Arrival',
		year: 2016,
		watched: true,
	});
	expect(helper.getMetaDataFromFileContent('Body only')).toEqual({});
});

test('attachTemplate merges template metadata behind existing metadata and appends template body', async () => {
	const helper = createHelper();

	const result = await helper.attachTemplate({ title: 'Arrival', id: '1' }, 'Existing\n', '---\ntitle: Template\nrating: 8\n---\nTemplate body');

	expect(result.fileMetadata).toEqual({ title: 'Arrival', rating: 8, id: '1' });
	expect(result.fileContent).toBe('Existing\n\nTemplate body');
});

test('attachFile merges attached note metadata behind generated metadata and strips frontmatter', async () => {
	const helper = createHelper('---\ntitle: Old title\ncustom: keep\n---\nAttached body', { title: 'Old title', custom: 'keep' });
	const file = { path: 'old.md' } as TFile;

	const result = await helper.attachFile({ title: 'New title', id: '1' }, '', file);

	expect(result.fileMetadata).toEqual({ title: 'New title', custom: 'keep', id: '1' });
	expect(result.fileContent).toBe('Attached body');
});

test('getMetadataFromFileCache returns a clone instead of cache object reference', () => {
	const frontmatter = { title: 'Arrival', nested: { rating: 9 } };
	const helper = createHelper('', frontmatter);
	const metadata = helper.getMetadataFromFileCache({ path: 'movie.md' } as TFile);

	(metadata.nested as { rating: number }).rating = 1;

	expect(frontmatter.nested.rating).toBe(9);
});

test('a failed poster download still creates the note and reports the failure', async () => {
	const folder = Object.assign(new TFolder(), { path: '' });
	const createdPaths: string[] = [];
	const reported: MDBError[] = [];
	const helper = new MediaDbFileHelper({
		app: {
			metadataCache: { getFileCache: () => ({ frontmatter: {} }) },
			vault: {
				getAbstractFileByPath: (path: string) => (path === '/' ? folder : undefined),
				createFolder: async () => {
					throw new Error('poster download failed');
				},
				create: async (path: string) => {
					createdPaths.push(path);
					return { path } as TFile;
				},
			},
		},
		settings: { imageDownload: true, imageFolder: 'images', useDefaultFrontMatter: true, openNoteInNewTab: false, enableTemplaterIntegration: false },
		modelPropertyMapper: { convertObject: (value: unknown) => value },
		mediaTypeManager: {
			getTemplate: async () => '',
			getFolder: async () => folder,
			getFileName: () => 'Arrival (2016)',
		},
		errorReporter: { report: (error: MDBError) => reported.push(error) },
	} as never);
	const model = {
		id: '1',
		type: 'movie',
		dataSource: 'OMDb',
		title: 'Arrival',
		year: 2016,
		image: 'https://example.com/poster.jpg',
		toMetaDataObject: () => ({ title: 'Arrival' }),
	};

	const result = await helper.createMediaDbNoteFromModel(model as never, { attachTemplate: true });

	expect(result.ok).toBe(true);
	expect(createdPaths).toEqual(['/Arrival (2016).md']);
	expect(reported).toHaveLength(1);
	expect(reported[0]?.message).toBe('MDB | Failed to download image');
	expect(model.image).toBe('https://example.com/poster.jpg');
});
