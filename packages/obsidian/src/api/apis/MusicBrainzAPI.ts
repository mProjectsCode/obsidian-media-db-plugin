import { APIModel } from 'packages/obsidian/src/api/APIModel';
import type { MusicBrainzClient } from 'packages/obsidian/src/api/apis/MusicBrainzClient';
import { MUSICBRAINZ_API_NAME, musicBrainzClient } from 'packages/obsidian/src/api/apis/MusicBrainzClient';
import type MediaDbPlugin from 'packages/obsidian/src/main';
import type { MediaTypeModel } from 'packages/obsidian/src/models/MediaTypeModel';
import { MusicReleaseModel } from 'packages/obsidian/src/models/MusicReleaseModel';
import { Logger } from 'packages/obsidian/src/utils/Logger';
import type { MDBError } from 'packages/obsidian/src/utils/MDBError';
import { MDBErrorKind } from 'packages/obsidian/src/utils/MDBError';
import { MediaType } from 'packages/obsidian/src/utils/MediaType';
import type { Result } from 'packages/obsidian/src/utils/result';
import { err, ok } from 'packages/obsidian/src/utils/result';
import { getLanguageName } from 'packages/obsidian/src/utils/Utils';

// sadly no open api schema available

interface Tag {
	name: string;
	count: number;
}
interface Genre {
	name: string;
	count: number;
	id: string;
	disambiguation: string;
}
interface Release {
	id: string;
	'status-id': string;
	title: string;
	status: string;
}

interface ArtistCredit {
	name: string;
	artist: {
		tags: Tag[];
		type: string;
		id: string;
		name: string;
		'short-name': string;
		country: string;
	};
}

interface SearchResponse {
	id: string;
	'type-id': string;
	score: number;
	'primary-type-id': string;
	'artists-credit-id': string;
	count: number;
	title: string;
	'first-release-date': string;
	'primary-type': string;
	'artist-credit': ArtistCredit[];
	releases: Release[];
	tags: Tag[];
}

interface IdResponse {
	id: string;
	tags: Tag[];
	'primary-type-id': string;
	'artist-credit': ArtistCredit[];
	title: string;
	genres: Genre[];
	'first-release-date': string;
	releases: Release[];
	'primary-type': string;
	rating: {
		value: number;
		'votes-count': number;
	};
}

interface MediaResponse {
	media: {
		'track-count': number;
		tracks: {
			'artist-credit': ArtistCredit[];
			length: number | null;
			number: string;
			position: number;
			title: string;
			recording: {
				length: number;
				title: string;
			};
		}[];
	}[];
	'text-representation': {
		language: string;
		script: string;
	};
}

export class MusicBrainzAPI extends APIModel {
	plugin: MediaDbPlugin;
	apiDateFormat: string = 'YYYY-MM-DD';

	constructor(
		plugin: MediaDbPlugin,
		private readonly client: MusicBrainzClient = musicBrainzClient,
	) {
		super();

		this.plugin = plugin;
		this.apiName = MUSICBRAINZ_API_NAME;
		this.apiDescription = 'Free API for music albums.';
		this.apiUrl = 'https://musicbrainz.org/';
		this.types = [MediaType.MusicRelease];
	}

	async searchByTitle(title: string): Promise<Result<MediaTypeModel[], MDBError>> {
		const searchUrl = `https://musicbrainz.org/ws/2/release-group?query=${encodeURIComponent(title)}&limit=20&fmt=json`;
		const response = await this.client.getJson('search', searchUrl);
		if (!response.ok) {
			return response;
		}

		const data = response.value as { 'release-groups'?: SearchResponse[] } | null;
		if (!Array.isArray(data?.['release-groups'])) {
			const message = 'MusicBrainz search response is missing release groups';
			Logger.error(`MDB | ${message}`);
			return err({ kind: MDBErrorKind.Api, message, userMessage: message, context: { apiName: this.apiName } });
		}

		const ret: MediaTypeModel[] = [];

		for (const result of data['release-groups']) {
			ret.push(
				new MusicReleaseModel({
					type: 'musicRelease',
					title: result.title,
					englishTitle: result.title,
					year: new Date(result['first-release-date']).getFullYear().toString(),
					releaseDate: this.plugin.dateFormatter.format(result['first-release-date'], this.apiDateFormat) ?? 'unknown',
					dataSource: this.apiName,
					url: 'https://musicbrainz.org/release-group/' + result.id,
					id: result.id,
					image: 'https://coverartarchive.org/release-group/' + result.id + '/front-500.jpg',

					artists: result['artist-credit'].map(a => a.name),
					subType: result['primary-type'],
				}),
			);
		}

		return ok(ret);
	}

	async getById(id: string): Promise<Result<MediaTypeModel, MDBError>> {
		const groupUrl = `https://musicbrainz.org/ws/2/release-group/${encodeURIComponent(id)}?inc=releases+artists+tags+ratings+genres&fmt=json`;
		const groupResponse = await this.client.getJson('release-group', groupUrl);
		if (!groupResponse.ok) {
			return groupResponse;
		}

		const result = groupResponse.value as IdResponse;

		// Get ID of the first release
		const firstRelease = result.releases?.[0];
		if (!firstRelease) {
			return err({
				kind: MDBErrorKind.Api,
				message: 'MDB | No releases found in release group.',
				userMessage: 'No releases found in release group.',
				context: { apiName: this.apiName, id },
			});
		}

		// Fetch recordings for the first release
		const releaseUrl = `https://musicbrainz.org/ws/2/release/${encodeURIComponent(firstRelease.id)}?inc=recordings+artists&fmt=json`;
		const releaseResponse = await this.client.getJson('recordings', releaseUrl);
		if (!releaseResponse.ok) {
			return releaseResponse;
		}

		const releaseData = releaseResponse.value as MediaResponse;
		const tracks = extractTracksFromMedia(releaseData.media);

		// Calculate total album length for the first release
		const totalrawLength =
			releaseData.media[0]?.tracks.reduce((sum, track) => {
				const len = track.length ?? track.recording?.length;
				return typeof len === 'number' && !isNaN(len) ? sum + len : sum;
			}, 0) ?? 0;
		const albumLengthCalc = millisecondsToMinutes(totalrawLength);

		return ok(
			new MusicReleaseModel({
				type: 'musicRelease',
				title: result.title,
				englishTitle: result.title,
				year: new Date(result['first-release-date']).getFullYear().toString(),
				releaseDate: this.plugin.dateFormatter.format(result['first-release-date'], this.apiDateFormat) ?? 'unknown',
				dataSource: this.apiName,
				url: 'https://musicbrainz.org/release-group/' + result.id,
				id: result.id,
				image: 'https://coverartarchive.org/release-group/' + result.id + '/front-500.jpg',

				artists: result['artist-credit'].map(a => a.name),
				language: releaseData['text-representation'].language ? getLanguageName(releaseData['text-representation'].language) : 'Unknown',
				genres: result.genres.map(g => g.name),
				subType: result['primary-type'],
				albumDuration: albumLengthCalc,
				trackCount: releaseData.media[0]?.['track-count'] ?? 0,
				tracks: tracks,
				rating: result.rating.value * 2,

				userData: {
					personalRating: 0,
				},
			}),
		);
	}
	getDisabledMediaTypes(): MediaType[] {
		return this.plugin.settings.MusicBrainzAPI_disabledMediaTypes;
	}
}

function extractTracksFromMedia(media: MediaResponse['media']): {
	number: number;
	title: string;
	duration: string;
	featuredArtists: string[];
}[] {
	if (!media || media.length === 0 || !media[0].tracks) {
		return [];
	}

	return media[0].tracks.map((track, index) => {
		const title = track.title ?? track.recording?.title ?? 'Unknown Title';
		const rawLength = track.length ?? track.recording?.length;
		const duration = rawLength ? millisecondsToMinutes(rawLength) : 'unknown';
		const featuredArtists = track['artist-credit']?.map(ac => ac.name) ?? [];

		return {
			number: index + 1,
			title,
			duration,
			featuredArtists,
		};
	});
}

function millisecondsToMinutes(milliseconds: number): string {
	const minutes = Math.floor(milliseconds / 60000);
	const seconds = Math.floor((milliseconds % 60000) / 1000);
	return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
