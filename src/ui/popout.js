let popoutVisible = false;
let $popout = null;
let $drawerContent = null;
let wasDrawerOpen = false;

let settingsKey = '';
let dragElementFn = null;
let loadMovingUIStateFn = null;
let visibilityChangeCallback = null;

/**
 * Configure popout dependencies and callbacks.
 * @param {object} options
 * @param {string} options.settingsKey - Drawer settings key.
 * @param {Function} [options.dragElement] - Drag helper from RossAscends mods.
 * @param {Function} [options.loadMovingUIState] - Loader for persisted positions.
 * @param {Function} [options.onVisibilityChange] - Called with popout visibility state.
 */
export function configurePopout(options = {}) {
    settingsKey = options.settingsKey || settingsKey;
    dragElementFn = options.dragElement || dragElementFn;
    loadMovingUIStateFn = options.loadMovingUIState || loadMovingUIStateFn;
    visibilityChangeCallback = options.onVisibilityChange || visibilityChangeCallback;
}

/**
 * Returns whether the popout is currently visible.
 * @returns {boolean}
 */
export function isPopoutVisible() {
    return popoutVisible;
}

/**
 * Toggle the popout between open and closed states.
 */
export function togglePopout() {
    if (popoutVisible) {
        closePopout();
    } else {
        openPopout();
    }
}

function hasOpenModalPopup() {
    if (document.querySelector('dialog.popup[open]:not([closing]), dialog[open]:not([closing])')) {
        return true;
    }

    return $('.popup:not(dialog):not([closing]):visible, #dialogue_popup:visible').length > 0;
}

function prefersReducedMotion() {
    if (document.body?.classList.contains('reduced-motion')) {
        return true;
    }

    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

function getDrawerIcon($drawer) {
    return $drawer
        .children('.inline-drawer-header, .inline-drawer-toggle')
        .find('.inline-drawer-icon')
        .first();
}

/**
 * Open the settings popout and move the drawer content inside it.
 */
export function openPopout() {
    if (popoutVisible || !settingsKey) return;

    const $drawer = $(`#${settingsKey}-drawer`);
    const $movingDivs = $('#movingDivs');
    if ($drawer.length === 0 || $movingDivs.length === 0) return;

    let $drawerContentElement = $drawer.children('.inline-drawer-content').first();
    if ($drawerContentElement.length === 0) {
        $drawerContentElement = $drawer.find('.inline-drawer-content').first();
    }
    if ($drawerContentElement.length === 0) return;

    // Record open/closed state from .inline-drawer-icon.up without triggering
    // a header click (which schedules TauriTavern's WAAPI close animation).
    const $drawerIcon = getDrawerIcon($drawer);
    wasDrawerOpen = $drawerIcon.length > 0
        ? $drawerIcon.hasClass('up')
        : $drawerContentElement.is(':visible');

    // Cancel any in-flight jQuery or WAAPI drawer animations before moving content.
    $drawerContentElement.stop(true, true);
    const rawContentEl = $drawerContentElement[0];
    if (rawContentEl && typeof rawContentEl.getAnimations === 'function') {
        rawContentEl.getAnimations().forEach((animation) => animation.cancel());
    }

    // Clear any stale popout wrapper left over in the DOM.
    $('#moonlit_echoes_popout').stop(true, false).remove();

    $popout = $(`
        <div id="moonlit_echoes_popout" class="draggable" style="display: none;">
            <div class="panelControlBar flex-container" id="moonlitEchoesPopoutHeader">
                <div class="fa-solid fa-moon" style="margin-right: 10px;"></div>
                <div class="title">Moonlit Echoes Theme</div>
                <div class="flex1"></div>
                <div class="fa-solid fa-grip drag-grabber hoverglow"></div>
                <div class="fa-solid fa-circle-xmark hoverglow dragClose floating_panel_close"></div>
            </div>
            <div id="moonlit_echoes_content_container"></div>
        </div>
    `);

    $movingDivs.append($popout);

    $drawerContentElement
        .detach()
        .appendTo($popout.find('#moonlit_echoes_content_container'))
        .show()
        .css('display', 'block');
    $drawerContent = $drawerContentElement;

    if (typeof loadMovingUIStateFn === 'function') {
        try {
            loadMovingUIStateFn();
        } catch (error) {
            // Silent error handling to avoid breaking UI.
        }
    }

    if (typeof dragElementFn === 'function') {
        try {
            dragElementFn($popout);
        } catch (error) {
            // Silent error handling to avoid breaking UI.
        }
    }

    $popout.find('.dragClose').on('click', () => closePopout());

    if (prefersReducedMotion()) {
        $popout.show();
    } else {
        $popout.stop(true, true).fadeIn(200);
    }

    setVisibility(true);

    $(document).off('keydown.moonlit_popout').on('keydown.moonlit_popout', (event) => {
        if (event.key !== 'Escape') return;
        if (event.defaultPrevented || hasOpenModalPopup()) return;
        closePopout();
    });
}

/**
 * Close the settings popout and return the drawer content to its original location.
 */
export function closePopout() {
    if (!popoutVisible && !$popout) return;

    $(document).off('keydown.moonlit_popout');

    const $currentPopout = $popout;
    const $currentDrawerContent = $drawerContent;
    const restoreOpen = wasDrawerOpen;

    // Cancel any in-flight fadeIn/fadeOut and return drawer content synchronously
    // before clearing popoutVisible so rapid close/reopen never creates an empty popout.
    if ($currentPopout) {
        $currentPopout.stop(true, false);
    }

    const $drawer = settingsKey ? $(`#${settingsKey}-drawer`) : $();
    if ($currentDrawerContent && $drawer.length > 0) {
        $currentDrawerContent.detach().appendTo($drawer);

        const $drawerIcon = getDrawerIcon($drawer);
        if ($drawerIcon.length > 0 && $drawerIcon.hasClass('up') !== restoreOpen) {
            $drawerIcon.toggleClass('up fa-circle-chevron-up', restoreOpen);
            $drawerIcon.toggleClass('down fa-circle-chevron-down', !restoreOpen);
        }

        if (restoreOpen) {
            $currentDrawerContent.show();
        } else {
            $currentDrawerContent.hide();
        }
    }

    if ($currentPopout) {
        $currentPopout.remove();
    }

    $popout = null;
    $drawerContent = null;
    wasDrawerOpen = false;
    setVisibility(false);
}

function setVisibility(visible) {
    popoutVisible = visible;

    if (typeof visibilityChangeCallback === 'function') {
        try {
            visibilityChangeCallback(visible);
        } catch (error) {
            // Silent error handling to avoid interrupting UI flow.
        }
    }
}
