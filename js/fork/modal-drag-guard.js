/*
 * Fork: keep popups open when a drag ends outside them.
 *
 * When mousedown and mouseup land on different elements, browsers fire "click"
 * on their closest common parent. So selecting text in a popup and letting go
 * outside it looks like a click on the backdrop, and Magnific Popup (tab, user,
 * group and category editors), Bootstrap modals and Custombox all close.
 * We swallow that one click when the drag started inside the popup.
 */
(function () {
	var backdrops = '.mfp-wrap, .mfp-container, .mfp-content, .mfp-bg, .modal, .modal-backdrop, .custombox-overlay';
	var downTarget = null;

	document.addEventListener('mousedown', function (e) {
		downTarget = e.target;
	}, true);

	document.addEventListener('click', function (e) {
		var started = downTarget;
		downTarget = null;
		if (!started || started === e.target || !(e.target instanceof Element)) {
			return;
		}
		var landedOnBackdrop = e.target.matches(backdrops);
		var startedOnBackdrop = started instanceof Element && started.matches(backdrops);
		if (landedOnBackdrop && !startedOnBackdrop) {
			e.stopImmediatePropagation();
			e.preventDefault();
		}
	}, true);
})();
