import type { SettingDefinitionPage } from 'obsidian';
import type MediaDbPlugin from 'packages/obsidian/src/main';
import { PropertyMappingsModal } from 'packages/obsidian/src/modals/PropertyMappingsModal';
import { DEFAULT_SETTINGS } from 'packages/obsidian/src/settings/Settings';
import { MediaType } from 'packages/obsidian/src/utils/MediaType';

export const MEDIA_TYPE_SETTINGS = [
	{ type: MediaType.Movie, name: 'Movies', prefix: 'movie' },
	{ type: MediaType.Series, name: 'Series', prefix: 'series' },
	{ type: MediaType.Season, name: 'Seasons', prefix: 'season' },
	{ type: MediaType.ComicManga, name: 'Comics/manga', prefix: 'manga' },
	{ type: MediaType.Game, name: 'Games', prefix: 'game' },
	{ type: MediaType.Wiki, name: 'Wiki', prefix: 'wiki' },
	{ type: MediaType.MusicRelease, name: 'Music releases', prefix: 'musicRelease' },
	{ type: MediaType.BoardGame, name: 'Board games', prefix: 'boardgame' },
	{ type: MediaType.Book, name: 'Books', prefix: 'book' },
] as const;

export function createMediaTypePage(plugin: MediaDbPlugin, media: (typeof MEDIA_TYPE_SETTINGS)[number]): SettingDefinitionPage {
	const folderKey = `${media.prefix}Folder` as const;
	const templateKey = `${media.prefix}Template` as const;
	const fileNameKey = `${media.prefix}FileNameTemplate` as const;
	const apis = plugin.apiManager.apis.filter(api => api.types.includes(media.type));

	return {
		type: 'page',
		name: media.name,
		desc: 'Configure notes, sources, and property mappings.',
		items: [
			{
				name: 'Import folder',
				desc: 'Where newly imported notes are stored.',
				control: { type: 'folder', key: folderKey, includeRoot: true, placeholder: DEFAULT_SETTINGS[folderKey] },
			},
			{
				name: 'Template file',
				desc: 'Template used when creating a note.',
				control: { type: 'file', key: templateKey, filter: file => file.extension === 'md', placeholder: 'Choose a template' },
			},
			{
				name: 'File name template',
				desc: 'Use metadata tags such as {{ title }} and {{ year }} in note names.',
				control: { type: 'text', key: fileNameKey, placeholder: DEFAULT_SETTINGS[fileNameKey] },
			},
			{
				type: 'group',
				heading: 'Sources',
				items: apis.map(api => ({
					name: api.apiName,
					desc: `Include results from ${api.apiName}.`,
					render: setting => {
						setting.addToggle(toggle =>
							toggle.setValue(!api.getDisabledMediaTypes().includes(media.type)).onChange(async enabled => {
								const disabled = api.getDisabledMediaTypes();
								const index = disabled.indexOf(media.type);
								if (enabled && index !== -1) {
									disabled.splice(index, 1);
								} else if (!enabled && index === -1) {
									disabled.push(media.type);
								}
								await plugin.saveSettings();
							}),
						);
					},
				})),
			},
			{
				type: 'group',
				heading: 'Property mappings',
				visible: () => plugin.settings.useDefaultFrontMatter,
				items: [
					{
						name: 'Edit property mappings',
						desc: 'Rename, remove, or turn metadata properties into wikilinks.',
						aliases: ['front matter', 'metadata'],
						render: setting => {
							setting.addButton(button => button.setButtonText('Edit').onClick(() => new PropertyMappingsModal(plugin, media.type, media.name).open()));
						},
					},
				],
			},
		],
	};
}
