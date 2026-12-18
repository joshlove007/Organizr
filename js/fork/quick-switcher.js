/*
 * Fork: quick switcher.
 *
 * Ctrl+K (Cmd+K on a Mac) or the search button in the top bar opens a box where you
 * type a few letters to jump to any tab or settings page. Arrow keys move, Enter
 * opens, Ctrl+Enter opens a tab in a new window, Esc closes. With nothing typed it
 * lists the places you opened most recently.
 *
 * Admins can also search individual settings by name or help text ("auto redirect",
 * "remember me"); picking one opens its page and section and highlights the field.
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

	// Settings pages whose individual fields are searchable (admins only). Each API answers with
	// { section: [ { label, name, help, ... } ] }, and each section is a side-nav entry on the page.
	var FIELD_SOURCES = [
		{ api: 'api/v2/settings/main', page: 'System Settings › Main', main: '#settings-main-system-settings', sub: '#settings-settings-main' },
		{ api: 'api/v2/settings/signin', page: 'System Settings › Sign-in', main: '#settings-main-system-settings', sub: '#settings-settings-signin' },
		{ api: 'api/v2/settings/sso', page: 'System Settings › App SSO', main: '#settings-main-system-settings', sub: '#settings-settings-sso' },
		{ api: 'api/v2/settings/appearance', page: 'Customize › Appearance', main: '#settings-main-customize', sub: '#settings-customize-appearance' }
	];
	var fieldsBySource = {};
	var fieldsLoading = false;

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
			FIELD_SOURCES.forEach(function (source) {
				built = built.concat(fieldsBySource[source.api] || []);
			});
		}
		return built;
	}

	function plainText(html) {
		var div = document.createElement('div');
		div.innerHTML = html || '';
		return (div.textContent || '').replace(/\s+/g, ' ').trim();
	}

	// Most 'html' entries are display-only, but code editors are html entries that carry a real field
	function editsSetting(entry) {
		return !!entry.name && String(entry.html || '').indexOf('name="' + entry.name + '"') !== -1;
	}

	function fieldsFrom(source, data, tabId) {
		var found = [];
		var seen = {};
		var walk = function (section, entries) {
			(Array.isArray(entries) ? entries : []).forEach(function (entry) {
					if (Array.isArray(entry)) {
						walk(section, entry);
						return;
					}
					if (!entry || typeof entry !== 'object' || entry.type === 'blank' || (entry.type === 'html' && !editsSetting(entry))) {
						return;
					}
					var label = plainText(entry.label);
					var key = 'field:' + source.sub + ':' + (entry.name || section + ':' + label);
					if (!label || seen[key]) {
						return;
					}
					seen[key] = true;
					found.push({
						key: key,
						kind: 'field',
						tabId: tabId,
						main: source.main,
						sub: source.sub,
						section: section,
						fieldName: entry.name || '',
						fieldLabel: label,
						title: label,
						subtitle: source.page + ' › ' + section,
						icon: '<i class="ti-pencil-alt"></i>',
						search: (label + ' ' + section + ' ' + source.page + ' ' + plainText(entry.help)).toLowerCase()
					});
			});
		};
		Object.keys(data || {}).forEach(function (section) {
			walk(section, data[section]);
		});
		return found;
	}

	// Fetched the first time an admin opens the switcher (or on preload). A page that fails to load
	// is left out of fieldsBySource, so the next open tries it again.
	function loadFields() {
		var settings = settingsTab();
		if (fieldsLoading || !settings || !(activeInfo.user && Number(activeInfo.user.groupID) <= 1)) {
			return;
		}
		var missing = FIELD_SOURCES.filter(function (source) {
			return !fieldsBySource[source.api];
		});
		if (!missing.length) {
			return;
		}
		fieldsLoading = true;
		var pending = missing.length;
		missing.forEach(function (source) {
			$.ajax({ url: source.api, method: 'GET', headers: { Token: activeInfo.token, formKey: local('g', 'formKey') } })
					.done(function (data) {
						var sections = data && data.response && data.response.data;
						if (sections && typeof sections === 'object') {
							fieldsBySource[source.api] = fieldsFrom(source, sections, settings.id);
						}
					})
					.always(function () {
						if (--pending > 0) {
							return;
						}
						fieldsLoading = false;
						if (root && !root.hidden) {
							items = buildItems();
							if (input.value) {
								render();
							}
						}
					});
		});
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
				'<span class="qs-kind">' + (item.kind === 'tab' ? 'Tab' : item.kind === 'field' ? 'Setting' : 'Settings') + '</span></li>';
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

	function whenReady(find, token, done) {
		var tries = 0;
		(function attempt() {
			if (token !== navToken) {
				return;
			}
			var found = find();
			if (found) {
				done(found);
			} else if (tries++ < 200) {
				setTimeout(attempt, 100);
			}
		})();
	}

	function clickWhenReady(scope, selector, token, done) {
		whenReady(function () {
			var container = document.querySelector(scope);
			return container && container.querySelector('a[href="' + selector + '"]');
		}, token, function (link) {
			link.click();
			if (done) {
				done();
			}
		});
	}

	// Organizr translates on-screen captions, so compare against both the English text and its translation
	function sameText(el, english) {
		var text = el.textContent.replace(/\s+/g, ' ').trim();
		var translated = window.lang && typeof window.lang.translate === 'function' ? window.lang.translate(english) : english;
		return text === english || text === translated;
	}

	function isShown(el) {
		return !!el && el.getClientRects().length > 0;
	}

	var AUTH_BACKENDS = { plex: 'Plex', emby: 'Emby', jellyfin: 'Jellyfin', ftp: 'FTP', ldap: 'LDAP' };

	// Sign-in fields that changeAuth() hides for the current Authentication Type / Backend. Says which
	// option shows them and returns that option so it can be highlighted; nothing is changed for the user.
	function explainHidden(pageEl, group) {
		var owner = group.querySelector('[class*="Auth"]');
		var classes = owner ? ' ' + owner.className + ' ' : '';
		var backends = (classes.match(/\s(plex|emby|jellyfin|ftp|ldap)Auth(?=\s)/g) || []).map(function (match) {
			return AUTH_BACKENDS[match.trim().replace(/Auth$/, '')];
		});
		var authType = pageEl.querySelector('#authSelect');
		var text = 'This setting is hidden by another option on this page.';
		var target = null;
		if (classes.indexOf(' switchAuth ') !== -1 && authType && authType.value === 'internal') {
			text = 'This setting is only used with a sign-in backend. Set Authentication Type to "Organizr DB + Backend" or "Backend Only" to see it.';
			target = authType;
		} else if (backends.length) {
			var names = backends.join(' or ');
			text = 'This setting is for the ' + names + ' sign-in backend. Choose ' + names + ' under Authentication Backend to see it.';
			target = pageEl.querySelector('#authBackendSelect');
		}
		if (typeof messageSingle === 'function') {
			messageSingle('Setting not shown', text, activeInfo.settings.notifications.position, '#FFF', 'info', '10000');
		}
		return target;
	}

	function flash(group) {
		var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		group.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
		group.classList.remove('qs-flash');
		void group.offsetWidth;
		group.classList.add('qs-flash');
	}

	// Open the field's side-nav section on its page, then bring the field into view and flash it
	function revealField(scope, item, token) {
		var pageId = item.sub.slice(1);
		whenReady(function () {
			var page = document.querySelector(scope + ' #' + pageId);
			var links = page ? page.querySelectorAll('.tabs-vertical a') : [];
			for (var i = 0; i < links.length; i++) {
				// aria-controls holds the untranslated section name (see buildFormGroup)
				if (links[i].getAttribute('aria-controls') === item.section) {
					return links[i];
				}
			}
			return null;
		}, token, function (link) {
			link.click();
			var pageEl = document.querySelector(scope + ' #' + pageId);
			var paneId = (link.getAttribute('href') || '').slice(1);
			// Organizr's pane ids can start with a digit, so escape them for querySelector
			var pane = pageEl && paneId ? pageEl.querySelector('#' + CSS.escape(paneId)) : null;
			whenReady(function () {
				// Bootstrap swaps panes after the old one fades out; wait until this one is on screen
				if (!pane || !pane.classList.contains('active') || !isShown(pane)) {
					return null;
				}
				if (item.fieldName) {
					var named = pane.querySelector('[name="' + item.fieldName.replace(/"/g, '\\"') + '"]');
					if (named) {
						return named;
					}
				}
				var labels = pane.querySelectorAll('label, .control-label');
				for (var i = 0; i < labels.length; i++) {
					if (sameText(labels[i], item.fieldLabel)) {
						return labels[i];
					}
				}
				return null;
			}, token, function (field) {
				var group = field.closest('.form-group') || field;
				if (!isShown(group)) {
					var target = explainHidden(pageEl, group);
					var targetGroup = target && (target.closest('.form-group') || target);
					if (isShown(targetGroup)) {
						flash(targetGroup);
						target.focus({ preventScroll: true });
					}
					return;
				}
				flash(group);
				if (field.matches('input:not([type="hidden"]):not([type="checkbox"]), select, textarea') && isShown(field)) {
					field.focus({ preventScroll: true });
				}
			});
		});
	}

	// A settings form page that is already built keeps any unsaved edits, so show it again instead of
	// clicking its link (which reloads the page through loadSettingsPage2 and replaces the form).
	// Only the form pages in FIELD_SOURCES: other pages (e.g. Plugins › Active) rely on the reload.
	function showMounted(scope, sub) {
		var isFormPage = FIELD_SOURCES.some(function (source) {
			return source.sub === sub;
		});
		var container = document.querySelector(scope);
		var pageEl = container && container.querySelector(sub);
		var link = container && container.querySelector('a[href="' + sub + '"]');
		if (!isFormPage || !pageEl || !link || !pageEl.querySelector('.vtabs') || !window.jQuery || !$.fn.tab) {
			return false;
		}
		$(link).tab('show');
		var menu = /changeSettingsMenu\('([^']+)'\)/.exec((link.parentElement && link.parentElement.getAttribute('onclick')) || '');
		if (menu && typeof changeSettingsMenu === 'function') {
			changeSettingsMenu(menu[1]);
		}
		// Keep the phone dropdown in step with the tabs
		container.querySelectorAll('.settings-dropdown-box option[value="#' + link.id + '"]').forEach(function (option) {
			option.parentElement.value = option.value;
		});
		return true;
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
		var reveal = item.kind === 'field' ? function () {
			revealField(scope, item, token);
		} : null;
		clickWhenReady(scope, item.main, token, function () {
			if (!item.sub) {
				return;
			}
			if (showMounted(scope, item.sub)) {
				if (reveal) {
					reveal();
				}
				return;
			}
			clickWhenReady(scope, item.sub, token, reveal);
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
			'<input type="text" class="qs-input" placeholder="Jump to a tab, page or setting..." autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="qs-list" aria-autocomplete="list">' +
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
		loadFields();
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
	// Build the settings index in the background so the first search already finds fields. Organizr
	// fills activeInfo after its own API calls, so wait for that first.
	window.addEventListener('load', function () {
		var tries = 0;
		(function preload() {
			if (window.activeInfo && activeInfo.tabs && activeInfo.user) {
				loadFields();
			} else if (tries++ < 30) {
				setTimeout(preload, 2000);
			}
		})();
	});
	window.forkQuickSwitcher = { open: show, close: close };
})();
