/* Fork: Tab Editor › Homepage Order lists every homepage item Organizr knows (40-odd) and marks the
 * ones that are turned off only by fading them. Add a switch to show just the items that are on (the
 * ones that actually appear on the homepage) and say what the faded tiles mean.
 *
 * Hidden items stay in the list, so the order numbers (based on each tile's position among all of
 * them) still work; turned-off items don't render anyway, so where they sit doesn't matter.
 */
(function () {
	'use strict';

	var STORAGE_KEY = 'forkHomepageOrderOnlyOn';

	function onlyOn() {
		try {
			return localStorage.getItem(STORAGE_KEY) !== 'false';
		} catch (e) {
			return true;
		}
	}

	function apply(list, bar) {
		var only = bar.querySelector('input').checked;
		var items = Array.prototype.slice.call(list.querySelectorAll('.sort-homepage'));
		var on = 0;
		items.forEach(function (item) {
			var isOn = !item.querySelector('.homepage-drag.faded');
			if (isOn) {
				on++;
			}
			item.style.display = only && !isOn ? 'none' : '';
		});
		bar.querySelector('.fork-order-count').textContent = on + ' of ' + items.length + ' turned on';
		bar.querySelector('.fork-order-legend').hidden = only;
	}

	function attach() {
		var list = document.getElementById('homepage-items-sort');
		if (!list || list.forkOrderBar) {
			return;
		}
		var bar = document.createElement('div');
		bar.className = 'fork-order-bar';
		bar.innerHTML =
			'<label class="fork-order-toggle"><input type="checkbox"> <span lang="en">Only show items that are turned on</span></label>' +
			'<span class="fork-order-count" aria-live="polite"></span>' +
			'<span class="fork-order-legend" lang="en">Faded items are turned off.</span>';
		var input = bar.querySelector('input');
		input.checked = onlyOn();
		input.addEventListener('change', function () {
			try {
				localStorage.setItem(STORAGE_KEY, input.checked ? 'true' : 'false');
			} catch (e) {}
			apply(list, bar);
		});
		list.parentNode.insertBefore(bar, list);
		list.forkOrderBar = bar;
		apply(list, bar);
	}

	$(document).ajaxSuccess(function (event, xhr, settings) {
		if (/api\/v2\/page\/settings_tab_editor_homepage_order(\?|$)/.test((settings && settings.url) || '')) {
			attach();
		}
	});
})();
