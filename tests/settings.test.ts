import { expect, test } from 'bun:test';
import type { App, Setting, ToggleComponent } from 'obsidian';
import { APIManager } from 'packages/obsidian/src/api/APIManager';
import type { APIModel } from 'packages/obsidian/src/api/APIModel';
import type MediaDbPlugin from 'packages/obsidian/src/main';
import { MovieModel } from 'packages/obsidian/src/models/MovieModel';
import { MediaDbSettingTab } from 'packages/obsidian/src/settings/MediaDbSettingTab';
import { createMediaTypePage, MEDIA_TYPE_SETTINGS } from 'packages/obsidian/src/settings/MediaTypeSettings';
import { getDefaultSettings } from 'packages/obsidian/src/settings/Settings';
import { MediaType } from 'packages/obsidian/src/utils/MediaType';
import { MediaTypeManager } from 'packages/obsidian/src/utils/MediaTypeManager';

function createPlugin(): MediaDbPlugin {
	const plugin = { mediaTypeManager: new MediaTypeManager(), apiManager: new APIManager() } as MediaDbPlugin;
	plugin.settings = getDefaultSettings(plugin);
	return plugin;
}

test('declarative controls save through the plugin update path and await persistence', async () => {
	const plugin = createPlugin();
	let persisted = false;
	plugin.saveSettings = async (): Promise<void> => {
		plugin.mediaTypeManager.updateTemplates(plugin.settings);
		await Promise.resolve();
		persisted = true;
	};
	const tab = new MediaDbSettingTab({} as App, plugin);

	await tab.setControlValue('movieFileNameTemplate', '{{ title }} - {{ year }}');

	expect(plugin.settings.movieFileNameTemplate).toBe('{{ title }} - {{ year }}');
	expect(plugin.mediaTypeManager.getFileName(new MovieModel({ title: 'Arrival', year: '2016' }))).toBe('Arrival - 2016');
	expect(persisted).toBe(true);
});

test('default settings do not retain edits from a previous plugin instance', () => {
	const first = createPlugin();
	first.settings.movieFolder = 'Cinema';
	first.settings.OMDbAPI_disabledMediaTypes.push(MediaType.Movie);
	first.settings.propertyMappingModels[0].properties[0].wikilink = true;

	const second = createPlugin();

	expect(second.settings.movieFolder).toBe('Media DB/movies');
	expect(second.settings.OMDbAPI_disabledMediaTypes).toEqual([]);
	expect(second.settings.propertyMappingModels[0].properties[0].wikilink).toBe(false);
});

test('source toggles preserve other media types and never add duplicate disabled entries', async () => {
	const plugin = createPlugin();
	const disabled = [MediaType.Series];
	let saves = 0;
	plugin.saveSettings = (): Promise<void> => {
		saves++;
		return Promise.resolve();
	};
	plugin.apiManager.apis.push({ apiName: 'Test source', types: [MediaType.Movie, MediaType.Series], getDisabledMediaTypes: () => disabled } as APIModel);
	const page = createMediaTypePage(plugin, MEDIA_TYPE_SETTINGS[0]);
	const sources = page.items?.find(item => 'heading' in item && item.heading === 'Sources');
	if (!sources || !('items' in sources) || !sources.items) {
		throw new Error('Sources group missing');
	}
	const source = sources.items[0];
	if (!('render' in source) || !source.render) {
		throw new Error('Source control missing');
	}
	let change!: (enabled: boolean) => Promise<void>;
	let initialValue: boolean | undefined;
	const toggle = {
		setValue(value: boolean) {
			initialValue = value;
			return this;
		},
		onChange(handler: (enabled: boolean) => Promise<void>) {
			change = handler;
			return this;
		},
	};
	const setting = { addToggle: (render: (toggle: ToggleComponent) => unknown) => render(toggle as ToggleComponent) } as unknown as Setting;
	source.render(setting, {} as Parameters<typeof source.render>[1]);

	expect(initialValue).toBe(true);
	await change(false);
	await change(false);
	expect(disabled).toEqual([MediaType.Series, MediaType.Movie]);
	await change(true);
	expect(disabled).toEqual([MediaType.Series]);
	expect(saves).toBe(3);
});
