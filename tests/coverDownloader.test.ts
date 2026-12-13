import { describe, expect, it } from 'vitest';
import { downloadCoverToVault } from '../src/services/coverDownloader';
import type { HttpClient } from '../src/http/httpClient';

function pluginMock() {
	let lastPath = '';
	let lastData: ArrayBuffer | null = null;
	return {
		plugin: {
			app: {
				vault: {
					getAbstractFileByPath: () => null,
					createBinary: async (path: string, data: ArrayBuffer) => {
						lastPath = path;
						lastData = data;
					},
				},
			},
		},
		getState: () => ({ lastPath, lastData }),
	};
}

describe('cover downloader', () => {
	it('treats html challenge page as no-cover-found', async () => {
		const htmlPayload = '<!doctype html><html><head><title>challenge</title></head><body>captcha</body></html>';
		const http: HttpClient = {
			request: async () => ({
				ok: true,
				status: 200,
				statusText: 'OK',
				headers: { 'content-type': 'image/jpeg' },
				url: 'https://x',
				data: new TextEncoder().encode(htmlPayload).buffer,
			}),
		};
		const mock = pluginMock();
		const result = await downloadCoverToVault(
			mock.plugin as never,
			http,
			'https://x/protected.jpg',
			'books/note.md',
			'978',
			''
		);
		expect(result.filePath).toBeNull();
		expect(result.reason).toBeNull();
		expect(mock.getState().lastData).toBeNull();
	});

	it('rejects non-image content type', async () => {
		const http: HttpClient = {
			request: async () => ({
				ok: true,
				status: 200,
				statusText: 'OK',
				headers: { 'content-type': 'text/html' },
				url: 'https://x',
				data: new Uint8Array([1, 2, 3]).buffer,
			}),
		};
		const { plugin } = pluginMock();
		const result = await downloadCoverToVault(plugin as never, http, 'https://x', 'note.md', '978', '');
		expect(result.filePath).toBeNull();
		expect(result.reason).toContain('unsupported content type');
	});

	it('writes image to vault when valid', async () => {
		const jpegLikeBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
		const http: HttpClient = {
			request: async () => ({
				ok: true,
				status: 200,
				statusText: 'OK',
				headers: { 'content-type': 'image/jpeg' },
				url: 'https://x',
				data: jpegLikeBytes.buffer,
			}),
		};
		const mock = pluginMock();
		const result = await downloadCoverToVault(
			mock.plugin as never,
			http,
			'https://x/a.jpg',
			'books/note.md',
			'978',
			''
		);
		expect(result.filePath).toContain('books/buch-978-cover.jpg');
		expect(result.reason).toBeNull();
		expect(mock.getState().lastData).not.toBeNull();
	});
});
