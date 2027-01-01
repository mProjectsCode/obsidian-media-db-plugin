import { expect, test } from 'bun:test';
import type { RequestUrlParam, RequestUrlResponse } from 'obsidian';
import { APIManager } from 'packages/obsidian/src/api/APIManager';
import { MusicBrainzAPI } from 'packages/obsidian/src/api/apis/MusicBrainzAPI';
import { MusicBrainzClient } from 'packages/obsidian/src/api/apis/MusicBrainzClient';
import type MediaDbPlugin from 'packages/obsidian/src/main';
import { MDBErrorKind } from 'packages/obsidian/src/utils/MDBError';
import manifest from '../manifest.json';

const url = 'https://musicbrainz.org/ws/2/release-group';

function response(status = 200, text = '{}', headers: Record<string, string> = {}): RequestUrlResponse {
	return { status, text, headers, arrayBuffer: new ArrayBuffer(0), json: undefined };
}

function fixture(...responses: (RequestUrlResponse | Promise<RequestUrlResponse> | Error)[]) {
	let time = 0;
	const requests: { at: number; request: RequestUrlParam }[] = [];
	const client = new MusicBrainzClient(
		async request => {
			requests.push({ at: time, request });
			const next = responses.shift();
			if (!next || next instanceof Error) {
				throw next ?? new Error('Unexpected request');
			}
			return next;
		},
		{
			now: () => time,
			sleep: async ms => {
				time += ms;
			},
			random: () => 0.5,
		},
	);

	return { client, requests };
}

test('spaces concurrent searches and detail calls and preserves MusicBrainz metadata', async () => {
	const group = {
		id: 'group',
		title: 'Test Album',
		'first-release-date': '2020-01-02',
		'artist-credit': [{ name: 'Test Artist' }],
		'primary-type': 'Album',
	};
	const { client, requests } = fixture(
		response(200, JSON.stringify({ 'release-groups': [group] })),
		response(200, JSON.stringify({ ...group, releases: [{ id: 'release' }], genres: [{ name: 'Rock' }], rating: { value: 4 } })),
		response(
			200,
			JSON.stringify({
				'text-representation': { language: 'eng' },
				media: [{ 'track-count': 1, tracks: [{ title: 'Track', length: 123000 }] }],
			}),
		),
	);
	const plugin = { dateFormatter: { format: (value: string) => value } } as MediaDbPlugin;
	const api = new MusicBrainzAPI(plugin, client);
	const manager = new APIManager();
	manager.registerAPI(api);

	const [search, details] = await Promise.all([manager.query('Test Album', [api.apiName]), manager.queryDetailedInfoById('group', api.apiName)]);

	expect(search).toMatchObject({ ok: true, value: { items: [{ id: 'group', artists: ['Test Artist'], releaseDate: '2020-01-02' }] } });
	expect(details).toMatchObject({
		ok: true,
		value: { id: 'group', genres: ['Rock'], rating: 8, albumDuration: '2:03', trackCount: 1, tracks: [{ title: 'Track' }] },
	});
	expect(requests.map(({ at }) => at)).toEqual([0, 1100, 2200]);
	expect(requests.map(({ request }) => new URL(request.url).pathname)).toEqual(['/ws/2/release-group', '/ws/2/release-group/group', '/ws/2/release/release']);
	expect(requests[0].request).toMatchObject({ throw: false, headers: { 'User-Agent': expect.stringContaining(`/${manifest.version} (`) } });
});

test('keeps the next job queued while a request is still in flight', async () => {
	const pending = Promise.withResolvers<RequestUrlResponse>();
	const { client, requests } = fixture(pending.promise, response());
	const first = client.getJson('search', url);
	const second = client.getJson('release-group', url);
	await Promise.resolve();

	expect(requests).toHaveLength(1);
	pending.resolve(response());
	await Promise.all([first, second]);

	expect(requests.map(({ at }) => at)).toEqual([0, 1100]);
});

test('retries HTTP 503 and a transport failure with exponential backoff and jitter', async () => {
	const { client, requests } = fixture(response(503, '<html>Busy</html>'), new Error('Connection reset'), response());

	expect(await client.getJson('search', url)).toEqual({ ok: true, value: {} });
	expect(requests.map(({ at }) => at)).toEqual([0, 1250, 3600]);
});

test('honors Retry-After before a retry and before the next queued request after a final 503', async () => {
	const { client, requests } = fixture(response(429, '', { 'Retry-After': '4' }), response(503), response(503, '', { 'retry-after': '5' }), response());

	const results = await Promise.all([client.getJson('search', url), client.getJson('release-group', url)]);
	expect(results[0]).toMatchObject({ ok: false, error: { kind: MDBErrorKind.Api, context: { status: 503, attempt: 3 } } });
	expect(results[1].ok).toBe(true);
	expect(requests.map(({ at }) => at)).toEqual([0, 4000, 6350, 11350]);
});

test('does not retry a permanent HTTP error or block the next job', async () => {
	const { client, requests } = fixture(response(404), response());
	const results = await Promise.all([client.getJson('release-group', url), client.getJson('search', url)]);

	expect(results[0]).toMatchObject({ ok: false, error: { context: { status: 404, attempt: 1 } } });
	expect(results[1].ok).toBe(true);
	expect(requests.map(({ at }) => at)).toEqual([0, 1100]);
});

test('limits retries and reports the final transport error', async () => {
	const lastError = new Error('Still offline');
	const { client, requests } = fixture(new Error('Offline'), new Error('Offline'), lastError);
	const result = await client.getJson('search', url);

	expect(result).toMatchObject({ ok: false, error: { kind: MDBErrorKind.Network, context: { attempt: 3 }, cause: lastError } });
	expect(requests).toHaveLength(3);
});

test('returns an API error for malformed JSON without retrying a successful HTTP response', async () => {
	const { client, requests } = fixture(response(200, '<html>Unexpected response</html>'));
	const result = await client.getJson('search', url);

	expect(result).toMatchObject({ ok: false, error: { kind: MDBErrorKind.Api, message: expect.stringContaining('invalid JSON') } });
	expect(requests).toHaveLength(1);
});

test('returns promptly and keeps the queue from sending requests during a long Retry-After', async () => {
	const { client, requests } = fixture(response(503, '', { 'Retry-After': '120' }));
	const results = await Promise.all([client.getJson('search', url), client.getJson('release-group', url)]);

	expect(results[0]).toMatchObject({ ok: false, error: { context: { status: 503, attempt: 1 } } });
	expect(results[1]).toMatchObject({ ok: false, error: { context: { retryInMs: 120000 } } });
	expect(requests).toHaveLength(1);
});

test.each(['global', 'search'])('backs off longer for the %s limit and surfaces the overload in an unsuccessful search', async rateLimitZone => {
	const busy = response(503, '', { 'X-RateLimit-Zone': rateLimitZone, 'Retry-After': '1' });
	const { client, requests } = fixture(busy, busy, busy);
	const manager = new APIManager();
	const api = new MusicBrainzAPI({} as MediaDbPlugin, client);
	manager.registerAPI(api);

	const result = await manager.query('Test Album', [api.apiName]);
	expect(result).toMatchObject({
		ok: false,
		error: {
			userMessage: 'MusicBrainz is temporarily unavailable (HTTP 503). Try again later.',
			context: { status: 503, rateLimitZone, retryAfterMs: 1000, attempt: 3 },
		},
	});
	expect(requests.map(({ at }) => at)).toEqual([0, 3500, 10000]);
});
