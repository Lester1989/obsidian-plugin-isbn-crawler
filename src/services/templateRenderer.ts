import type { BookRecord } from '../types';

const PLACEHOLDER_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;

const AVAILABLE_PLACEHOLDERS = [
	'autor',
	'verlag',
	'uebersetzung',
	'genre',
	'reihe',
	'band',
	'isbn',
	'seitenzahl',
	'format',
	'erscheinungsdatum',
	'kaufpreis',
	'bezugsquelle',
	'angefragt_am',
	'titel',
	'klappentext',
	'cover_url',
	'cover_embed',
	'cover_local_path',
	'cover_remote_url',
	'quellen',
	'template_path',
] as const;

function renderPlaceholderValue(value: string | number | null): string {
	if (value === null) return '';
	if (typeof value === 'string') return value.trim();
	return String(value);
}

function normalizePlaceholderKey(key: string): string {
	return key.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function getAvailablePlaceholders(): string[] {
	return [...AVAILABLE_PLACEHOLDERS];
}

export function buildBookPlaceholderMap(
	record: BookRecord,
	sourceFilePath: string,
	coverLocalPath: string | null
): Record<string, string> {
	const quellen = record.quellen.length > 0 ? record.quellen.join(', ') : '';
	const coverEmbed = coverLocalPath ? `![[${coverLocalPath}]]` : '';
	const placeholderValues: Record<string, string | number | null> = {
		autor: record.autor,
		verlag: record.verlag,
		uebersetzung: record.uebersetzung,
		genre: record.genre,
		reihe: record.reihe,
		band: record.band,
		isbn: record.isbn,
		seitenzahl: record.seitenzahl,
		format: record.format,
		erscheinungsdatum: record.erscheinungsdatum,
		kaufpreis: record.kaufpreis,
		bezugsquelle: record.bezugsquelle,
		angefragt_am: record.angefragtAm,
		titel: record.titel,
		klappentext: record.klappentext,
		cover_url: coverEmbed,
		cover_embed: coverEmbed,
		cover_local_path: coverLocalPath,
		cover_remote_url: record.coverUrl,
		quellen,
		template_path: sourceFilePath,
	};

	const map: Record<string, string> = {};
	for (const [key, value] of Object.entries(placeholderValues)) {
		const rendered = renderPlaceholderValue(value);
		map[key] = rendered;
		map[key.replace(/_/g, '-')] = rendered;
	}

	return map;
}

export function stripIsbnCrawlerCodeBlocks(markdown: string): string {
	return markdown.replace(/^```isbn-crawler[\s\S]*?^```\s*$/gim, '').trim();
}

export function renderTemplateString(template: string, placeholders: Record<string, string>): string {
	return template.replace(PLACEHOLDER_PATTERN, (fullMatch, rawKey: string): string => {
		const key = normalizePlaceholderKey(rawKey);
		if (!(key in placeholders)) return fullMatch;
		return placeholders[key] ?? fullMatch;
	});
}

export function applyBookTemplate(
	template: string,
	record: BookRecord,
	sourceFilePath: string,
	coverLocalPath: string | null
): string {
	const placeholders = buildBookPlaceholderMap(record, sourceFilePath, coverLocalPath);
	const replaced = renderTemplateString(template, placeholders);
	return `${replaced.trim()}\n`;
}
