import { describe, expect, it } from 'vitest';
import { applyBookTemplate, stripIsbnCrawlerCodeBlocks } from '../src/services/templateRenderer';
import type { BookRecord } from '../src/types';

const baseRecord: BookRecord = {
	autor: 'Autor Name',
	verlag: 'Verlag',
	uebersetzung: null,
	genre: 'Fantasy',
	reihe: null,
	band: null,
	isbn: '9781234567890',
	seitenzahl: 300,
	format: 'Hardcover',
	erscheinungsdatum: '2026-01-01',
	kaufpreis: null,
	bezugsquelle: null,
	angefragtAm: '2026-12-13',
	titel: 'Mein Buch',
	klappentext: 'Kurztext',
	coverUrl: 'https://example.com/cover.jpg',
	quellen: ['openlibrary'],
	rawOpenLibrary: {},
	rawGoogleBooks: {},
	rawCoverApi: {},
	rawDnb: {},
	dnbId: null,
	dnbJsonLdUrl: null,
};

describe('template renderer', () => {
	it('replaces placeholders including dashed keys', () => {
		const template = '{{titel}}\n{{cover-url}}\n{{isbn}}';
		const out = applyBookTemplate(template, baseRecord, 'template.md', 'covers/a.jpg');
		expect(out).toContain('Mein Buch');
		expect(out).toContain('![[covers/a.jpg]]');
		expect(out).toContain('9781234567890');
	});

	it('keeps unknown placeholders untouched', () => {
		const template = 'X {{does_not_exist}} Y';
		const out = applyBookTemplate(template, baseRecord, 'template.md', null);
		expect(out).toContain('{{does_not_exist}}');
	});

	it('removes isbn-crawler code blocks from templates', () => {
		const raw = 'A\n```isbn-crawler\n```\nB';
		expect(stripIsbnCrawlerCodeBlocks(raw)).toBe('A\n\nB');
	});
});
