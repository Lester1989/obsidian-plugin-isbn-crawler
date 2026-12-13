export async function requestUrl(): Promise<never> {
	throw new Error('requestUrl not available in unit test environment');
}
