/*
 * Fork: tell stylesheets which Organizr style (dark, light, horizontal) is active.
 *
 * Organizr swaps the #style stylesheet (css/dark.min.css, css/light.min.css...) but
 * leaves no other trace on the page, so themes can't adapt. This mirrors the style
 * name onto <html data-org-style="..."> and keeps it in sync when it changes.
 */
(function () {
	var root = document.documentElement;

	function sync() {
		var link = document.getElementById('style');
		var match = link && /css\/([a-z-]+)(\.min)?\.css/i.exec(link.getAttribute('href') || '');
		root.setAttribute('data-org-style', match ? match[1].toLowerCase() : 'dark');
	}

	sync();
	var link = document.getElementById('style');
	if (link && window.MutationObserver) {
		new MutationObserver(sync).observe(link, { attributes: true, attributeFilter: ['href'] });
	}
})();
