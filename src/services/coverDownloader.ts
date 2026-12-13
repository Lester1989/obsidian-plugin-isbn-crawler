import type { Plugin } from 'obsidian';
import type { HttpClient } from '../http/httpClient';

const DEFAULT_MAX_COVER_BYTES = 10 * 1024 * 1024;

const HTML_MARKERS = [
	'<!doctype html',
	'<html',
	'<body',
	'<head',
	'cf-browser-verification',
	'captcha',
	'access denied',
];

function dirname(path: string): string {
	const parts = path.split('/');
	parts.pop();
	return parts.join('/');
}

function extensionFromContentType(contentType: string | null): string {
	if (!contentType) return 'jpg';
	const normalized = contentType.toLowerCase();
	if (normalized.includes('image/png')) return 'png';
	if (normalized.includes('image/webp')) return 'webp';
	if (normalized.includes('image/gif')) return 'gif';
	if (normalized.includes('image/jpeg')) return 'jpg';
	if (normalized.includes('image/jpg')) return 'jpg';
	return 'jpg';
}

function extensionFromUrl(url: string): string {
	const clean = url.split('?')[0] ?? '';
	const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
	if (!match) return 'jpg';
	const ext = match[1]?.toLowerCase() ?? 'jpg';
	if (ext === 'jpeg') return 'jpg';
	if (ext === 'jpg' || ext === 'png' || ext === 'gif' || ext === 'webp') return ext;
	return 'jpg';
}

function getUniqueBinaryPath(plugin: Plugin, basePathWithoutExt: string, extension: string): string {
	let candidate = `${basePathWithoutExt}.${extension}`;
	let index = 1;
	while (plugin.app.vault.getAbstractFileByPath(candidate)) {
		candidate = `${basePathWithoutExt}-${index}.${extension}`;
		index += 1;
	}
	return candidate;
}

export interface CoverDownloadResult {
	filePath: string | null;
	reason: string | null;
}

function startsWithBytes(buffer: Uint8Array, signature: number[]): boolean {
	if (buffer.length < signature.length) return false;
	for (let i = 0; i < signature.length; i += 1) {
		if (buffer[i] !== signature[i]) return false;
	}
	return true;
}

function looksLikeHtmlDocument(buffer: ArrayBuffer): boolean {
	const sniffLength = Math.min(buffer.byteLength, 1024);
	const sample = new TextDecoder('utf-8', { fatal: false }).decode(buffer.slice(0, sniffLength));
	const normalized = sample.trimStart().toLowerCase();
	return HTML_MARKERS.some((marker) => normalized.includes(marker));
}

function hasExpectedImageSignature(contentType: string, buffer: ArrayBuffer): boolean {
	const bytes = new Uint8Array(buffer);
	const normalized = contentType.toLowerCase();

	if (normalized.includes('image/jpeg') || normalized.includes('image/jpg')) {
		return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
	}

	if (normalized.includes('image/png')) {
		return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47]);
	}

	if (normalized.includes('image/gif')) {
		return startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38]);
	}

	if (normalized.includes('image/webp')) {
		return startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]);
	}

	if (normalized.includes('image/svg+xml')) {
		return !looksLikeHtmlDocument(buffer);
	}

	return true;
}

export async function downloadCoverToVault(
	plugin: Plugin,
	http: HttpClient,
	coverUrl: string,
	outputMarkdownPath: string,
	isbn: string,
	storageFolder: string,
	maxBytes: number = DEFAULT_MAX_COVER_BYTES
): Promise<CoverDownloadResult> {
	const response = await http.request({
		url: coverUrl,
		responseType: 'arrayBuffer',
		headers: {
			Accept: 'image/*,*/*',
		},
	});

	if (!response.ok) {
		return { filePath: null, reason: `Cover download failed: HTTP ${response.status}` };
	}

	const contentType = response.headers['content-type'] ?? null;
	if (!contentType || !contentType.toLowerCase().startsWith('image/')) {
		return {
			filePath: null,
			reason: `Cover rejected: unsupported content type (${contentType ?? 'unknown'}).`,
		};
	}

	if (!(response.data instanceof ArrayBuffer)) {
		return { filePath: null, reason: 'Cover rejected: response body is not binary image data.' };
	}

	if (response.data.byteLength === 0) {
		return { filePath: null, reason: 'Cover rejected: downloaded image is empty.' };
	}

	if (looksLikeHtmlDocument(response.data)) {
		return { filePath: null, reason: null };
	}

	if (!hasExpectedImageSignature(contentType, response.data)) {
		return { filePath: null, reason: null };
	}

	if (response.data.byteLength > maxBytes) {
		return {
			filePath: null,
			reason: `Cover rejected: image is too large (${response.data.byteLength} bytes).`,
		};
	}

	const extFromType = extensionFromContentType(contentType);
	const extFromUrl = extensionFromUrl(coverUrl);
	const extension = extFromType || extFromUrl;

	const folderFromOutput = dirname(outputMarkdownPath);
	const targetFolder = storageFolder.trim() || folderFromOutput;
	const basePathWithoutExt = targetFolder
		? `${targetFolder}/buch-${isbn}-cover`
		: `buch-${isbn}-cover`;
	const coverPath = getUniqueBinaryPath(plugin, basePathWithoutExt, extension);

	await plugin.app.vault.createBinary(coverPath, response.data);
	return { filePath: coverPath, reason: null };
}
