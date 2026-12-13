import type { BookRecord } from '../types';
import type { BookSource, SourceContext } from './sourceTypes';
import { buildLikelyNetworkCauses, errorMessage } from '../utils/error';

function extractText(value: unknown): string | null {
	if (typeof value === 'string') {
		return value.trim() || null;
	}
	if (value && typeof value === 'object' && 'value' in value) {
		const inner = (value as { value?: unknown }).value;
		return typeof inner === 'string' ? inner.trim() || null : null;
	}
	return null;
}

function extractSeriesAndVolume(rawTitle: string | null): {
	reihe: string | null;
	band: string | null;
} {
	if (!rawTitle) return { reihe: null, band: null };
	const match = rawTitle.match(/\(([^()]+?)[,\s]+(?:Bd\.?|Band|#)\s*([0-9]+(?:\.[0-9]+)?)\)/i);
	if (!match) return { reihe: null, band: null };
	const seriesRaw = match[1] ?? '';
	const volumeRaw = match[2] ?? '';
	return {
		reihe: seriesRaw.trim() || null,
		band: volumeRaw.trim() || null,
	};
}

export class GoogleBooksSource implements BookSource {
	readonly id = 'googlebooks' as const;

	async fetchByIsbn(isbn: string, context: SourceContext): Promise<Partial<BookRecord>> {
		const keyParam = context.googleApiKey ? `&key=${encodeURIComponent(context.googleApiKey)}` : '';
		const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}${keyParam}`;

		let response;
		try {
			response = await context.http.request({
				url,
				responseType: 'json',
			});
		} catch (error) {
			return {
				rawGoogleBooks: {
					source: this.id,
					url,
					reason: 'Request failed',
					error: errorMessage(error),
					possibleCauses: buildLikelyNetworkCauses(url),
				},
			};
		}

		if (!response.ok || !response.data || typeof response.data !== 'object') {
			return {
				rawGoogleBooks: {
					source: this.id,
					status: response.status,
					statusText: response.statusText,
					reason: `HTTP ${response.status} ${response.statusText}`,
					text: typeof response.data === 'string' ? response.data : null,
					url,
				},
			};
		}

		const data = response.data as {
			items?: Array<{
				volumeInfo?: {
					authors?: string[];
					publisher?: unknown;
					categories?: unknown[];
					pageCount?: unknown;
					printType?: unknown;
					publishedDate?: unknown;
					title?: unknown;
					description?: unknown;
					imageLinks?: {
						thumbnail?: string;
						smallThumbnail?: string;
					};
				};
			}>;
		};
		const item = Array.isArray(data.items) ? data.items[0] : undefined;
		const info = item?.volumeInfo;
		if (!info) {
			return {
				rawGoogleBooks: {
					source: this.id,
					url,
					reason: 'No volumeInfo in Google Books response',
					payload: data,
				},
			};
		}

		const rawCover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
		const coverUrl = rawCover ? rawCover.replace(/^http:\/\//i, 'https://') : null;

		const titel = extractText(info.title);
		const { reihe, band } = extractSeriesAndVolume(titel);

		return {
			autor:
				Array.isArray(info.authors) && info.authors.length > 0
					? info.authors.join(', ')
					: null,
			verlag: extractText(info.publisher),
			genre: Array.isArray(info.categories) ? extractText(info.categories[0]) : null,
			reihe,
			band,
			seitenzahl: typeof info.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : null,
			format: extractText(info.printType),
			erscheinungsdatum: extractText(info.publishedDate),
			titel,
			klappentext: extractText(info.description),
			coverUrl,
			quellen: [this.id],
			rawGoogleBooks: {
				source: this.id,
				url,
				reason: null,
				payload: data,
			},
		};
	}
}
