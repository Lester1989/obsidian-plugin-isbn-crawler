import type { BookRecord } from '../types';
import type { HttpClient } from '../http/httpClient';

export type SourceId = 'openlibrary' | 'googlebooks' | 'dnb';

export interface SourceContext {
	http: HttpClient;
	googleApiKey?: string;
}

export interface BookSource {
	readonly id: SourceId;
	fetchByIsbn(isbn: string, context: SourceContext): Promise<Partial<BookRecord>>;
}
