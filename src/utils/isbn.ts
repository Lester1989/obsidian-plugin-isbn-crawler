export function normalizeIsbn(rawIsbn: string): string {
	return rawIsbn.replace(/[^0-9Xx]/g, '').toUpperCase();
}

export function ensureValidIsbn(rawIsbn: string): string {
	const isbn = normalizeIsbn(rawIsbn);
	if (isbn.length !== 10 && isbn.length !== 13) {
		throw new Error('Ungueltige ISBN. Bitte ISBN-10 oder ISBN-13 eingeben.');
	}
	return isbn;
}
