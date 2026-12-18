/*
 * Fork: Launcher homepage item (api/homepage/fork-launcher.php renders the host element).
 *
 * Builds a greeting and a grid of app tiles from activeInfo.tabs, which Organizr already filters
 * to the tabs the signed-in user may open. Tiles open their tab like the sidebar does (Ctrl/middle
 * click pops it into a new window). Status dots come from the tab pings Organizr already runs:
 * every GET api/v2/ping/<host> answers with milliseconds, or null when the app is down.
 */
(function () {
	'use strict';

	// Organizr's own Homepage and Settings pages; custom pages (data/pages) are real apps and stay
	var BUILT_IN_PAGE = /^api\/v2\/page\/(homepage|settings)$/;
	var pings = {};

	function escapeHtml(text) {
		return String(text).replace(/[&<>"']/g, function (c) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
		});
	}

	function greeting() {
		var hour = new Date().getHours();
		return hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
	}

	function categories() {
		var list = ((window.activeInfo && activeInfo.categories) || []).slice();
		list.sort(function (a, b) {
			return Number(a.order) - Number(b.order);
		});
		return list;
	}

	// Tabs this user sees in the sidebar, minus Organizr's own pages (Homepage, Settings)
	function apps() {
		return ((window.activeInfo && activeInfo.tabs) || []).filter(function (tab) {
			return String(tab.enabled) === '1' && !BUILT_IN_PAGE.test(tab.url || '') && document.getElementById('menu-' + tab.id);
		}).sort(function (a, b) {
			return Number(a.order) - Number(b.order);
		});
	}

	function pingSettings() {
		return (window.activeInfo && activeInfo.settings && activeInfo.settings.ping) || {};
	}

	function groupId() {
		return window.activeInfo && activeInfo.user ? Number(activeInfo.user.groupID) : 999;
	}

	// Organizr only polls for users within Ping's minimum group; others would wait forever
	function canSeeStatus() {
		var auth = pingSettings().auth;
		return auth === undefined || groupId() <= Number(auth);
	}

	// Same rule as the sidebar's ping times ("Show Ping Time" and its minimum group)
	function canSeeMs() {
		var ping = pingSettings();
		return !!ping.ms && groupId() <= Number(ping.authMs);
	}

	function statusFor(tab) {
		if (!tab.ping || !tab.ping_url || !canSeeStatus()) {
			return null;
		}
		return pings[tab.ping_url] || { state: 'pending' };
	}

	function statusText(status) {
		if (!status) {
			return '';
		}
		return status.state === 'up' ? 'Online' + (typeof status.ms === 'number' && canSeeMs() ? ' · ' + status.ms + ' ms' : '') : status.state === 'down' ? 'Offline' : 'Checking';
	}

	function tileHtml(tab) {
		var status = statusFor(tab);
		var label = escapeHtml(tab.name) + (status ? ', ' + statusText(status) : '');
		return '<button type="button" class="fl-tile" data-tab-id="' + escapeHtml(tab.id) + '" data-ping="' + escapeHtml(tab.ping_url || '') + '" aria-label="' + label + '" title="' + label + '">' +
			'<span class="fl-icon">' + iconPrefix(tab.image || 'themify::layout-tab') + '</span>' +
			'<span class="fl-name">' + escapeHtml(tab.name) + '</span>' +
			(status ? '<span class="fl-status" data-state="' + status.state + '" aria-hidden="true"></span>' : '') +
			'</button>';
	}

	function groupHtml(title, tabs) {
		return '<section class="fl-group">' +
			(title ? '<h2 class="fl-group-title">' + escapeHtml(title) + '<span class="fl-count">' + tabs.length + '</span></h2>' : '') +
			'<div class="fl-grid">' + tabs.map(tileHtml).join('') + '</div></section>';
	}

	function render(host) {
		if (!host || !window.activeInfo) {
			return;
		}
		host.setAttribute('data-rendered', '1');
		var list = apps();
		var grouped = host.getAttribute('data-groups') !== '0';
		var html = '';
		if (host.getAttribute('data-greeting') !== '0') {
			var name = activeInfo.user && activeInfo.user.username && activeInfo.user.username !== 'Guest' ? ', ' + activeInfo.user.username : '';
			var date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
			html += '<header class="fl-hero"><div><h1 class="fl-hello">' + escapeHtml(greeting() + name) + '</h1>' +
				'<p class="fl-sub">' + escapeHtml(date) + ' · ' + list.length + ' app' + (list.length === 1 ? '' : 's') + '</p></div>' +
				(window.forkQuickSwitcher ? '<button type="button" class="fl-search"><i class="ti-search" aria-hidden="true"></i><span>Search apps and settings</span><kbd>' + (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K') + '</kbd></button>' : '') +
				'</header>';
		}
		if (!list.length) {
			html += '<p class="fl-empty">No apps yet. Add tabs under Settings &gt; Tab Editor and they show up here.</p>';
		} else if (grouped) {
			var used = {};
			categories().forEach(function (category) {
				var tabs = list.filter(function (tab) {
					return String(tab.category_id) === String(category.category_id);
				});
				if (tabs.length) {
					tabs.forEach(function (tab) {
						used[tab.id] = true;
					});
					html += groupHtml(category.category === 'Unsorted' ? 'Apps' : category.category, tabs);
				}
			});
			var rest = list.filter(function (tab) {
				return !used[tab.id];
			});
			if (rest.length) {
				html += groupHtml('Other', rest);
			}
		} else {
			html += groupHtml('', list);
		}
		host.innerHTML = '<div class="fl-root">' + html + '</div>';
		host.querySelectorAll('.fl-tile').forEach(function (tile) {
			var open = function (event) {
				if (event.type === 'auxclick' && event.button !== 1) {
					return;
				}
				event.preventDefault();
				tabActions(event, tile.getAttribute('data-tab-id'));
			};
			tile.addEventListener('click', open);
			tile.addEventListener('auxclick', open);
		});
		var search = host.querySelector('.fl-search');
		if (search) {
			search.addEventListener('click', function () {
				window.forkQuickSwitcher.open();
			});
		}
	}

	// Keep dots in step with Organizr's own ping polling
	$(document).ajaxSuccess(function (event, xhr, settings) {
		var match = /api\/v2\/ping\/(.+)$/.exec((settings && settings.url) || '');
		if (!match) {
			return;
		}
		var host = decodeURIComponent(match[1]);
		var ms = xhr.responseJSON && xhr.responseJSON.response ? xhr.responseJSON.response.data : null;
		var msNumber = Number(ms);
		pings[host] = ms === null || ms === undefined || ms === false ? { state: 'down' } : { state: 'up', ms: isFinite(msNumber) ? Math.round(msNumber) : null };
		document.querySelectorAll('.fl-tile').forEach(function (tile) {
			if (tile.getAttribute('data-ping') !== host) {
				return;
			}
			var dot = tile.querySelector('.fl-status');
			if (dot) {
				dot.setAttribute('data-state', pings[host].state);
			}
			var name = tile.querySelector('.fl-name').textContent;
			tile.setAttribute('aria-label', name + ', ' + statusText(pings[host]));
			tile.setAttribute('title', name + ', ' + statusText(pings[host]));
		});
	});

	// Each homepage copy (main pane, split pane) brings its own host; render the ones not done yet
	function renderPending() {
		document.querySelectorAll('.fork-launcher-host:not([data-rendered])').forEach(render);
	}

	window.forkLauncher = { render: render, renderPending: renderPending };

	// The homepage may already be on the page if this script loaded late
	renderPending();
})();
