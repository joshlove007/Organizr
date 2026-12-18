/*
 * Fork: say so when a homepage widget can't load.
 *
 * When a homepage item's API call fails (the app is down, the URL or API key is wrong),
 * Organizr only logs it and the widget sits empty or spinning. This puts a short notice
 * at the top of that widget instead, and removes it again once a call succeeds.
 * Admins also see the error and where to fix it; other users only see that the app
 * can't be reached.
 */
(function () {
	'use strict';

	var HOMEPAGE_CALL = /api\/v2\/homepage\/([a-z0-9_-]+)\//i;

	function widgetFor(item) {
		var wanted = 'homepageorder' + item.toLowerCase();
		var all = document.querySelectorAll('[id^="homepageOrder"]');
		for (var i = 0; i < all.length; i++) {
			if (all[i].id.toLowerCase() === wanted) {
				return all[i];
			}
		}
		return null;
	}

	function isAdmin() {
		return !!(window.activeInfo && activeInfo.user && Number(activeInfo.user.groupID) <= 1);
	}

	function errorText(xhr) {
		var message = '';
		try {
			message = (xhr.responseJSON || JSON.parse(xhr.responseText)).response.message || '';
		} catch (e) {}
		if (!message && xhr.status) {
			message = 'HTTP ' + xhr.status + (xhr.statusText ? ' ' + xhr.statusText : '');
		}
		return message;
	}

	function showNotice(widget, xhr) {
		var name = widget.id.replace(/^homepageOrder/, '') || 'This app';
		var notice = widget.querySelector(':scope > .fork-widget-error');
		if (!notice) {
			notice = document.createElement('div');
			notice.className = 'fork-widget-error';
			notice.setAttribute('role', 'status');
			widget.insertBefore(notice, widget.firstChild);
		}
		var html = '<i class="mdi mdi-alert-circle-outline"></i><div><strong></strong>';
		if (isAdmin()) {
			html += '<span class="fork-widget-error-detail"></span><span class="fork-widget-error-hint">Check that it is running, and its address and API key under Settings &gt; Tab Editor &gt; Homepage Items.</span>';
		}
		notice.innerHTML = html + '</div>';
		notice.querySelector('strong').textContent = "Can't reach " + name + ' right now.';
		var detail = notice.querySelector('.fork-widget-error-detail');
		if (detail) {
			detail.textContent = errorText(xhr);
		}
	}

	$(document).ajaxError(function (event, xhr, settings) {
		var match = HOMEPAGE_CALL.exec((settings && settings.url) || '');
		// Organizr aborts a call when it starts the same one again; that isn't a failure
		if (!match || xhr.statusText === 'abort') {
			return;
		}
		var widget = widgetFor(match[1]);
		if (widget) {
			showNotice(widget, xhr);
		}
	});

	$(document).ajaxSuccess(function (event, xhr, settings) {
		var match = HOMEPAGE_CALL.exec((settings && settings.url) || '');
		var widget = match && widgetFor(match[1]);
		var notice = widget && widget.querySelector(':scope > .fork-widget-error');
		if (notice) {
			notice.remove();
		}
	});
})();
