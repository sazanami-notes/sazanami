<script lang="ts">
	import { onMount } from 'svelte';
	import { getTurnstileApi, loadTurnstileScript } from '$lib/utils/turnstile-client';

	let {
		siteKey,
		onToken,
		onExpire,
		onError
	}: {
		siteKey: string;
		onToken: (token: string) => void;
		onExpire?: () => void;
		onError?: () => void;
	} = $props();

	let container = $state<HTMLDivElement | undefined>(undefined);
	let widgetId: string | null = null;

	onMount(() => {
		let disposed = false;

		loadTurnstileScript()
			.then(() => {
				if (disposed || !container) return;
				const turnstile = getTurnstileApi();
				if (!turnstile) {
					onError?.();
					return;
				}
				widgetId = turnstile.render(container, {
					sitekey: siteKey,
					callback: (token: string) => onToken(token),
					'expired-callback': () => {
						onToken('');
						onExpire?.();
					},
					'error-callback': () => {
						onToken('');
						onError?.();
					}
				});
			})
			.catch(() => {
				if (!disposed) onError?.();
			});

		return () => {
			disposed = true;
			const api = getTurnstileApi();
			if (api && widgetId) {
				try {
					api.remove(widgetId);
				} catch {
					// ウィジェットが既に破棄されている場合は無視
				}
			}
			widgetId = null;
		};
	});
</script>

<div bind:this={container} class="flex justify-center" data-testid="turnstile-widget"></div>
