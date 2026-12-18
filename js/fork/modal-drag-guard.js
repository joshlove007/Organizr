/*
 * Fork: keep popups open when a drag ends outside them.
 *
 * When mousedown and mouseup land on different elements, browsers fire "click"
 * on their closest common parent. So selecting text in a popup and letting go
 * outside it looks like a click on the background, and Magnific Popup (tab,
 * user, group and category editors) and Custombox (homepage item editor) close.
 * We swallow that one click when the drag started inside the popup.
 * Bootstrap modals are left alone: Bootstrap already ignores these drags.
 */
(function () {
	var closeTargets = '.mfp-wrap, .mfp-container, .mfp-content, .mfp-bg, .custombox-content';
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
		var landedOnCloseTarget = e.target.matches(closeTargets);
		var startedOnCloseTarget = started instanceof Element && started.matches(closeTargets);
		if (landedOnCloseTarget && !startedOnCloseTarget) {
			e.stopImmediatePropagation();
			e.preventDefault();
		}
	}, true);
})();
