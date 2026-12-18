/* Fork: ask before throwing away unsaved settings edits.
 *
 * Settings forms (.addFormTick) are saved with submitSettingsForm. Three things used to discard
 * edits that hadn't been saved yet, without a word:
 *   - closing the full-screen homepage item editor (button or Esc),
 *   - opening a settings page again, which reloads it through loadSettingsPage2,
 *   - reloading or leaving Organizr.
 */
(function () {
	'use strict';

	var bypass = false;
	var asking = false;
	var swallowEscapeUp = false;

	// Each form counts its real edits (input/change events; upstream's Save button also appears for
	// keys like Tab or Ctrl, so it isn't used). jQuery's delegated handler sees native events and
	// jQuery-triggered ones (select2, the code editors).
	function editCount(form) {
		return Number(form.getAttribute('data-fork-edits')) || 0;
	}

	function savedCount(form) {
		return Number(form.getAttribute('data-fork-saved')) || 0;
	}

	$(document).on('input change', '.addFormTick :input', function () {
		// Select2's search box is just a filter. Other unnamed fields don't get saved either, except
		// Ace's input, which is how some code editors (Netdata's custom data) report typing.
		if (this.classList.contains('select2-search__field') || (!this.name && !this.classList.contains('ace_text-input'))) {
			return;
		}
		var form = this.form || $(this).closest('form')[0];
		if (form) {
			form.setAttribute('data-fork-edits', String(editCount(form) + 1));
		}
	});

	// A save only counts once the server accepts it: upstream hides the Save button as soon as the
	// request is sent and leaves it hidden if the request fails. Remember which edit count each save
	// request carried and mark it saved on success; edits made after sending stay unsaved.
	var sending = null;
	if (typeof window.submitSettingsForm === 'function') {
		var submitSettingsForm = window.submitSettingsForm;
		window.submitSettingsForm = function (formId) {
			var form = typeof formId === 'string' ? document.getElementById(formId) : null;
			sending = form ? { form: form, edits: editCount(form) } : null;
			try {
				return submitSettingsForm.apply(this, arguments);
			} finally {
				sending = null;
			}
		};
	}

	$(document).ajaxSend(function (event, xhr, settings) {
		if (sending && /api\/v2\/config(\?|$)/.test((settings && settings.url) || '')) {
			xhr.forkSave = sending;
			sending = null;
		}
	});

	function markSaved(form, edits) {
		if (form && edits > savedCount(form)) {
			form.setAttribute('data-fork-saved', String(edits));
		}
	}

	// Plugin settings popups keep their <form> but reload its fields from the server when they open,
	// either through upstream (custom.js '[id$=-settings-button]' handler) or the plugin's own script
	// (HealthChecks). Once the old fields have been replaced their edits are gone, so everything up to
	// now counts as settled; a failed reload leaves the old fields, and their edits stay guarded.
	// Counts only ever go up, so a slow response from an earlier save can't mark newer edits as saved.
	var reloading = [];
	$(document).on('click', '[id$=-settings-button]', function () {
		var prefix = this.getAttribute('data-config-prefix');
		var items = prefix && prefix !== 'false' ? document.getElementById(prefix + '-settings-items') : null;
		var form = items ? items.closest('form') : null;
		if (form && items.firstElementChild) {
			reloading.push({ form: form, old: items.firstElementChild });
		}
	});

	$(document).ajaxSuccess(function (event, xhr) {
		var save = xhr && xhr.forkSave;
		var result = xhr && xhr.responseJSON && xhr.responseJSON.response ? xhr.responseJSON.response.result : '';
		if (save && result !== 'error') {
			markSaved(save.form, save.edits);
		}
		reloading = reloading.filter(function (entry) {
			if (entry.old.isConnected) {
				return true;
			}
			// The success handler that rebuilt the fields ran before this one. Settle on the next tick,
			// after the removal observer below has counted the old fields going away.
			setTimeout(function () {
				markSaved(entry.form, editCount(entry.form));
			}, 0);
			return false;
		});
	});

	// Some edits only remove a row (deleting a HealthChecks service, say) and fire no input/change.
	// Count removals of saved (named) fields inside a form as edits; replacing a whole page or editor
	// removes the form itself and isn't counted.
	if (window.MutationObserver) {
		new MutationObserver(function (mutations) {
			mutations.forEach(function (mutation) {
				if (!mutation.removedNodes.length || !mutation.target.closest) {
					return;
				}
				var form = mutation.target.closest('form.addFormTick');
				if (!form) {
					return;
				}
				var removedField = Array.prototype.some.call(mutation.removedNodes, function (node) {
					return node.nodeType === 1 && (node.matches('[name]') || !!node.querySelector('[name]'));
				});
				if (removedField) {
					form.setAttribute('data-fork-edits', String(editCount(form) + 1));
				}
			});
		}).observe(document.body, { childList: true, subtree: true });
	}

	function isDirty(form) {
		return !!form && editCount(form) > savedCount(form);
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
			// Another dialog over the editor (Weather's coordinate lookup, say) closes on keyup; keep
			// this keydown away from Custombox so it doesn't close the editor underneath
			if (openEditorForm()) {
				e.stopPropagation();
			}
			return;
		}
		var form = openEditorForm();
		if (!isDirty(form)) {
			return;
		}
		e.preventDefault();
		e.stopPropagation();
		// SweetAlert cancels on Escape keyup, so the release of this same key would answer the
		// question straight away; let the next Escape press do that instead
		swallowEscapeUp = true;
		confirmDiscard(function () {
			replay(function () {
				if (window.Custombox && Custombox.modal) {
					Custombox.modal.closeAll();
				}
			});
		});
	}, true);

	window.addEventListener('keyup', function (e) {
		if (swallowEscapeUp && e.key === 'Escape') {
			swallowEscapeUp = false;
			e.stopPropagation();
		}
	}, true);

	window.addEventListener('beforeunload', function (e) {
		if (hasDirtyForm(document)) {
			e.preventDefault();
			e.returnValue = '';
		}
	});
})();
