/*
 * Fork: quick switcher.
 *
 * Ctrl+K (Cmd+K on a Mac) or the search button in the top bar opens a box where you
 * type a few letters to jump to any tab or settings page. Arrow keys move, Enter
 * opens, Ctrl+Enter opens a tab in a new window, Esc closes. With nothing typed it
 * lists the places you opened most recently.
 */
(function () {
	'use strict';

	var RECENT_KEY = 'fork-quick-switcher-recent';
	var SETTINGS_URL = 'api/v2/page/settings';
	var MAX_RESULTS = 40;

	// Settings pages, with extra words people are likely to type when looking for them
	var SETTINGS_PAGES = [
		['Tab Editor', 'Tabs', '#settings-main-tab-editor', '#settings-tab-editor-tabs', 'add edit tab iframe url'],
		['Tab Editor', 'Categories', '#settings-main-tab-editor', '#settings-tab-editor-categories', 'group sidebar folder'],
		['Tab Editor', 'Homepage Items', '#settings-main-tab-editor', '#settings-tab-editor-homepage', 'widget plex sonarr radarr calendar'],
		['Tab Editor', 'Homepage Order', '#settings-main-tab-editor', '#settings-tab-editor-homepage-order', 'widget sort arrange'],
		['Customize', 'Appearance', '#settings-main-customize', '#settings-customize-appearance', 'theme colour color style dark light logo title'],
		['Customize', 'Marketplace Settings', '#settings-main-customize', '#settings-customize-settings', 'theme repository'],
		['Customize', 'Marketplace', '#settings-main-customize', '#settings-customize-marketplace', 'theme download'],
		['User Management', 'Manage Users', '#settings-main-user-management', '#settings-user-manage-users', 'account email password lock'],
		['User Management', 'Manage Groups', '#settings-main-user-management', '#settings-user-manage-groups', 'permission role admin'],
		['User Management', 'Import Users', '#settings-main-user-management', '#settings-user-import-users', 'plex emby jellyfin ldap'],
		['Image Manager', '', '#settings-main-image-manager', '', 'icon upload picture'],
		['Plugins', 'Active', '#settings-main-plugins', '#settings-plugins-enabled', 'enabled'],
		['Plugins', 'Inactive', '#settings-main-plugins', '#settings-plugins-disabled', 'disabled install'],
		['Plugins', 'Plugin Settings', '#settings-main-plugins', '#settings-plugins-settings', 'configure'],
		['Plugins', 'Marketplace', '#settings-main-plugins', '#settings-plugins-marketplace', 'download install'],
		['System Settings', 'About', '#settings-main-system-settings', '#settings-settings-about', 'version news info'],
		['System Settings', 'Main', '#settings-main-system-settings', '#settings-settings-main', 'api key security general'],
		['System Settings', 'Sign-in', '#settings-main-system-settings', '#settings-settings-signin', 'login authentication password ldap active directory ad backend single sign-on sso oidc entra azure microsoft synology authentik keycloak pocketid zitadel remember me registration auth proxy profile pictures avatar'],
		['System Settings', 'App SSO', '#settings-main-system-settings', '#settings-settings-sso', 'single sign-on apps jellyfin plex emby overseerr seerr ombi tautulli'],
		['System Settings', 'Logs', '#settings-main-system-settings', '#settings-settings-logs', 'error debug'],
		['System Settings', 'Updates', '#settings-main-system-settings', '#settings-settings-updates', 'upgrade version branch'],
		['System Settings', 'Backup', '#settings-main-system-settings', '#settings-settings-backup', 'restore export']
	];

	var root, input, list, items = [], results = [], selected = 0, lastFocus = null;

	function escapeHtml(text) {
		return String(text).replace(/[&<>"']/g, function (c) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
		});
	}

	// Same icon markup as the sidebar (iconPrefix is Organizr's)
	function iconHtml(image) {
		return iconPrefix(image || 'themify::layout-tab');
	}

	function categoryName(categoryId) {
		var categories = (window.activeInfo && activeInfo.categories) || [];
		for (var i = 0; i < categories.length; i++) {
			if (String(categories[i].category_id) === String(categoryId) && categories[i].category !== 'Unsorted') {
				return categories[i].category;
			}
		}
		return '';
	}

	function settingsTab() {
		var tabs = (window.activeInfo && activeInfo.tabs) || [];
		for (var i = 0; i < tabs.length; i++) {
			if (tabs[i].url === SETTINGS_URL && String(tabs[i].enabled) === '1') {
				return tabs[i];
			}
		}
		return null;
	}

	function buildItems() {
		var built = [];
		var tabs = (window.activeInfo && activeInfo.tabs) || [];
		tabs.forEach(function (tab) {
			if (String(tab.enabled) !== '1' || !document.getElementById('menu-' + tab.id)) {
				return;
			}
			var category = categoryName(tab.category_id);
			built.push({
				key: 'tab:' + tab.id,
				kind: 'tab',
				id: tab.id,
				// Internal tabs (Settings, Homepage...) can't open in a new window
				internal: ['0', 'internal'].indexOf(String(tab.type)) !== -1,
				title: tab.name,
				subtitle: category,
				icon: iconHtml(tab.image),
				search: (tab.name + ' ' + category).toLowerCase()
			});
		});
		var settings = settingsTab();
		if (settings) {
			SETTINGS_PAGES.forEach(function (page) {
				var title = page[1] ? page[0] + ' › ' + page[1] : page[0];
				built.push({
					key: 'settings:' + page[2] + page[3],
					kind: 'settings',
					tabId: settings.id,
					main: page[2],
					sub: page[3],
					title: title,
					subtitle: 'Settings',
					icon: '<i class="ti-settings"></i>',
					search: ('settings ' + page[0] + ' ' + page[1] + ' ' + page[4]).toLowerCase()
				});
			});
		}
		return built;
	}

	// Higher is better. Every typed word must match; whole-word and start-of-title matches rank first.
	function score(item, words) {
		var total = 0;
		var title = item.title.toLowerCase();
		var loose = (item.title + ' ' + item.subtitle).toLowerCase();
		for (var i = 0; i < words.length; i++) {
			var word = words[i];
			var at = item.search.indexOf(word);
			if (at === -1) {
				var fuzzy = fuzzyScore(loose, word);
				if (fuzzy === 0) {
					return 0;
				}
				total += fuzzy;
				continue;
			}
			total += 10;
			if (title.indexOf(word) === 0) {
				total += 30;
			} else if (title.indexOf(word) > 0) {
				total += 15;
			}
			if (at === 0 || item.search.charAt(at - 1) === ' ') {
				total += 8;
			}
		}
		return total + (item.kind === 'tab' ? 2 : 0);
	}

	// Letters in the same order, so "snr" finds "SoNaRr"
	function fuzzyScore(text, word) {
		var pos = 0;
		for (var i = 0; i < word.length; i++) {
			pos = text.indexOf(word.charAt(i), pos);
			if (pos === -1) {
				return 0;
			}
			pos++;
		}
		return 3;
	}

	function recent() {
		try {
			return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
		} catch (e) {
			return [];
		}
	}

	function remember(item) {
		var keys = recent().filter(function (key) {
			return key !== item.key;
		});
		keys.unshift(item.key);
		try {
			localStorage.setItem(RECENT_KEY, JSON.stringify(keys.slice(0, 8)));
		} catch (e) {}
	}

	function search(query) {
		var words = query.toLowerCase().split(/\s+/).filter(Boolean);
		if (!words.length) {
			var byKey = {};
			items.forEach(function (item) {
				byKey[item.key] = item;
			});
			var recentItems = recent().map(function (key) {
				return byKey[key];
			}).filter(Boolean);
			var rest = items.filter(function (item) {
				return item.kind === 'tab' && recentItems.indexOf(item) === -1;
			});
			return recentItems.concat(rest).slice(0, MAX_RESULTS);
		}
		return items.map(function (item) {
			return { item: item, score: score(item, words) };
		}).filter(function (hit) {
			return hit.score > 0;
		}).sort(function (a, b) {
			return b.score - a.score || a.item.title.localeCompare(b.item.title);
		}).slice(0, MAX_RESULTS).map(function (hit) {
			return hit.item;
		});
	}

	function render() {
		results = search(input.value);
		selected = Math.min(selected, Math.max(results.length - 1, 0));
		if (!results.length) {
			list.innerHTML = '<li class="qs-empty">No tabs or settings match "' + escapeHtml(input.value) + '"</li>';
			input.removeAttribute('aria-activedescendant');
			return;
		}
		list.innerHTML = results.map(function (item, i) {
			return '<li role="option" id="qs-option-' + i + '" class="qs-option' + (i === selected ? ' qs-selected' : '') + '" aria-selected="' + (i === selected) + '" data-index="' + i + '">' +
				'<span class="qs-icon">' + item.icon + '</span>' +
				'<span class="qs-text"><span class="qs-title">' + escapeHtml(item.title) + '</span>' +
				(item.subtitle ? '<span class="qs-subtitle">' + escapeHtml(item.subtitle) + '</span>' : '') + '</span>' +
				'<span class="qs-kind">' + (item.kind === 'tab' ? 'Tab' : 'Settings') + '</span></li>';
		}).join('');
		input.setAttribute('aria-activedescendant', 'qs-option-' + selected);
		var current = list.querySelector('.qs-selected');
		if (current) {
			current.scrollIntoView({ block: 'nearest' });
		}
	}

	function move(step) {
		if (!results.length) {
			return;
		}
		selected = (selected + step + results.length) % results.length;
		render();
	}

	function fakeEvent(ctrl) {
		return { which: 1, ctrlKey: !!ctrl, shiftKey: false, altKey: false, metaKey: false, type: 'click' };
	}

	// Settings pages load after the Settings tab opens, so wait for each link to appear. Only look
	// inside the main pane's Settings container, not a copy that may be open in the split pane.
	// A newer pick (or reopening the switcher) cancels any wait still pending from an older one.
	var navToken = 0;

	function clickWhenReady(scope, selector, token, done) {
		var tries = 0;
		(function attempt() {
			if (token !== navToken) {
				return;
			}
			var container = document.querySelector(scope);
			var link = container && container.querySelector('a[href="' + selector + '"]');
			if (link) {
				link.click();
				if (done) {
					done();
				}
			} else if (tries++ < 80) {
				setTimeout(attempt, 100);
			}
		})();
	}

	function open(item, newWindow) {
		if (!item) {
			return;
		}
		var token = ++navToken;
		remember(item);
		close();
		if (item.kind === 'tab') {
			tabActions(fakeEvent(newWindow && !item.internal), item.id);
			return;
		}
		tabActions(fakeEvent(false), item.tabId);
		var scope = '#internal-' + item.tabId;
		clickWhenReady(scope, item.main, token, function () {
			if (item.sub) {
				clickWhenReady(scope, item.sub, token);
			}
		});
	}

	function build() {
		root = document.createElement('div');
		root.className = 'qs-root';
		root.hidden = true;
		root.innerHTML =
			'<div class="qs-backdrop"></div>' +
			'<div class="qs-panel" role="dialog" aria-modal="true" aria-label="Quick switcher">' +
			'<div class="qs-search"><i class="ti-search"></i>' +
			'<input type="text" class="qs-input" placeholder="Jump to a tab or setting..." autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="qs-list" aria-autocomplete="list">' +
			'<kbd>Esc</kbd></div>' +
			'<ul class="qs-list" id="qs-list" role="listbox"></ul>' +
			'<div class="qs-footer"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> new window</span></div>' +
			'</div>';
		document.body.appendChild(root);
		input = root.querySelector('.qs-input');
		list = root.querySelector('.qs-list');

		root.querySelector('.qs-backdrop').addEventListener('mousedown', close);
		// Clicks on the list, footer or padding would take focus from the input; keep it there
		root.querySelector('.qs-panel').addEventListener('mousedown', function (e) {
			if (e.target !== input) {
				e.preventDefault();
			}
		});
		input.addEventListener('input', function () {
			selected = 0;
			render();
		});
		// Listen on the whole dialog so the keys still work if focus ends up elsewhere inside it
		root.addEventListener('keydown', function (e) {
			// Enter/arrows while an IME is composing belong to the IME, not the switcher
			if (e.isComposing || e.keyCode === 229) {
				return;
			}
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				move(1);
			} else if (e.key === 'ArrowUp') {
				e.preventDefault();
				move(-1);
			} else if (e.key === 'Enter') {
				e.preventDefault();
				open(results[selected], e.ctrlKey || e.metaKey);
			} else if (e.key === 'Escape') {
				// Handled here only, so it doesn't also dismiss something underneath
				e.preventDefault();
				e.stopPropagation();
				close();
			} else if (e.key === 'Tab') {
				e.preventDefault();
				move(e.shiftKey ? -1 : 1);
			}
		});
		list.addEventListener('mousemove', function (e) {
			var option = e.target.closest('.qs-option');
			if (option && Number(option.dataset.index) !== selected) {
				selected = Number(option.dataset.index);
				render();
			}
		});
		list.addEventListener('click', function (e) {
			var option = e.target.closest('.qs-option');
			if (option) {
				open(results[Number(option.dataset.index)], e.ctrlKey || e.metaKey);
			}
		});
	}

	function show() {
		if (!window.activeInfo || !activeInfo.tabs) {
			return;
		}
		// An editor popup keeps focus to itself, and Esc would close it (and lose unsaved changes).
		// Bootstrap modals also pull focus back, which would leave the search box unusable, and
		// SweetAlert confirms listen for the same keys.
		if (document.querySelector('.mfp-wrap, .custombox-content, .modal.in, .modal.show, .swal-overlay--show-modal')) {
			return;
		}
		if (!root) {
			build();
		}
		items = buildItems();
		navToken++;
		lastFocus = document.activeElement;
		input.value = '';
		selected = 0;
		root.hidden = false;
		document.documentElement.classList.add('qs-open');
		render();
		input.focus();
	}

	function close() {
		if (!root || root.hidden) {
			return;
		}
		root.hidden = true;
		document.documentElement.classList.remove('qs-open');
		if (lastFocus && lastFocus.focus) {
			lastFocus.focus();
		}
	}

	function toggle() {
		if (root && !root.hidden) {
			close();
		} else {
			show();
		}
	}

	function addTopBarButton() {
		var bar = document.querySelector('.navbar-top-links.navbar-right');
		if (!bar || bar.querySelector('.qs-button')) {
			return;
		}
		var item = document.createElement('li');
		item.className = 'qs-button';
		var isMac = /Mac|iPhone|iPad/.test(navigator.platform);
		item.innerHTML = '<a href="javascript:void(0)" class="waves-effect waves-light" title="Quick switcher (' + (isMac ? '⌘K' : 'Ctrl+K') + ')" aria-label="Quick switcher"><i class="ti-search"></i></a>';
		item.querySelector('a').addEventListener('click', show);
		bar.insertBefore(item, bar.firstChild);
	}

	document.addEventListener('keydown', function (e) {
		if (e.isComposing) {
			return;
		}
		if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
			e.preventDefault();
			toggle();
		}
	});

	addTopBarButton();
	window.forkQuickSwitcher = { open: show, close: close };
})();
