/*
 * Fork: say so when a homepage widget can't load.
 *
 * When a homepage item's data request fails (the app is down, the URL or API key is wrong),
 * Organizr only logs it and the widget sits empty or on "Loading...". This puts a short notice
 * at the top of that widget instead, and clears it once that same request succeeds again.
 * Admins also see the error and where to fix it; other users only see that the app can't be
 * reached.
 *
 * Only the GET requests each widget uses to load its data are watched (listed in ROUTES), so a
 * failed user action, like a duplicate media request, isn't reported as an outage. A few items
 * (HealthChecks with tags, the Sonarr queue) answer 200 with an empty list when the app is down;
 * those can't be told apart from "nothing to show" here, so they get no notice.
 *
 * The API only sends error details to admins (api/v2/routes/fork-homepage-errors.php), so other
 * users see a generic message there too.
 */
(function () {
	'use strict';

	var HOMEPAGE_CALL = /api\/v2\/homepage\/([^?#]*)/i;
	var DOWNLOADERS = 'sabnzbd|nzbget|transmission|qbittorrent|deluge|rtorrent|utorrent|jdownloader|sonarr|radarr';
	var NAMES = {
		sabnzbd: 'SABnzbd', nzbget: 'NZBGet', transmission: 'Transmission', qbittorrent: 'qBittorrent',
		deluge: 'Deluge', rtorrent: 'rTorrent', utorrent: 'uTorrent', jdownloader: 'JDownloader',
		sonarr: 'Sonarr', radarr: 'Radarr', plex: 'Plex', emby: 'Emby', jellyfin: 'Jellyfin',
		ombi: 'Ombi', overseerr: 'Overseerr'
	};

	function byId(id) {
		var exact = document.getElementById(id);
		if (exact) {
			return exact;
		}
		// Organizr mixes cases in ids (homepageOrderqBittorrent, combined-qBittorrent)
		var wanted = id.toLowerCase();
		var all = document.querySelectorAll('[id]');
		for (var i = 0; i < all.length; i++) {
			// getAttribute, not .id: a form with an input named "id" (homepage item editors) returns
			// that input from .id
			if (String(all[i].getAttribute('id')).toLowerCase() === wanted) {
				return all[i];
			}
		}
		return null;
	}

	function homepageItem(suffix) {
		return function () {
			return byId('homepageOrder' + suffix);
		};
	}

	// Load route (path after api/v2/homepage/, no query) => widget container and app name.
	// "tagged" routes are shared with other features, so only requests made by the widget's own
	// loader (see tagLoader) count.
	var ROUTES = [
		{ path: /^pihole\/stats$/, name: 'Pi-hole', widget: homepageItem('Pihole') },
		{ path: /^adguard\/stats$/, name: 'AdGuard Home', widget: homepageItem('AdGuard') },
		{ path: /^healthchecks(\/[^/]+)?$/, name: 'HealthChecks', tagged: true, widget: homepageItem('healthchecks') },
		{ path: /^unifi\/data$/, name: 'UniFi', widget: homepageItem('unifi') },
		{ path: /^calendar$/, name: 'the calendar sources', widget: homepageItem('calendar') },
		{ path: /^tautulli\/data$/, name: 'Tautulli', widget: homepageItem('tautulli') },
		{ path: /^weather\/data$/, name: 'the weather service', widget: homepageItem('WeatherAndAir') },
		{ path: /^monitorr\/data$/, name: 'Monitorr', widget: homepageItem('Monitorr'), failedWith200: function (m, response) {
			return !(response && response.data);
		} },
		{ path: /^kuma\/data$/, name: 'Uptime Kuma', widget: homepageItem('UptimeKuma') },
		{ path: /^prompage\/data$/, name: 'PromPage', widget: homepageItem('PromPage') },
		{ path: /^speedtest\/data$/, name: 'Speedtest', widget: homepageItem('Speedtest') },
		{ path: /^netdata\/data$/, name: 'Netdata', widget: homepageItem('Netdata') },
		{ path: /^octoprint\/data$/, name: 'OctoPrint', widget: homepageItem('Octoprint') },
		{ path: /^embylivetvtracker\/(stats|activity)$/, name: 'Emby', widget: homepageItem('EmbyLiveTVTracker') },
		// Only the native JellyStat view makes this request, and it renders its own container
		{ path: /^jellystat$/, name: 'JellyStat', widget: function () {
			return byId('renderJellyStatNative') || byId('homepageOrderJellyStat');
		} },
		{ path: /^(ombi|overseerr)\/requests$/, widget: function (m) { return byId('homepageOrder' + m[1]); } },
		{ path: /^(plex|emby|jellyfin)\/streams$/, widget: function (m) { return byId('homepageOrder' + m[1] + 'nowplaying'); } },
		{ path: /^(plex|emby|jellyfin)\/recent$/, widget: function (m) { return byId('homepageOrder' + m[1] + 'recent'); } },
		{ path: /^(plex|emby|jellyfin)\/playlists$/, widget: function (m) { return byId('homepageOrder' + m[1] + 'playlist'); } },
		// With "combine downloaders" on, each one is a tab in the shared widget and its own div is
		// empty. Standalone Sonarr/Radarr queues live in homepageOrderSonarrQueue/RadarrQueue.
		// JDownloader and uTorrent answer 200 without queue content when they can't reach the app;
		// the others say content: false. A real empty queue still has a content object.
		{ path: new RegExp('^(' + DOWNLOADERS + ')\\/queue$'), downloader: true, widget: function (m) {
			return byId('combined-' + m[1]) || byId('homepageOrder' + m[1] + 'Queue') || byId('homepageOrder' + m[1]);
		}, failedWith200: function (m, response) {
			var content = response && response.data ? response.data.content : undefined;
			return content === false || ((m[1] === 'jdownloader' || m[1] === 'utorrent') && !content);
		} }
	];

	function findRoute(settings) {
		if (!settings || String(settings.type || settings.method || 'GET').toUpperCase() !== 'GET') {
			return null;
		}
		var call = HOMEPAGE_CALL.exec(settings.url || '');
		if (!call) {
			return null;
		}
		var path = call[1].replace(/\/+$/, '').toLowerCase();
		for (var i = 0; i < ROUTES.length; i++) {
			var match = ROUTES[i].path.exec(path);
			if (match) {
				if (ROUTES[i].tagged && !settings.forkWidgetLoad) {
					return null;
				}
				var widget = ROUTES[i].widget(match);
				var route = ROUTES[i];
				return widget ? {
					key: path,
					widget: widget,
					name: route.name || NAMES[match[1]] || match[1],
					badge: route.downloader ? byId('count-' + match[1]) : null,
					failedWith200: route.failedWith200 ? function (response) {
						return route.failedWith200(match, response);
					} : null
				} : null;
			}
		}
		return null;
	}

	// Mark requests made while a widget loader runs (jQuery fires ajaxSend synchronously)
	var loading = 0;

	function tagLoader(name) {
		var original = window[name];
		if (typeof original !== 'function') {
			return;
		}
		window[name] = function () {
			loading++;
			try {
				return original.apply(this, arguments);
			} finally {
				loading--;
			}
		};
	}

	tagLoader('homepageHealthChecks');

	function isAdmin() {
		return !!(window.activeInfo && activeInfo.user && Number(activeInfo.user.groupID) <= 1);
	}

	function errorText(xhr) {
		var message = '';
		try {
			var json = xhr.responseJSON || JSON.parse(xhr.responseText);
			var response = json.response;
			if (response) {
				message = response.message || '';
				// Some items (Plex) put the error text in data instead
				if (!message && typeof response.data === 'string') {
					message = response.data;
				} else if (!message && Array.isArray(response.data)) {
					message = response.data.filter(function (item) {
						return typeof item === 'string';
					}).join('; ');
				}
			} else if (json.exception && json.exception[0] && json.exception[0].message) {
				// Slim's own error output when a handler throws (only admins get it unredacted)
				message = json.exception[0].message;
			} else if (typeof json.message === 'string') {
				message = json.message;
			}
		} catch (e) {}
		// jQuery also reports a 2xx it couldn't parse (e.g. a PHP warning printed before the JSON)
		if (!message && xhr.status >= 200 && xhr.status < 300) {
			message = 'Organizr sent a response the page could not read (HTTP ' + xhr.status + '). Check the Organizr log.';
		}
		if (!message && xhr.status) {
			message = 'HTTP ' + xhr.status + (xhr.statusText ? ' ' + xhr.statusText : '');
		}
		return message || 'No response';
	}

	// Failures are tracked per load request, so one request recovering doesn't hide another
	function failures(widget) {
		return widget._forkWidgetFailures || (widget._forkWidgetFailures = {});
	}

	// The live region exists (empty) before a request finishes, so screen readers pick up the
	// first message too. It sits just outside the widget, because several renderers replace the
	// widget's whole content; inside combined-downloader tab panes (which only refill a table) it
	// stays inside so it shows with its own tab.
	function liveRegion(widget) {
		var notice = widget._forkNotice;
		if (!notice || !notice.isConnected) {
			notice = document.createElement('div');
			notice.className = 'fork-widget-error';
			notice.setAttribute('role', 'status');
			if (widget.classList.contains('tab-pane') || !widget.parentNode) {
				widget.insertBefore(notice, widget.firstChild);
			} else {
				widget.parentNode.insertBefore(notice, widget);
			}
			widget._forkNotice = notice;
		}
		return notice;
	}

	function update(widget, name) {
		var failed = failures(widget);
		var keys = Object.keys(failed);
		var notice = liveRegion(widget);
		if (!keys.length) {
			widget.classList.remove('fork-widget-has-error');
			notice.textContent = '';
			delete notice.dataset.signature;
			return;
		}
		// Not "can't reach": the app may have answered with an error (bad login, wrong API key)
		var title = "Couldn't load " + name + ' right now.';
		var details = isAdmin() ? keys.map(function (key) {
			return failed[key];
		}).filter(function (text, i, all) {
			return all.indexOf(text) === i;
		}) : [];
		var signature = title + '\n' + details.join('\n');
		widget.classList.add('fork-widget-has-error');
		// Rewriting an unchanged live region makes screen readers announce it again on every poll
		if (notice.dataset.signature === signature) {
			return;
		}
		notice.dataset.signature = signature;
		var html = '<i class="mdi mdi-alert-circle-outline" aria-hidden="true"></i><div><strong></strong>';
		if (isAdmin()) {
			html += '<span class="fork-widget-error-detail"></span><span class="fork-widget-error-hint">Check that it is running, and its address and API key under Settings &gt; Tab Editor &gt; Homepage Items.</span>';
		}
		notice.innerHTML = html + '</div>';
		notice.querySelector('strong').textContent = title;
		var detail = notice.querySelector('.fork-widget-error-detail');
		if (detail) {
			detail.textContent = details.join('\n');
		}
	}

	// A combined downloader's tab badge shows a spinner or the last count; after a failed load
	// neither is true, so show that it's unavailable. On an inactive tab this is the only cue, so
	// it carries the app name as text for screen readers. The normal render puts the count back
	// once the request works.
	function markBadge(badge, name) {
		if (badge && !badge.querySelector('.fork-badge-unavailable')) {
			badge.innerHTML = '<i class="mdi mdi-alert-circle-outline fork-badge-unavailable" title="Unavailable" aria-hidden="true"></i><span class="sr-only"></span>';
			badge.querySelector('.sr-only').textContent = name + ' unavailable';
		}
	}

	function fail(route, message) {
		failures(route.widget)[route.key] = message;
		update(route.widget, route.name);
		markBadge(route.badge, route.name);
	}

	// Organizr aborts a request when it starts the same one again. If automatic refreshes keep
	// replacing a request before anything comes back for this long, the app is too slow to answer
	// between polls, so report that. Aborts caused by user input or leaving the page are ignored.
	var SLOW_MS = 8000;
	var USER_EVENTS = /^(click|dblclick|auxclick|mousedown|mouseup|pointerdown|pointerup|touchstart|touchend|keydown|keyup|keypress|submit|change|input|beforeunload|unload|pagehide|popstate|hashchange)$/;
	var lastSent = {};
	var lastSettled = {};
	var waitingSince = {};

	function settled(route) {
		lastSettled[route.key] = Date.now();
		delete waitingSince[route.key];
	}

	$(document).ajaxSend(function (event, xhr, settings) {
		if (loading) {
			settings.forkWidgetLoad = true;
		}
		var route = findRoute(settings);
		if (route) {
			var now = Date.now();
			lastSent[route.key] = now;
			if (!waitingSince[route.key]) {
				waitingSince[route.key] = now;
			}
			liveRegion(route.widget);
		}
	});

	$(document).ajaxError(function (event, xhr, settings) {
		var route = findRoute(settings);
		if (!route) {
			return;
		}
		if (xhr.statusText === 'abort') {
			// Timers and chained requests (e.g. Emby Live TV loading activity after stats) are
			// automatic; clicks, keys and unloads are the user
			if (window.event && USER_EVENTS.test(window.event.type)) {
				delete waitingSince[route.key];
				return;
			}
			var abortedAt = Date.now();
			// abortAll() runs right before the replacement request is sent
			setTimeout(function () {
				var replaced = (lastSent[route.key] || 0) >= abortedAt;
				var stillWaiting = (lastSettled[route.key] || 0) < abortedAt && waitingSince[route.key];
				var waited = abortedAt - (waitingSince[route.key] || abortedAt);
				if (replaced && stillWaiting && waited >= SLOW_MS && document.contains(route.widget)) {
					fail(route, 'No answer after ' + Math.round(waited / 1000) + ' seconds; each refresh replaced the previous request.');
				}
			}, 0);
			return;
		}
		settled(route);
		fail(route, errorText(xhr));
	});

	$(document).ajaxSuccess(function (event, xhr, settings) {
		var route = findRoute(settings);
		if (!route) {
			return;
		}
		settled(route);
		var response = (xhr.responseJSON || {}).response;
		// Some items report a failure with HTTP 200 and result "error" (UniFi, Pi-hole)
		if (response && response.result === 'error') {
			fail(route, response.message || route.name + ' returned an error.');
			return;
		}
		if (route.failedWith200 && route.failedWith200(response)) {
			fail(route, route.name + ' did not return its data. Check its address and login.');
			return;
		}
		if (failures(route.widget)[route.key] !== undefined) {
			delete failures(route.widget)[route.key];
			update(route.widget, route.name);
		}
	});
})();
