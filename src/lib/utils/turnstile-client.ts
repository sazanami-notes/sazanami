// クライアント側の Cloudflare Turnstile スクリプト読み込みと、
// サーバー検証エンドポイント（/api/verify/turnstile）の呼び出し。

export type TurnstileApi = {
	render: (container: HTMLElement, options: Record<string, unknown>) => string;
	remove: (widgetId: string) => void;
	reset: (widgetId: string) => void;
};

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise: Promise<void> | null = null;

export function getTurnstileApi(): TurnstileApi | undefined {
	if (typeof window === 'undefined') return undefined;
	return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

/** Turnstile スクリプトを1度だけ読み込む（複数ウィジェットで共有） */
export function loadTurnstileScript(): Promise<void> {
	if (typeof document === 'undefined') {
		return Promise.reject(new Error('document is not available'));
	}
	if (getTurnstileApi()) return Promise.resolve();
	if (scriptPromise) return scriptPromise;

	scriptPromise = new Promise<void>((resolve, reject) => {
		const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
		if (existing) {
			if (getTurnstileApi()) {
				resolve();
				return;
			}
			existing.addEventListener('load', () => resolve());
			existing.addEventListener('error', () => {
				scriptPromise = null;
				reject(new Error('Failed to load Turnstile script'));
			});
			return;
		}

		const script = document.createElement('script');
		script.src = SCRIPT_SRC;
		script.async = true;
		script.defer = true;
		script.onload = () => resolve();
		script.onerror = () => {
			scriptPromise = null;
			reject(new Error('Failed to load Turnstile script'));
		};
		document.head.appendChild(script);
	});

	return scriptPromise;
}

/** トークンをサーバーで検証し、成功時に人間確認Cookieが発行される */
export async function verifyTurnstileTokenClient(token: string): Promise<boolean> {
	if (!token) return false;
	try {
		const res = await fetch('/api/verify/turnstile', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ token })
		});
		if (!res.ok) return false;
		const data = (await res.json()) as { ok?: unknown } | null;
		return data?.ok === true;
	} catch {
		return false;
	}
}
