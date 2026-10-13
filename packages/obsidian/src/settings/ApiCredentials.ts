import type { SettingDefinition, SettingDefinitionPage } from 'obsidian';
import { SecretComponent } from 'obsidian';
import type MediaDbPlugin from 'packages/obsidian/src/main';

type CredentialKey = 'OMDbKeyId' | 'TMDBKeyId' | 'IGDBClientId' | 'IGDBClientSecret' | 'RAWGAPIKeyId' | 'ComicVineKeyId' | 'BoardgameGeekKeyId';

function createCredential(plugin: MediaDbPlugin, key: CredentialKey, name: string, desc: string): SettingDefinition {
	return {
		name,
		desc,
		render: setting => {
			setting.addComponent(el => {
				const secret = new SecretComponent(plugin.app, el);
				secret.setValue(plugin.settings[key]).onChange(async value => {
					plugin.settings[key] = value;
					await plugin.saveSettings();
				});
				return secret;
			});
		},
	};
}

export function createApiCredentialsPage(plugin: MediaDbPlugin): SettingDefinitionPage {
	return {
		type: 'page',
		name: 'API credentials',
		desc: 'Choose credentials from Obsidian’s secret storage.',
		items: [
			{ type: 'group', heading: 'OMDb', items: [createCredential(plugin, 'OMDbKeyId', 'OMDb API key', 'API key for omdbapi.com.')] },
			{ type: 'group', heading: 'TMDB', items: [createCredential(plugin, 'TMDBKeyId', 'TMDB access token', 'API read access token for themoviedb.org.')] },
			{
				type: 'group',
				heading: 'IGDB',
				items: [
					createCredential(plugin, 'IGDBClientId', 'IGDB client ID', 'Twitch OAuth client ID for IGDB.'),
					createCredential(plugin, 'IGDBClientSecret', 'IGDB client secret', 'Twitch OAuth client secret for IGDB.'),
				],
			},
			{ type: 'group', heading: 'RAWG', items: [createCredential(plugin, 'RAWGAPIKeyId', 'RAWG API key', 'API key for rawg.io.')] },
			{ type: 'group', heading: 'Comic Vine', items: [createCredential(plugin, 'ComicVineKeyId', 'Comic Vine API key', 'API key for comicvine.gamespot.com.')] },
			{
				type: 'group',
				heading: 'BoardGameGeek',
				items: [createCredential(plugin, 'BoardgameGeekKeyId', 'BoardGameGeek API key', 'API key for boardgamegeek.com.')],
			},
		],
	};
}
