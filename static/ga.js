// Google Analytics 4 — 生産環境（sazanami-note.app）だけで読み込む。
// dev / beta では計測しない（審査中・テストのノイズを混ぜないため）。
// CSP は svelte.config.js の csp.directives で googletagmanager / google-analytics を許可している。
(function () {
	if (location.hostname !== 'sazanami-note.app') return;

	var id = 'G-TC4W27MBQB';
	window.dataLayer = window.dataLayer || [];
	window.gtag = function () {
		window.dataLayer.push(arguments);
	};
	window.gtag('js', new Date());
	window.gtag('config', id);

	var s = document.createElement('script');
	s.async = true;
	s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
	document.head.appendChild(s);
})();
