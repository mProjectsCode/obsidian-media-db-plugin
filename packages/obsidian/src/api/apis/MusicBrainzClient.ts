import type { RequestUrlParam, RequestUrlResponse } from 'obsidian';
import { requestUrl } from 'obsidian';
import { Logger } from 'packages/obsidian/src/utils/Logger';
import type { MDBError } from 'packages/obsidian/src/utils/MDBError';
import { MDBErrorKind } from 'packages/obsidian/src/utils/MDBError';
import type { Result } from 'packages/obsidian/src/utils/result';
import { err, ok } from 'packages/obsidian/src/utils/result';
import { contactEmail, pluginName } from 'packages/obsidian/src/utils/Utils';
import manifest from '../../../../../manifest.json';

const REQUEST_INTERVAL_MS = 1100;
const MAX_ATTEMPTS = 3;
const MAX_JITTER_MS = 300;
const OVERLOAD_BACKOFF_MS = 3000;
const OVERLOAD_JITTER_MS = 1000;
const MAX_RETRY_WAIT_MS = 30_000;
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export const MUSICBRAINZ_API_NAME = 'MusicBrainz API';

type Operation = 'search' | 'release-group' | 'recordings';
type Transport = (request: RequestUrlParam) => Promise<RequestUrlResponse>;

const clock = {
	now: () => performance.now(),
	sleep: (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms)),
	random: () => Math.random(),
};

export class MusicBrainzClient {
	private queue: Promise<void> = Promise.resolve();
	private nextStart = 0;
	private requestId = 0;

	constructor(
		private readonly transport: Transport = requestUrl,
		private readonly timing = clock,
	) {}

	getJson(operation: Operation, url: string): Promise<Result<unknown, MDBError>> {
		const requestId = ++this.requestId;
		const queuedAt = this.timing.now();
		const request = this.queue.then(() => this.run(operation, url, requestId, queuedAt));
		// A failed job must not prevent later jobs from running.
		this.queue = request.then(
			() => undefined,
			() => undefined,
		);
		return request;
	}

	private async run(operation: Operation, url: string, requestId: number, queuedAt: number): Promise<Result<unknown, MDBError>> {
		for (let attempt = 1; ; attempt++) {
			const wait = this.nextStart - this.timing.now();
			const context = { operation, requestId, attempt };
			if (wait > MAX_RETRY_WAIT_MS) {
				return this.fail(MDBErrorKind.Api, 'MusicBrainz requested an extended pause', { ...context, retryInMs: Math.ceil(wait) });
			}
			while (this.timing.now() < this.nextStart) {
				await this.timing.sleep(Math.ceil(this.nextStart - this.timing.now()));
			}

			const startedAt = this.timing.now();
			this.nextStart = startedAt + REQUEST_INTERVAL_MS;
			Logger.debug('MDB | MusicBrainz request started', { ...context, elapsedSinceQueuedMs: Math.round(startedAt - queuedAt) });

			let response: RequestUrlResponse | undefined;
			let cause: unknown;
			try {
				response = await this.transport({
					url,
					throw: false,
					headers: { 'User-Agent': `${pluginName}/${manifest.version} (${contactEmail})` },
				});
			} catch (error) {
				cause = error;
			}

			const status = response?.status;
			const finishedAt = this.timing.now();
			const details = { ...context, status, durationMs: Math.round(finishedAt - startedAt) };
			if (response?.status === 200) {
				try {
					const data: unknown = JSON.parse(response.text);
					Logger.debug('MDB | MusicBrainz request succeeded', details);
					return ok(data);
				} catch (error) {
					return this.fail(MDBErrorKind.Api, 'MusicBrainz returned invalid JSON', details, error);
				}
			}

			const retryable = status === undefined || RETRYABLE_STATUSES.has(status);
			const retryAfterMs = response && retryable ? getRetryAfterMs(response.headers) : 0;
			const rateLimitZone = response && getHeader(response.headers, 'x-ratelimit-zone');
			const overload = status === 503 && (Boolean(rateLimitZone) || retryAfterMs > 0);
			const failureDetails = { ...details, retryAfterMs, rateLimitZone };
			this.nextStart = Math.max(this.nextStart, finishedAt + retryAfterMs);

			if (retryable && attempt < MAX_ATTEMPTS && retryAfterMs <= MAX_RETRY_WAIT_MS) {
				const base = overload ? OVERLOAD_BACKOFF_MS : REQUEST_INTERVAL_MS;
				const jitter = overload ? OVERLOAD_JITTER_MS : MAX_JITTER_MS;
				const backoff = base * 2 ** (attempt - 1) + Math.floor(this.timing.random() * jitter);
				this.nextStart = Math.max(this.nextStart, finishedAt + backoff);
				const retryInMs = Math.ceil(this.nextStart - finishedAt);
				Logger.warn('MDB | MusicBrainz request will retry', JSON.stringify({ ...failureDetails, retryInMs }), cause);
				continue;
			}

			if (status === undefined) {
				return this.fail(MDBErrorKind.Network, 'MusicBrainz network request failed', failureDetails, cause);
			}
			const message = status === 503 ? 'MusicBrainz is temporarily unavailable (HTTP 503). Try again later.' : `MusicBrainz returned HTTP ${status}`;
			return this.fail(MDBErrorKind.Api, message, failureDetails);
		}
	}

	private fail(kind: MDBErrorKind, message: string, context: Record<string, unknown>, cause?: unknown): Result<never, MDBError> {
		const error = { kind, message: `MDB | ${message}`, userMessage: message, context: { ...context, apiName: MUSICBRAINZ_API_NAME }, cause };
		Logger.error(error.message, JSON.stringify(context), cause);
		return err(error);
	}
}

function getHeader(headers: Record<string, string>, name: string): string | undefined {
	return Object.entries(headers)
		.find(([key]) => key.toLowerCase() === name)?.[1]
		.trim();
}

function getRetryAfterMs(headers: Record<string, string>): number {
	const value = getHeader(headers, 'retry-after');
	if (!value) {
		return 0;
	}
	if (/^\d+$/.test(value)) {
		return Number(value) * 1000;
	}
	const date = Date.parse(value);
	return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}

export const musicBrainzClient = new MusicBrainzClient();
