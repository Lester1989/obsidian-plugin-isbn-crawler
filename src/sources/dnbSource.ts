import type { BookRecord, DnbJsonLdResult } from '../types';
import type { BookSource, SourceContext } from './sourceTypes';
import { buildLikelyNetworkCauses, errorMessage } from '../utils/error';

interface DnbSruTrace {
	url: string;
	transport: 'http';
	ok: boolean;
	status: number;
	statusText: string;
	responseText: string;
	dnbId: string | null;
	error: string | null;
}

interface DnbJsonLdTrace {
	url: string;
	transport: 'http';
	ok: boolean;
	status: number;
	statusText: string;
	data: unknown;
	error: string | null;
}

interface DnbTrace {
	source: 'dnb';
	isbn: string;
	reason: string | null;
	possibleCauses: string[];
	sru: DnbSruTrace;
	jsonLd: DnbJsonLdTrace | null;
	blurb: DnbJsonLdTrace | null;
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

function parseDnbText(value: unknown): string | null {
	if (typeof value === 'string') {
		return value.trim() || null;
	}
	if (Array.isArray(value)) {
		for (const item of value) {
			const parsed = parseDnbText(item);
			if (parsed) return parsed;
		}
		return null;
	}
	if (value && typeof value === 'object') {
		const asRecord = value as Record<string, unknown>;
		const valueText = parseDnbText(asRecord['@value']);
		if (valueText) return valueText;
		return parseDnbText(asRecord.name);
	}
	return null;
}

function parseDnbPrice(value: unknown): number | null {
	const text = parseDnbText(value);
	if (!text) return null;
	const match = text.match(/(?:EUR|CHF|USD)\s*([0-9]+(?:[.,][0-9]{1,2})?)/i);
	if (!match) return null;
	const numeric = match[1]?.replace(',', '.');
	if (!numeric) return null;
	const parsed = Number(numeric);
	return Number.isFinite(parsed) ? parsed : null;
}

function extractLiteralFromProperty(node: Record<string, unknown>, key: string): string | null {
	return parseDnbText(node[key]);
}

function extractIdFromProperty(node: Record<string, unknown>, key: string): string | null {
	const raw = node[key];
	if (!Array.isArray(raw)) return null;
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const id = (item as Record<string, unknown>)['@id'];
		if (typeof id === 'string' && id.trim()) return id;
	}
	return null;
}

function splitCitationSeriesAndBand(citation: string | null): { reihe: string | null; band: string | null } {
	if (!citation) return { reihe: null, band: null };
	const parts = citation.split(';').map((part) => part.trim()).filter(Boolean);
	if (parts.length === 0) return { reihe: null, band: null };
	const reihe = parts[0] ?? null;
	const band = parts[1] ?? null;
	return { reihe, band };
}

function stripHtml(value: string): string {
	return value
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<style[\s\S]*?<\/style>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/gi, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function parseDnbNumber(value: unknown): number | null {
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	const text = parseDnbText(value);
	if (!text) return null;
	const match = text.match(/[0-9]+/);
	if (!match) return null;
	const parsed = Number(match[0]);
	return Number.isFinite(parsed) ? parsed : null;
}

function getDnbPrimaryNode(data: unknown): Record<string, unknown> | null {
	if (!data || typeof data !== 'object') return null;

	const graphEntries: unknown[] = Array.isArray(data)
		? (data as unknown[])
		: (() => {
			const root = data as Record<string, unknown>;
			const graph = root['@graph'];
			return Array.isArray(graph) ? (graph as unknown[]) : [root];
		})();

	for (const node of graphEntries) {
		if (!node || typeof node !== 'object') continue;
		const typedNode = node as Record<string, unknown>;
		const typeValue = typedNode['@type'];
		const typeText = parseDnbText(typeValue)?.toLowerCase() ?? '';
		if (
			typeText.includes('book') ||
			typeText.includes('publication') ||
			typeText.includes('document')
		) {
			return typedNode;
		}
	}

	for (const node of graphEntries) {
		if (!node || typeof node !== 'object') continue;
		const typedNode = node as Record<string, unknown>;
		const id = typedNode['@id'];
		if (typeof id === 'string' && /^https:\/\/d-nb\.info\//i.test(id)) {
			return typedNode;
		}
	}

	const first = graphEntries[0];
	return first && typeof first === 'object' ? (first as Record<string, unknown>) : null;
}

function mapDnbToBookRecord(isbn: string, result: DnbJsonLdResult): Partial<BookRecord> {
	const node = getDnbPrimaryNode(result.data);
	if (!node) {
		return {
			quellen: ['dnb'],
			rawDnb: result,
			dnbId: result.dnbId,
			dnbJsonLdUrl: result.jsonLdUrl,
			klappentext: result.blurbText,
		};
	}

	const graphEntries = Array.isArray(result.data)
		? (result.data as unknown[])
		: ((result.data as Record<string, unknown>)['@graph'] as unknown[] | undefined) ?? [];
	const nodes = graphEntries.filter(
		(item): item is Record<string, unknown> => !!item && typeof item === 'object'
	);
	const byId = new Map<string, Record<string, unknown>>();
	for (const item of nodes) {
		const id = item['@id'];
		if (typeof id === 'string' && id.trim()) {
			byId.set(id, item);
		}
	}

	const titel =
		extractLiteralFromProperty(node, 'http://purl.org/dc/elements/1.1/title') ??
		extractLiteralFromProperty(node, 'http://rdaregistry.info/Elements/u/P60327') ??
		extractLiteralFromProperty(node, 'http://purl.org/dc/terms/title') ??
		parseDnbText(node.title) ??
		parseDnbText(node.name);

	const autor =
		extractLiteralFromProperty(node, 'http://rdaregistry.info/Elements/u/P60327') ??
		extractLiteralFromProperty(node, 'http://purl.org/dc/terms/creator') ??
		parseDnbText(node.creator) ??
		parseDnbText(node.author);

	const verlag =
		extractLiteralFromProperty(node, 'http://purl.org/dc/elements/1.1/publisher') ??
		extractLiteralFromProperty(node, 'http://rdaregistry.info/Elements/u/P60333') ??
		parseDnbText(node.publisher);

	const genreRef = extractIdFromProperty(node, 'http://schema.org/genre');
	const genreNode = genreRef ? byId.get(genreRef) : undefined;
	const genre =
		(genreNode
			? extractLiteralFromProperty(genreNode, 'http://www.w3.org/2004/02/skos/core#prefLabel')
			: null) ??
		extractLiteralFromProperty(node, 'http://www.w3.org/2004/02/skos/core#prefLabel') ??
		parseDnbText(node.genre) ??
		parseDnbText(node.about) ??
		parseDnbText(node.subject);

	const erscheinungsdatum =
		extractLiteralFromProperty(node, 'http://purl.org/dc/terms/issued') ??
		extractLiteralFromProperty(node, 'http://rdaregistry.info/Elements/u/P60163') ??
		parseDnbText(node.datePublished) ??
		parseDnbText(node.issued);

	const klappentext = result.blurbText ?? parseDnbText(node.description) ?? parseDnbText(node.abstract);

	const format =
		extractLiteralFromProperty(node, 'http://purl.org/dc/terms/medium') ??
		extractLiteralFromProperty(node, 'http://purl.org/ontology/bibo/edition') ??
		parseDnbText(node.bookFormat) ??
		parseDnbText(node.medium);

	const seitenzahl =
		parseDnbNumber(extractLiteralFromProperty(node, 'http://iflastandards.info/ns/isbd/elements/P1053')) ??
		parseDnbNumber(node.numberOfPages) ??
		parseDnbNumber(node.extent);

	const citation = extractLiteralFromProperty(node, 'http://purl.org/dc/terms/bibliographicCitation');
	const citationSplit = splitCitationSeriesAndBand(citation);
	const inferredBandFromTitle = extractSeriesAndVolume(titel).band;
	const reihe = citationSplit.reihe;
	const band = citationSplit.band ?? inferredBandFromTitle;

	const kaufpreis =
		parseDnbPrice(extractLiteralFromProperty(node, 'http://rdaregistry.info/Elements/u/P60521')) ?? null;

	return {
		autor,
		verlag,
		genre,
		reihe,
		band,
		isbn,
		seitenzahl,
		format,
		erscheinungsdatum,
		kaufpreis,
		titel,
		klappentext,
		quellen: ['dnb'],
		rawDnb: result,
		dnbId: result.dnbId,
		dnbJsonLdUrl: result.jsonLdUrl,
	};
}

async function getDnbSruTrace(isbn: string, context: SourceContext): Promise<DnbSruTrace> {
	const cleanIsbn = isbn.replace(/[^0-9X]/gi, '');
	const sruUrl = `https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=isbn%3D${cleanIsbn}&recordSchema=MARC21-xml`;

	try {
		const response = await context.http.request({ url: sruUrl, responseType: 'text' });
		const responseText = typeof response.data === 'string' ? response.data : '';
		const match = responseText.match(/<controlfield[^>]*tag=["']001["'][^>]*>([^<]+)<\/controlfield>/i);
		const dnbId = match?.[1]?.trim() || null;

		return {
			url: sruUrl,
			transport: 'http',
			ok: response.ok,
			status: response.status,
			statusText: response.statusText,
			responseText,
			dnbId,
			error: null,
		};
	} catch (error) {
		return {
			url: sruUrl,
			transport: 'http',
			ok: false,
			status: 0,
			statusText: 'NETWORK_ERROR',
			responseText: '',
			dnbId: null,
			error: errorMessage(error),
		};
	}
}

async function fetchDnbJsonLdWithTrace(dnbId: string, context: SourceContext): Promise<DnbJsonLdTrace> {
	const url = `https://d-nb.info/${encodeURIComponent(dnbId)}/about/lds.jsonld`;
	try {
		const response = await context.http.request({
			url,
			headers: {
				Accept: 'application/ld+json, application/json',
			},
			responseType: 'json',
		});
		return {
			url,
			transport: 'http',
			ok: response.ok,
			status: response.status,
			statusText: response.statusText,
			data: response.data,
			error: response.ok ? null : `DNB JSON-LD Fehler: ${response.status}`,
		};
	} catch (error) {
		return {
			url,
			transport: 'http',
			ok: false,
			status: 0,
			statusText: 'NETWORK_ERROR',
			data: null,
			error: errorMessage(error),
		};
	}
}

async function fetchDnbBlurbWithTrace(dnbId: string, context: SourceContext): Promise<DnbJsonLdTrace> {
	const url = `https://services.dnb.de/plus/idn/${encodeURIComponent(dnbId)}/blurb`;
	try {
		const response = await context.http.request({
			url,
			headers: {
				Accept: 'text/plain, text/html, */*',
			},
			responseType: 'text',
		});
		return {
			url,
			transport: 'http',
			ok: response.ok,
			status: response.status,
			statusText: response.statusText,
			data: response.data,
			error: response.ok ? null : `DNB blurb Fehler: ${response.status}`,
		};
	} catch (error) {
		return {
			url,
			transport: 'http',
			ok: false,
			status: 0,
			statusText: 'NETWORK_ERROR',
			data: null,
			error: errorMessage(error),
		};
	}
}

async function fetchBookJsonLdByIsbn(
	isbn: string,
	context: SourceContext
): Promise<{
	result: DnbJsonLdResult | null;
	trace: DnbTrace;
}> {
	const normalizedIsbn = isbn.replace(/[^0-9X]/gi, '');
	const sru = await getDnbSruTrace(normalizedIsbn, context);

	if (!sru.ok) {
		return {
			result: null,
			trace: {
				source: 'dnb',
				isbn: normalizedIsbn,
				reason: `SRU request failed: ${sru.status} ${sru.statusText}`,
				possibleCauses: buildLikelyNetworkCauses(sru.url),
				sru,
				jsonLd: null,
				blurb: null,
			},
		};
	}

	if (!sru.dnbId) {
		return {
			result: null,
			trace: {
				source: 'dnb',
				isbn: normalizedIsbn,
				reason: 'No DNB ID found in SRU response (controlfield 001 missing).',
				possibleCauses: [],
				sru,
				jsonLd: null,
				blurb: null,
			},
		};
	}

	const jsonLd = await fetchDnbJsonLdWithTrace(sru.dnbId, context);
	if (!jsonLd.ok || jsonLd.data === null) {
		return {
			result: null,
			trace: {
				source: 'dnb',
				isbn: normalizedIsbn,
				reason: jsonLd.error ?? 'JSON-LD response was empty.',
				possibleCauses: buildLikelyNetworkCauses(jsonLd.url),
				sru,
				jsonLd,
				blurb: null,
			},
		};
	}

	const blurb = await fetchDnbBlurbWithTrace(sru.dnbId, context);
	const blurbText = typeof blurb.data === 'string' ? stripHtml(blurb.data) || null : null;

	const result: DnbJsonLdResult = {
		isbn: normalizedIsbn,
		dnbId: sru.dnbId,
		jsonLdUrl: jsonLd.url,
		data: jsonLd.data,
		blurbText,
	};

	return {
		result,
		trace: {
			source: 'dnb',
			isbn: normalizedIsbn,
			reason: blurb.ok ? null : blurb.error ?? 'Blurb response was not available.',
			possibleCauses: [],
			sru,
			jsonLd,
			blurb,
		},
	};
}

export class DnbSource implements BookSource {
	readonly id = 'dnb' as const;

	async fetchByIsbn(isbn: string, context: SourceContext): Promise<Partial<BookRecord>> {
		const lookup = await fetchBookJsonLdByIsbn(isbn, context);
		if (!lookup.result) {
			return {
				rawDnb: lookup.trace,
				dnbId: lookup.trace.sru.dnbId,
				dnbJsonLdUrl: lookup.trace.jsonLd?.url ?? null,
			};
		}

		return {
			...mapDnbToBookRecord(isbn, lookup.result),
			rawDnb: {
				...lookup.trace,
				result: lookup.result,
			},
		};
	}
}
