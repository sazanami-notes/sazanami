// app.html にインラインで書いていた初期化処理。
// CSP（script-src 'self' + nonce方式）は app.html のインラインscriptに nonce を付けられず
// ブラウザにブロックされるため、外部ファイルにして 'self' で許可させる。
// 参照: src/app.html
(function () {
	try {
		var theme = localStorage.getItem('theme');
		if (theme) document.documentElement.setAttribute('data-theme', theme);
	} catch {
		// localStorage が使えない環境（プライベートモード等）ではテーマ復元をあきらめる
	}

	if ('serviceWorker' in navigator) {
		window.addEventListener('load', function () {
			navigator.serviceWorker
				.register('/service-worker.js')
				.then(function (registration) {
					console.log('Service Worker registered with scope:', registration.scope);
				})
				.catch(function (error) {
					console.error('Service Worker registration failed:', error);
				});
		});
	}
})();
