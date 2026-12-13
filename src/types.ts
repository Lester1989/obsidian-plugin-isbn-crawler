export interface IsbnCrawlerSettings {
	googleApiKey: string;
	downloadCoverImage: boolean;
	coverStorageFolder: string;
	outputFileNameTemplate: string;
	enableOpenLibrarySource: boolean;
	enableGoogleBooksSource: boolean;
	enableDnbSource: boolean;
}

export const DEFAULT_SETTINGS: IsbnCrawlerSettings = {
	googleApiKey: '',
	downloadCoverImage: true,
	coverStorageFolder: '',
	outputFileNameTemplate: '{{titel}} - {{isbn}}',
	enableOpenLibrarySource: true,
	enableGoogleBooksSource: true,
	enableDnbSource: true,
};

export interface BookRecord {
	autor: string | null;
	verlag: string | null;
	uebersetzung: string | null;
	genre: string | null;
	reihe: string | null;
	band: string | null;
	isbn: string;
	seitenzahl: number | null;
	format: string | null;
	erscheinungsdatum: string | null;
	kaufpreis: number | null;
	bezugsquelle: string | null;
	angefragtAm: string | null;
	titel: string | null;
	klappentext: string | null;
	coverUrl: string | null;
	quellen: Array<'openlibrary' | 'googlebooks' | 'dnb'>;
	rawOpenLibrary: unknown;
	rawGoogleBooks: unknown;
	rawCoverApi: unknown;
	rawDnb: unknown;
	dnbId: string | null;
	dnbJsonLdUrl: string | null;
}

export interface FetchBookOptions {
	googleApiKey?: string;
	kaufpreis?: number | null;
	bezugsquelle?: string | null;
	angefragtAm?: string | null;
	uebersetzung?: string | null;
}

export interface DnbJsonLdResult {
	isbn: string;
	dnbId: string;
	jsonLdUrl: string;
	data: unknown;
	blurbText: string | null;
}
