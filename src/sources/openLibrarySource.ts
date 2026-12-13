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

export class OpenLibrarySource implements BookSource {
	readonly id = 'openlibrary' as const;

	async fetchByIsbn(isbn: string, context: SourceContext): Promise<Partial<BookRecord>> {
		const url = `https://openlibrary.org/api/books.json?bibkeys=ISBN:${encodeURIComponent(isbn)}&jscmd=data&format=json`;
		const rawOpenLibrary: Record<string, unknown> = {
			source: this.id,
			url,
			reason: null,
		};

		let response;
		try {
			response = await context.http.request({ url, responseType: 'json' });
		} catch (error) {
			return {
				rawOpenLibrary: {
					...rawOpenLibrary,
					reason: 'Request failed',
					error: errorMessage(error),
					possibleCauses: buildLikelyNetworkCauses(url),
				},
			};
		}

		if (!response.ok || !response.data || typeof response.data !== 'object') {
			return {
				rawOpenLibrary: {
					...rawOpenLibrary,
					reason: `HTTP ${response.status} ${response.statusText}`,
					status: response.status,
					statusText: response.statusText,
					responseText: typeof response.data === 'string' ? response.data : null,
				},
			};
		}

		const payload = response.data as Record<string, unknown>;
		const key = `ISBN:${isbn}`;
		const editionValue = payload[key];
		if (!editionValue || typeof editionValue !== 'object') {
			return {
				rawOpenLibrary: {
					...rawOpenLibrary,
					reason: `No edition for key ${key}`,
					payload,
				},
			};
		}

		const edition = editionValue as Record<string, unknown>;
		rawOpenLibrary.edition = edition;

		const titel = extractText(edition.title);
		const verlag = Array.isArray(edition.publishers)
			? extractText(edition.publishers[0])
			: null;
		const erscheinungsdatum = extractText(edition.publish_date);
		const seitenzahl =
			typeof edition.number_of_pages === 'number' ? edition.number_of_pages : null;
		const format = extractText(edition.physical_format);

		const authors: string[] = [];
		const authorEntries = Array.isArray(edition.authors) ? (edition.authors as unknown[]) : [];
		for (const authorRef of authorEntries) {
			if (typeof authorRef !== 'object' || authorRef === null) continue;
			const authorKeyValue = (authorRef as Record<string, unknown>).key;
			const authorKey = typeof authorKeyValue === 'string' ? authorKeyValue : null;
			if (!authorKey) continue;
			const authorRes = await context.http.request({
				url: `https://openlibrary.org${authorKey}.json`,
				responseType: 'json',
			});
			if (authorRes.ok && authorRes.data && typeof authorRes.data === 'object') {
				const authorData = authorRes.data as Record<string, unknown>;
				const name = extractText(authorData.name);
				if (name) authors.push(name);
			}
		}

		let klappentext = extractText(edition.description);
		let genre: string | null = Array.isArray(edition.genres)
			? extractText(edition.genres[0])
			: null;

		const workEntries = Array.isArray(edition.works) ? (edition.works as unknown[]) : [];
		const firstWork = workEntries[0];
		const workKey =
			typeof firstWork === 'object' && firstWork !== null
				? extractText((firstWork as Record<string, unknown>).key)
				: null;

		if (workKey) {
			const workRes = await context.http.request({
				url: `https://openlibrary.org${workKey}.json`,
				responseType: 'json',
			});
			if (workRes.ok && workRes.data && typeof workRes.data === 'object') {
				const workData = workRes.data as Record<string, unknown>;
				rawOpenLibrary.work = workData;
				if (!klappentext) {
					klappentext = extractText(workData.description);
				}
				if (!genre && Array.isArray(workData.subjects)) {
					genre = extractText(workData.subjects[0]);
				}
			}
		}

		let coverUrl: string | null = null;
		let rawCoverApi: unknown = {
			source: 'openlibrary-cover',
			url: null,
			reason: 'Cover check not executed',
		};
		const candidateCover = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
		const coverRes = await context.http.request({
			url: candidateCover,
			method: 'HEAD',
			responseType: 'text',
		});

		if (coverRes.ok) {
			const contentLength = Number(coverRes.headers['content-length'] ?? '0');
			rawCoverApi = {
				url: candidateCover,
				ok: true,
				status: coverRes.status,
				contentLength,
			};
			if (contentLength === 0 || contentLength > 100) {
				coverUrl = candidateCover;
			}
		} else {
			rawCoverApi = {
				source: 'openlibrary-cover',
				url: candidateCover,
				ok: false,
				status: coverRes.status,
				reason: 'Non-OK cover response',
			};
		}

		const { reihe, band } = extractSeriesAndVolume(titel);

		return {
			autor: authors.length > 0 ? authors.join(', ') : null,
			verlag,
			genre,
			reihe,
			band,
			seitenzahl,
			format,
			erscheinungsdatum,
			titel,
			klappentext,
			coverUrl,
			quellen: [this.id],
			rawOpenLibrary,
			rawCoverApi,
		};
	}
}
