import { requestUrl } from 'obsidian';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
export type ResponseType = 'json' | 'text' | 'arrayBuffer';

export interface HttpRequestOptions {
	url: string;
	method?: HttpMethod;
	headers?: Record<string, string>;
	responseType?: ResponseType;
	timeoutMs?: number;
}

export interface HttpResponseData {
	ok: boolean;
	status: number;
	statusText: string;
	headers: Record<string, string>;
	url: string;
	data: unknown;
}

export interface HttpClient {
	request(options: HttpRequestOptions): Promise<HttpResponseData>;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function normalizeHeaders(headers: Headers): Record<string, string> {
	const out: Record<string, string> = {};
	headers.forEach((value, key) => {
		out[key.toLowerCase()] = value;
	});
	return out;
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, context: string): Promise<T> {
	let timeoutHandle: number | null = null;

	const timeoutPromise = new Promise<never>((_, reject) => {
		timeoutHandle = window.setTimeout(() => {
			reject(new Error(`${context} timed out after ${timeoutMs}ms`));
		}, timeoutMs);
	});

	try {
		return await Promise.race([promise, timeoutPromise]);
	} finally {
		if (timeoutHandle !== null) {
			window.clearTimeout(timeoutHandle);
		}
	}
}

export class DefaultHttpClient implements HttpClient {
	private readonly browserFetch: typeof window.fetch;

	constructor(browserFetch: typeof window.fetch = window.fetch.bind(window)) {
		this.browserFetch = browserFetch;
	}

	async request(options: HttpRequestOptions): Promise<HttpResponseData> {
		const method = options.method ?? 'GET';
		const responseType = options.responseType ?? 'json';
		const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

		try {
			const requestUrlPromise = requestUrl({
				url: options.url,
				method,
				headers: options.headers,
			});
			const response = await withTimeout(requestUrlPromise, timeoutMs, `requestUrl ${options.url}`);

			return {
				ok: response.status >= 200 && response.status < 300,
				status: response.status,
				statusText: String(response.status),
				headers: response.headers,
				url: options.url,
				data: this.getRequestUrlData(responseType, response),
			};
		} catch {
			const controller = new AbortController();
			const fetchPromise = this.browserFetch(options.url, {
				method,
				headers: options.headers,
				signal: controller.signal,
			});

			const timeoutHandle = window.setTimeout(() => controller.abort(), timeoutMs);
			try {
				const response = await fetchPromise;
				const data = await this.getFetchData(responseType, response);
				return {
					ok: response.ok,
					status: response.status,
					statusText: response.statusText,
					headers: normalizeHeaders(response.headers),
					url: options.url,
					data,
				};
			} finally {
				window.clearTimeout(timeoutHandle);
			}
		}
	}

	private getRequestUrlData(responseType: ResponseType, response: Awaited<ReturnType<typeof requestUrl>>): unknown {
		switch (responseType) {
			case 'json':
				return response.json;
			case 'arrayBuffer':
				return response.arrayBuffer;
			case 'text':
			default:
				return response.text;
		}
	}

	private async getFetchData(responseType: ResponseType, response: Response): Promise<unknown> {
		switch (responseType) {
			case 'json':
				return await response.json();
			case 'arrayBuffer':
				return await response.arrayBuffer();
			case 'text':
			default:
				return await response.text();
		}
	}
}
