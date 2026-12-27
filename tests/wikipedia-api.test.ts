import { afterEach, expect, spyOn, test } from 'bun:test';
import * as obsidian from 'obsidian';
import { WikipediaAPI } from 'packages/obsidian/src/api/apis/WikipediaAPI';
import type MediaDbPlugin from 'packages/obsidian/src/main';

const plugin = { dateFormatter: { format: (date: string): string => date } } as unknown as MediaDbPlugin;
const requestUrlSpy = spyOn(obsidian, 'requestUrl');

function mockResponse(response: object): void {
	requestUrlSpy.mockImplementation((() => Promise.resolve(response)) as unknown as typeof obsidian.requestUrl);
}

afterEach(() => {
	requestUrlSpy.mockReset();
});

test('WikipediaAPI searchByTitle reads the parsed response body', async () => {
	mockResponse({ status: 200, json: { query: { search: [{ title: 'Alien (film)', pageid: 23487440 }] } } });

	const result = await new WikipediaAPI(plugin).searchByTitle('alien');

	expect(result.ok).toBe(true);
	if (result.ok) {
		expect(result.value.map(model => [model.title, model.id])).toEqual([['Alien (film)', '23487440']]);
	}
});

test('WikipediaAPI getById reads the parsed response body', async () => {
	const page = { pageid: 23487440, title: 'Alien (film)', fullurl: 'https://en.wikipedia.org/wiki/Alien_(film)', touched: '2026-12-01T00:00:00Z', length: 100 };
	mockResponse({ status: 200, json: { query: { pages: { '23487440': page } } } });

	const result = await new WikipediaAPI(plugin).getById('23487440');

	expect(result.ok).toBe(true);
	if (result.ok) {
		expect(result.value.url).toBe(page.fullurl);
	}
});

test('WikipediaAPI returns an error when the body is not valid JSON', async () => {
	mockResponse({
		status: 200,
		get json(): unknown {
			throw new SyntaxError('Unexpected token');
		},
	});

	const result = await new WikipediaAPI(plugin).searchByTitle('alien');

	expect(result.ok).toBe(false);
	if (!result.ok) {
		expect(result.error.message).toContain('Failed to parse response');
	}
});
