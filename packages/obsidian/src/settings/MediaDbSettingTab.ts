import type { App, SettingDefinition, SettingDefinitionItem } from 'obsidian';
import { PluginSettingTab } from 'obsidian';
import type MediaDbPlugin from 'packages/obsidian/src/main';
import { createApiCredentialsPage } from 'packages/obsidian/src/settings/ApiCredentials';
import { createMediaTypePage, MEDIA_TYPE_SETTINGS } from 'packages/obsidian/src/settings/MediaTypeSettings';
import { DEFAULT_SETTINGS } from 'packages/obsidian/src/settings/Settings';

export class MediaDbSettingTab extends PluginSettingTab {
	plugin: MediaDbPlugin;

	constructor(app: App, plugin: MediaDbPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	override async setControlValue(key: string, value: unknown): Promise<void> {
		Object.assign(this.plugin.settings, { [key]: value });
		await this.plugin.saveSettings();
	}

	override getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'SFW filter',
				desc: 'Only show safe-for-work results from sources that support filtering.',
				control: { type: 'toggle', key: 'sfwFilter' },
			},
			{
				name: 'Open note in new tab',
				desc: 'Open newly created notes in a new tab.',
				control: { type: 'toggle', key: 'openNoteInNewTab' },
			},
			{
				type: 'group',
				heading: 'Note creation',
				items: [
					this.createDateFormatSetting(),
					{
						name: 'Resolve template tags',
						desc: 'Replace {{ tags }} with metadata; spaces inside the braces are required.',
						control: { type: 'toggle', key: 'templates' },
					},
					{
						name: 'Use default front matter',
						desc: 'Generate metadata properties; disable to use only the template’s front matter.',
						control: { type: 'toggle', key: 'useDefaultFrontMatter' },
					},
					{
						name: 'Enable Templater integration',
						desc: 'Run templates through Templater, which must be installed and enabled.',
						control: { type: 'toggle', key: 'enableTemplaterIntegration' },
					},
				],
			},
			{
				type: 'group',
				heading: 'Images',
				items: [
					{
						name: 'Download images',
						desc: 'Download images locally when creating notes.',
						control: { type: 'toggle', key: 'imageDownload' },
					},
					{
						name: 'Image folder',
						desc: 'Where downloaded images are stored.',
						visible: () => this.plugin.settings.imageDownload,
						control: { type: 'folder', key: 'imageFolder', includeRoot: true, placeholder: DEFAULT_SETTINGS.imageFolder },
					},
				],
			},
			createApiCredentialsPage(this.plugin),
			{
				type: 'group',
				heading: 'Media types',
				items: MEDIA_TYPE_SETTINGS.map(media => createMediaTypePage(this.plugin, media)),
			},
		];
	}

	private createDateFormatSetting(): SettingDefinition {
		return {
			name: 'Date format',
			desc: createFragment(fragment => {
				fragment.appendText('Format dates with Moment syntax, such as YYYY-MM-DD; see the ');
				fragment.createEl('a', { text: 'Format reference', href: 'https://momentjs.com/docs/#/displaying/format/' });
				fragment.appendText('.');
			}),
			render: setting => {
				const preview = setting.descEl.createDiv();
				const updatePreview = (): void => {
					preview.setText(`Preview: ${this.plugin.dateFormatter.getPreview(this.plugin.settings.customDateFormat)}`);
				};
				updatePreview();
				setting.addText(text =>
					text
						.setPlaceholder(DEFAULT_SETTINGS.customDateFormat)
						.setValue(this.plugin.settings.customDateFormat)
						.onChange(async value => {
							this.plugin.settings.customDateFormat = value || DEFAULT_SETTINGS.customDateFormat;
							updatePreview();
							await this.plugin.saveSettings();
						}),
				);
			},
		};
	}
}
