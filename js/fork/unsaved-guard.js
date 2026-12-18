/* Fork: ask before throwing away unsaved settings edits.
 *
 * Organizr marks a settings form as edited by showing its "#<form id>-save" button (custom.js
 * '.addFormTick :input' handler) and hides it again after saving (submitSettingsForm). Three things
 * used to discard those edits without a word:
 *   - closing the full-screen homepage item editor (button or Esc),
 *   - opening a settings page again, which reloads it through loadSettingsPage2,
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
			var id = form.getAttribute('id');
			var save = id ? document.getElementById(id + '-save') : null;
			if (!save || save.classList.contains('hidden')) {
				form.removeAttribute('data-fork-edited');
			}
		});
	});

	// getAttribute('id'), not .id: a form with an input named "id" returns that input from .id
	function isDirty(form) {
		var id = form && form.getAttribute('id');
		var save = id ? document.getElementById(id + '-save') : null;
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

	// Every way of opening a settings page (a click, jQuery's .trigger('click'), the phone dropdown)
	// ends in upstream's global loadSettingsPage2(api, '#pane', name), which replaces the pane. Wrap it
	// so an edited pane is only replaced once the user agrees. Bootstrap still switches to the pane, so
	// "Keep editing" leaves the user on that page with the edits in place.
	if (typeof window.loadSettingsPage2 === 'function') {
		var loadSettingsPage2 = window.loadSettingsPage2;
		window.loadSettingsPage2 = function (api, element) {
			var self = this;
			var args = arguments;
			var load = function () {
				return loadSettingsPage2.apply(self, args);
			};
			var panes = typeof element === 'string' ? document.querySelectorAll(element) : [];
			if (bypass || !Array.prototype.some.call(panes, hasDirtyForm)) {
				return load();
			}
			confirmDiscard(function () {
				replay(load);
			});
		};
	}

	// Capture on window runs before upstream's jQuery handlers (delegated from document)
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
		}
	}, true);

	// Custombox closes the editor on Esc (keydown, capture on document); ask first if it has unsaved
	// edits. While our own question is showing, keep Esc away from Custombox too: SweetAlert cancels
	// on keyup, so without this the editor would close underneath "Keep editing".
	window.addEventListener('keydown', function (e) {
		if (bypass || e.key !== 'Escape') {
			return;
		}
		if (asking) {
			e.stopPropagation();
			return;
		}
		if (document.querySelector('.swal-overlay--show-modal')) {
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
