/* Fork: ask before throwing away unsaved settings edits.
 *
 * Organizr marks a settings form as edited by showing its "#<form id>-save" button (custom.js
 * '.addFormTick :input' handler) and hides it again after saving (submitSettingsForm). Three things
 * used to discard those edits without a word:
 *   - closing the full-screen homepage item editor (button or Esc),
 *   - clicking a settings page link, which reloads that page through loadSettingsPage2,
 *   - reloading or leaving Organizr.
 */
(function () {
	'use strict';

	var bypass = false;
	var asking = false;

	// Upstream shows the save button on any keydown in a field (Tab, Ctrl, arrows...), so also require a
	// real input/change event since the last save. jQuery's delegated handler sees both native events
	// and jQuery-triggered ones (select2, the code editors).
	$(document).on('input change', '.addFormTick :input', function () {
		var form = this.form || $(this).closest('form')[0];
		if (form) {
			form.setAttribute('data-fork-edited', '1');
		}
	});

	// After a save, upstream hides the form's save button; forget earlier edits on those forms
	$(document).ajaxSuccess(function (event, xhr, settings) {
		if (!/api\/v2\/config(\?|$)/.test((settings && settings.url) || '')) {
			return;
		}
		document.querySelectorAll('form.addFormTick[data-fork-edited]').forEach(function (form) {
			var save = form.id ? document.getElementById(form.id + '-save') : null;
			if (!save || save.classList.contains('hidden')) {
				form.removeAttribute('data-fork-edited');
			}
		});
	});

	function isDirty(form) {
		var save = form && form.id ? document.getElementById(form.id + '-save') : null;
		return !!save && !save.classList.contains('hidden') && form.hasAttribute('data-fork-edited');
	}

	function hasDirtyForm(root) {
		return !!root && Array.prototype.some.call(root.querySelectorAll('form.addFormTick'), isDirty);
	}

	function confirmDiscard(discard) {
		if (asking) {
			return;
		}
		asking = true;
		var answer = function (ok) {
			asking = false;
			if (ok) {
				discard();
			}
		};
		if (typeof swal !== 'function') {
			answer(window.confirm('You have unsaved changes. Discard them?'));
			return;
		}
		swal({
			title: 'Discard unsaved changes?',
			text: 'Some settings here have been changed but not saved.',
			icon: 'warning',
			dangerMode: true,
			buttons: {
				cancel: { text: 'Keep editing', value: false, visible: true },
				confirm: { text: 'Discard', value: true }
			}
		}).then(answer);
	}

	// Run an action without being intercepted again
	function replay(action) {
		bypass = true;
		try {
			action();
		} finally {
			bypass = false;
		}
	}

	function openEditorForm() {
		var content = document.querySelector('.custombox-content');
		return content ? content.querySelector('#editHomepageItem form.homepageForm') : null;
	}

	function settingsPageLink(target) {
		var link = target.closest ? target.closest('a[href^="#"]') : null;
		var item = link && link.parentElement;
		if (!item || !/loadSettingsPage2\(/.test(item.getAttribute('onclick') || '')) {
			return null;
		}
		return link;
	}

	// Capture on window runs before upstream's jQuery handlers (delegated from document) and inline onclicks
	window.addEventListener('click', function (e) {
		if (bypass) {
			return;
		}
		var close = e.target.closest ? e.target.closest('.close-editHomepageItemDiv') : null;
		if (close && isDirty(close.closest('form'))) {
			e.preventDefault();
			e.stopPropagation();
			confirmDiscard(function () {
				replay(function () {
					close.click();
				});
			});
			return;
		}
		var link = settingsPageLink(e.target);
		if (!link) {
			return;
		}
		var scope = link.closest('[id^="internal-"]') || document;
		var pane = scope.querySelector(link.getAttribute('href'));
		if (hasDirtyForm(pane)) {
			e.preventDefault();
			e.stopPropagation();
			confirmDiscard(function () {
				replay(function () {
					link.click();
				});
			});
		}
	}, true);

	// Custombox closes the editor on Esc; ask first if it has unsaved edits (a dialog that is already
	// open handles its own Esc)
	window.addEventListener('keydown', function (e) {
		if (bypass || e.key !== 'Escape' || document.querySelector('.swal-overlay--show-modal')) {
			return;
		}
		var form = openEditorForm();
		if (!isDirty(form)) {
			return;
		}
		e.preventDefault();
		e.stopPropagation();
		confirmDiscard(function () {
			replay(function () {
				if (window.Custombox && Custombox.modal) {
					Custombox.modal.closeAll();
				}
			});
		});
	}, true);

	window.addEventListener('beforeunload', function (e) {
		if (hasDirtyForm(document)) {
			e.preventDefault();
			e.returnValue = '';
		}
	});
})();
