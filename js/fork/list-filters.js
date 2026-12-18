/* Fork: filter boxes for long settings lists (Tab Editor > Tabs, Tab Editor > Homepage Items,
 * Image Manager). */
(function () {
	'use strict';

	var LISTS = [
		{
			// Includes single-tab saves (PUT api/v2/tabs/<id>, e.g. a category change), which update a
			// row without rebuilding the table
			api: /api\/v2\/tabs(\/[^/?]+)?(\?|$)/,
			container: '#tabEditorTable',
			// The box goes above the table, inside the Tab Editor panel
			anchor: function (list) {
				return list.closest('.table-responsive');
			},
			items: function (list) {
				return Array.prototype.slice.call(list.querySelectorAll('tr.tabEditor'));
			},
			text: function (row) {
				var category = row.querySelector('select.tabCategorySelect');
				var categoryName = category && category.selectedOptions && category.selectedOptions[0] ? category.selectedOptions[0].text : '';
				// Upstream writes missing values as the text "null"
				var fields = ['data-name', 'data-url', 'data-local-url', 'data-ping-url'].map(function (name) {
					var value = row.getAttribute(name);
					return value === 'null' || value === 'undefined' ? '' : value;
				});
				return fields.concat(categoryName).join(' ');
			},
			hide: function (row) {
				return row;
			},
			placeholder: 'Filter tabs by name, URL or category'
		},
		{
			api: /api\/v2\/settings\/homepage(\?|$)/,
			container: '#settings-homepage-list',
			anchor: function (list) {
				return list;
			},
			items: function (list) {
				return Array.prototype.slice.call(list.querySelectorAll('[class*="editHomepageItemBox-"]'));
			},
			text: function (card) {
				return card.textContent;
			},
			// Hide the grid column, not just the card, so the remaining cards close up
			hide: function (card) {
				return card.closest('[class*="col-"]') || card;
			},
			placeholder: 'Filter homepage items'
		},
		{
			api: /api\/v2\/image(\?|$)/,
			container: '#gallery-content-center',
			anchor: function (list) {
				return list.closest('#gallery-content') || list;
			},
			items: function (list) {
				return Array.prototype.slice.call(list.querySelectorAll('a.imageManagerItem'));
			},
			text: function (link) {
				return link.getAttribute('data-image-name-ext') + ' ' + link.getAttribute('data-image-path');
			},
			// Isotope positions the images absolutely, so filter through Isotope instead of hiding them
			toggle: function (link, match) {
				var image = link.querySelector('img');
				if (image) {
					image.classList.toggle('fork-list-hidden', !match);
				}
				// Isotope only shrinks filtered items, so also take their links out of keyboard and
				// screen-reader navigation
				link.hidden = !match;
			},
			after: function (list) {
				var $list = window.jQuery ? jQuery(list) : null;
				if ($list && $list.data('isotope')) {
					// Isotope 1.5 keeps the items it saw first; upstream rebuilds the images in place after
					// an upload or delete, so reload them before filtering
					$list.isotope('reloadItems').isotope({ filter: ':not(.fork-list-hidden)' });
				}
			},
			placeholder: 'Filter images by name'
		}
	];

	function normalise(text) {
		return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
	}

	function apply(config, list, query) {
		var words = normalise(query).split(' ').filter(Boolean);
		var shown = 0;
		var items = config.items(list);
		items.forEach(function (item) {
			var haystack = normalise(config.text(item));
			var match = words.every(function (word) {
				return haystack.indexOf(word) !== -1;
			});
			if (config.toggle) {
				config.toggle(item, match);
			} else {
				config.hide(item).style.display = match ? '' : 'none';
			}
			if (match) {
				shown++;
			}
		});
		if (config.after) {
			config.after(list);
		}
		var box = list.forkFilterBox;
		// Dragging rows while some are hidden could drop a tab between rows the user can't see
		list.classList.toggle('fork-list-filtering', words.length > 0);
		if (box) {
			var empty = box.querySelector('.fork-list-filter-empty');
			empty.hidden = !(words.length && items.length && !shown);
			box.querySelector('.fork-list-filter-count').textContent = words.length && items.length ? shown + ' of ' + items.length : '';
		}
	}

	function attach(config) {
		var list = document.querySelector(config.container);
		if (!list) {
			return;
		}
		var anchor = config.anchor(list);
		if (!anchor || !anchor.parentNode) {
			return;
		}
		var box = list.forkFilterBox;
		if (!box || !box.isConnected) {
			box = document.createElement('div');
			box.className = 'fork-list-filter';
			box.innerHTML =
				'<label class="fork-list-filter-field"><i class="ti-search" aria-hidden="true"></i>' +
				'<input type="search" class="form-control" autocomplete="off" spellcheck="false"></label>' +
				'<span class="fork-list-filter-count" aria-live="polite"></span>' +
				'<p class="fork-list-filter-empty" hidden>Nothing matches this filter.</p>';
			var input = box.querySelector('input');
			input.placeholder = config.placeholder;
			input.setAttribute('aria-label', config.placeholder);
			input.addEventListener('input', function () {
				apply(config, list, input.value);
			});
			// Esc clears the filter instead of bubbling to popups or the page
			input.addEventListener('keydown', function (e) {
				if (e.key === 'Escape' && input.value) {
					e.preventDefault();
					e.stopPropagation();
					input.value = '';
					apply(config, list, '');
				}
			});
			anchor.parentNode.insertBefore(box, anchor);
			list.forkFilterBox = box;
			// Edits inside the list (a category picked in a row, say) can change what matches
			list.addEventListener('change', function () {
				apply(config, list, input.value);
			});
		}
		// The list was just rebuilt (first load or after a save), so keep the current filter applied
		apply(config, list, box.querySelector('input').value);
	}

	$(document).ajaxSuccess(function (event, xhr, settings) {
		var url = (settings && settings.url) || '';
		LISTS.forEach(function (config) {
			if (config.api.test(url)) {
				attach(config);
			}
		});
	});
})();
