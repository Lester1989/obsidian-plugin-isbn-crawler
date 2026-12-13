export function errorMessage(error: unknown): string {
	if (error instanceof Error) return error.message;
	return String(error);
}

export function buildLikelyNetworkCauses(url: string): string[] {
	return [
		`The remote server may block browser-style CORS requests for ${url}.`,
		'DNS, proxy, firewall, or offline network issues can cause fetch failures.',
		'TLS/certificate validation can fail in Electron runtime environments.',
		'Temporary service-side rate limits or downtime may interrupt requests.',
	];
}
