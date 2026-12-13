import { describe, expect, it, vi } from 'vitest';

if (typeof window === 'undefined') {
	vi.stubGlobal('window', {
		setTimeout,
		clearTimeout,
	});
}

vi.mock('obsidian', () => ({
	requestUrl: async () => {
		throw new Error('requestUrl unavailable in unit tests');
	},
}));

import { withTimeout } from '../src/http/httpClient';

describe('withTimeout', () => {
	it('rejects when timeout elapses first', async () => {
		await expect(
			withTimeout(
				new Promise(() => {}),
				1,
				'test-call'
			)
		).rejects.toThrow('timed out');
	});

	it('resolves when promise is fast enough', async () => {
		await expect(withTimeout(Promise.resolve('ok'), 1000, 'test-call')).resolves.toBe('ok');
	});
});
