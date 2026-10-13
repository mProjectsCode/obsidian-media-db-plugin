import type MediaDbPlugin from 'packages/obsidian/src/main';
import type { MediaTypeModel } from 'packages/obsidian/src/models/MediaTypeModel';
import type { PropertyMappingModelData } from 'packages/obsidian/src/settings/PropertyMapping';
import { PropertyMapping, PropertyMappingModel, PropertyMappingOption } from 'packages/obsidian/src/settings/PropertyMapping';
import type { MediaType } from 'packages/obsidian/src/utils/MediaType';
import { MEDIA_TYPES } from 'packages/obsidian/src/utils/MediaTypeManager';

export const LEGACY_API_KEY_SETTINGS: readonly string[] = ['OMDbKey', 'TMDBKey', 'MobyGamesKey', 'GiantBombKey', 'ComicVineKey', 'BoardgameGeekKey'];

// MARK: Settings
export interface MediaDbPluginSettings {
	OMDbKeyId: string;
	TMDBKeyId: string;
	//MobyGamesKeyId: string;
	//GiantBombKeyId: string;
	IGDBClientId: string;
	IGDBClientSecret: string;
	RAWGAPIKeyId: string;
	ComicVineKeyId: string;
	BoardgameGeekKeyId: string;

	sfwFilter: boolean;
	templates: boolean;
	customDateFormat: string;
	openNoteInNewTab: boolean;
	useDefaultFrontMatter: boolean;
	enableTemplaterIntegration: boolean;
	imageDownload: boolean;
	imageFolder: string;

	BoardgameGeekAPI_disabledMediaTypes: MediaType[];
	ComicVineAPI_disabledMediaTypes: MediaType[];
	//GiantBombAPI_disabledMediaTypes: MediaType[];
	IGDBAPI_disabledMediaTypes: MediaType[];
	RAWGAPI_disabledMediaTypes: MediaType[];
	MALAPI_disabledMediaTypes: MediaType[];
	MALAPIManga_disabledMediaTypes: MediaType[];
	//MobyGamesAPI_disabledMediaTypes: MediaType[];
	MusicBrainzAPI_disabledMediaTypes: MediaType[];
	OMDbAPI_disabledMediaTypes: MediaType[];
	OpenLibraryAPI_disabledMediaTypes: MediaType[];
	SteamAPI_disabledMediaTypes: MediaType[];
	TMDBMovieAPI_disabledMediaTypes: MediaType[];
	TMDBSeasonAPI_disabledMediaTypes: MediaType[];
	TMDBSeriesAPI_disabledMediaTypes: MediaType[];
	VNDBAPI_disabledMediaTypes: MediaType[];
	WikipediaAPI_disabledMediaTypes: MediaType[];

	movieTemplate: string;
	seriesTemplate: string;
	seasonTemplate: string;
	mangaTemplate: string;
	gameTemplate: string;
	wikiTemplate: string;
	musicReleaseTemplate: string;
	boardgameTemplate: string;
	bookTemplate: string;

	movieFileNameTemplate: string;
	seriesFileNameTemplate: string;
	seasonFileNameTemplate: string;
	mangaFileNameTemplate: string;
	gameFileNameTemplate: string;
	wikiFileNameTemplate: string;
	musicReleaseFileNameTemplate: string;
	boardgameFileNameTemplate: string;
	bookFileNameTemplate: string;

	movieFolder: string;
	seriesFolder: string;
	seasonFolder: string;
	mangaFolder: string;
	gameFolder: string;
	wikiFolder: string;
	musicReleaseFolder: string;
	boardgameFolder: string;
	bookFolder: string;

	propertyMappingModels: PropertyMappingModelData[];

	// DEPRECATED: Use propertyMappingModels instead
	moviePropertyConversionRules: string;
	seriesPropertyConversionRules: string;
	seasonPropertyConversionRules: string;
	mangaPropertyConversionRules: string;
	gamePropertyConversionRules: string;
	wikiPropertyConversionRules: string;
	musicReleasePropertyConversionRules: string;
	boardgamePropertyConversionRules: string;
	bookPropertyConversionRules: string;
}

// MARK: Defaults
export const DEFAULT_SETTINGS: MediaDbPluginSettings = {
	OMDbKeyId: '',
	TMDBKeyId: '',
	//MobyGamesKeyId: '',
	//GiantBombKeyId: '',
	IGDBClientId: '',
	IGDBClientSecret: '',
	RAWGAPIKeyId: '',
	ComicVineKeyId: '',
	BoardgameGeekKeyId: '',

	sfwFilter: true,
	templates: true,
	customDateFormat: 'L',
	openNoteInNewTab: true,
	useDefaultFrontMatter: true,
	enableTemplaterIntegration: false,
	imageDownload: false,
	imageFolder: 'Media DB/images',

	BoardgameGeekAPI_disabledMediaTypes: [],
	ComicVineAPI_disabledMediaTypes: [],
	//GiantBombAPI_disabledMediaTypes: [],
	IGDBAPI_disabledMediaTypes: [],
	RAWGAPI_disabledMediaTypes: [],
	MALAPI_disabledMediaTypes: [],
	MALAPIManga_disabledMediaTypes: [],
	//MobyGamesAPI_disabledMediaTypes: [],
	MusicBrainzAPI_disabledMediaTypes: [],
	OMDbAPI_disabledMediaTypes: [],
	OpenLibraryAPI_disabledMediaTypes: [],
	SteamAPI_disabledMediaTypes: [],
	TMDBMovieAPI_disabledMediaTypes: [],
	TMDBSeasonAPI_disabledMediaTypes: [],
	TMDBSeriesAPI_disabledMediaTypes: [],
	VNDBAPI_disabledMediaTypes: [],
	WikipediaAPI_disabledMediaTypes: [],

	movieTemplate: '',
	seriesTemplate: '',
	seasonTemplate: '',
	mangaTemplate: '',
	gameTemplate: '',
	wikiTemplate: '',
	musicReleaseTemplate: '',
	boardgameTemplate: '',
	bookTemplate: '',

	movieFileNameTemplate: '{{ title }} ({{ year }})',
	seriesFileNameTemplate: '{{ title }} ({{ year }})',
	seasonFileNameTemplate: '{{ title }} ({{ year }})',
	mangaFileNameTemplate: '{{ title }} ({{ year }})',
	gameFileNameTemplate: '{{ title }} ({{ year }})',
	wikiFileNameTemplate: '{{ title }}',
	musicReleaseFileNameTemplate: '{{ title }} (by {{ ENUM:artists }} - {{ year }})',
	boardgameFileNameTemplate: '{{ title }} ({{ year }})',
	bookFileNameTemplate: '{{ title }} ({{ year }})',

	movieFolder: 'Media DB/movies',
	seriesFolder: 'Media DB/series',
	seasonFolder: 'Media DB/series',
	mangaFolder: 'Media DB/comics',
	gameFolder: 'Media DB/games',
	wikiFolder: 'Media DB/wiki',
	musicReleaseFolder: 'Media DB/music',
	boardgameFolder: 'Media DB/boardgames',
	bookFolder: 'Media DB/books',

	propertyMappingModels: [],

	// DEPRECATED
	moviePropertyConversionRules: '',
	seriesPropertyConversionRules: '',
	seasonPropertyConversionRules: '',
	mangaPropertyConversionRules: '',
	gamePropertyConversionRules: '',
	wikiPropertyConversionRules: '',
	musicReleasePropertyConversionRules: '',
	boardgamePropertyConversionRules: '',
	bookPropertyConversionRules: '',
};

export const lockedPropertyMappings: string[] = ['type', 'id', 'dataSource'];

export function getDefaultSettings(plugin: MediaDbPlugin): MediaDbPluginSettings {
	const defaultSettings = structuredClone(DEFAULT_SETTINGS);

	// construct property mapping defaults
	const propertyMappingModels: PropertyMappingModelData[] = [];
	for (const mediaType of MEDIA_TYPES) {
		const model: MediaTypeModel = plugin.mediaTypeManager.createMediaTypeModelFromMediaType({}, mediaType);
		const metadataObj = model.toMetaDataObject();

		const propertyMappingModel: PropertyMappingModel = new PropertyMappingModel(mediaType);

		for (const key of Object.keys(metadataObj)) {
			propertyMappingModel.properties.push(
				new PropertyMapping(
					key,
					'',
					PropertyMappingOption.Default,
					lockedPropertyMappings.includes(key),
					false, // wikilink default
				),
			);
		}

		// Convert to plain data for serialization
		propertyMappingModels.push(propertyMappingModel.toJSON());
	}

	defaultSettings.propertyMappingModels = propertyMappingModels;
	return defaultSettings;
}
