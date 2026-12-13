import { defineConfig } from 'vitest/config';

const obsidianMockPath = new URL('./tests/mocks/obsidian.ts', import.meta.url).pathname;

export default defineConfig({
	test: {
		environment: 'node',
	},
	resolve: {
		alias: {
			obsidian: obsidianMockPath,
		},
	},
});
