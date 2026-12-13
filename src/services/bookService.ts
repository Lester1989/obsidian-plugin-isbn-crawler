import type { BookRecord, FetchBookOptions } from '../types';
import { ensureValidIsbn } from '../utils/isbn';
import { buildLikelyNetworkCauses, errorMessage } from '../utils/error';
import { OpenLibrarySource } from '../sources/openLibrarySource';
import { GoogleBooksSource } from '../sources/googleBooksSource';
import { DnbSource } from '../sources/dnbSource';
import type { BookSource, SourceContext } from '../sources/sourceTypes';

const defaultSources: BookSource[] = [
	new OpenLibrarySource(),
	new GoogleBooksSource(),
	new DnbSource(),
];

export async function fetchBookByIsbn(
	rawIsbn: string,
	context: SourceContext,
	options?: FetchBookOptions,
	sources: BookSource[] = defaultSources
): Promise<BookRecord> {
	const isbn = ensureValidIsbn(rawIsbn);

	const quellen: Array<'openlibrary' | 'googlebooks' | 'dnb'> = [];

	const sourceData = new Map<string, Partial<BookRecord>>();
	for (const source of sources) {
		const data = await source.fetchByIsbn(isbn, {
			http: context.http,
			googleApiKey: context.googleApiKey,
		}).catch((error): Partial<BookRecord> => {
			const reason = `Unexpected ${source.id} error`;
			if (source.id === 'openlibrary') {
				return {
					rawOpenLibrary: {
						source: source.id,
						isbn,
						reason,
						error: errorMessage(error),
					},
				};
			}
			if (source.id === 'googlebooks') {
				return {
					rawGoogleBooks: {
						source: source.id,
						isbn,
						reason,
						error: errorMessage(error),
					},
				};
			}
			return {
				rawDnb: {
					source: source.id,
					isbn,
					reason: error instanceof Error ? error.message : reason,
					error: String(error),
					possibleCauses: buildLikelyNetworkCauses('https://services.dnb.de/'),
				},
				dnbId: null,
				dnbJsonLdUrl: null,
			};
		});

		sourceData.set(source.id, data);
		if (data.titel || data.autor || data.verlag || data.genre) {
			quellen.push(source.id);
		}
	}

	const ol = sourceData.get('openlibrary') ?? {};
	const gb = sourceData.get('googlebooks') ?? {};
	const dnb = sourceData.get('dnb') ?? {};

	return {
		autor: ol.autor ?? gb.autor ?? dnb.autor ?? null,
		verlag: ol.verlag ?? gb.verlag ?? dnb.verlag ?? null,
		uebersetzung: options?.uebersetzung ?? null,
		genre: ol.genre ?? gb.genre ?? dnb.genre ?? null,
		reihe: ol.reihe ?? gb.reihe ?? dnb.reihe ?? null,
		band: ol.band ?? gb.band ?? dnb.band ?? null,
		isbn,
		seitenzahl: ol.seitenzahl ?? gb.seitenzahl ?? dnb.seitenzahl ?? null,
		format: ol.format ?? gb.format ?? dnb.format ?? null,
		erscheinungsdatum: ol.erscheinungsdatum ?? gb.erscheinungsdatum ?? dnb.erscheinungsdatum ?? null,
		kaufpreis: options?.kaufpreis ?? dnb.kaufpreis ?? null,
		bezugsquelle: options?.bezugsquelle ?? null,
		angefragtAm: options?.angefragtAm ?? null,
		titel: ol.titel ?? gb.titel ?? dnb.titel ?? null,
		klappentext: ol.klappentext ?? gb.klappentext ?? dnb.klappentext ?? null,
		coverUrl:
			ol.coverUrl ??
			gb.coverUrl ??
			`https://portal.dnb.de/opac/mvb/cover?isbn=${encodeURIComponent(isbn)}&size=l`,
		quellen,
		rawOpenLibrary: ol.rawOpenLibrary ?? {
			source: 'openlibrary',
			isbn,
			reason: 'OpenLibrary lookup did not run.',
		},
		rawGoogleBooks: gb.rawGoogleBooks ?? {
			source: 'googlebooks',
			isbn,
			reason: 'Google Books lookup did not run.',
		},
		rawCoverApi: ol.rawCoverApi ?? {
			source: 'openlibrary-cover',
			isbn,
			reason: 'Cover lookup did not run.',
		},
		rawDnb: dnb.rawDnb ?? {
			source: 'dnb',
			isbn,
			reason: 'DNB lookup did not run.',
		},
		dnbId: dnb.dnbId ?? null,
		dnbJsonLdUrl: dnb.dnbJsonLdUrl ?? null,
	};
}
