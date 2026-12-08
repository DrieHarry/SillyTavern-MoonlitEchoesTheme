import { configurePopout, togglePopout, isPopoutVisible } from './popout.js';

const CONTROLS_STYLE_ID = 'moonlit-controls-style';
const HEADER_FIX_STYLE_ID = 'moonlit-header-fix-style';
const MESSAGE_ACTION_SELECTOR = '.extraMesButtonsHint, .mes_edit, .mes_edit_buttons';
const INTERACTIVE_OR_DETAIL_SELECTOR = [
    'a',
    'button',
    'input',
    'textarea',
    'select',
    'summary',
    'label',
    '.mes_buttons',
    '.extraMesButtons',
    '.mes_edit_buttons',
    '.mes_reasoning_header',
    '.ch_name',
    '.mesIDDisplay',
    '.mes_timer',
    '.tokenCounterDisplay',
    '.mes_reasoning_details',
    '.extraMesButtonsHint',
    '.mes_edit',
].join(', ');

let currentSettingsKey = '';
let translateTag = null;
let messageClickHandlersInitialized = false;

/**
 * Initialize Moonlit Echoes UI controls.
 * @param {object} options
 * @param {string} options.settingsKey
 * @param {Function} options.t
 * @param {Function} options.dragElement
 * @param {Function} options.loadMovingUIState
 */
export function initControls(options = {}) {
    currentSettingsKey = options.settingsKey || currentSettingsKey;
    translateTag = options.t || translateTag;

    configurePopout({
        settingsKey: currentSettingsKey,
        dragElement: options.dragElement,
        loadMovingUIState: options.loadMovingUIState,
        onVisibilityChange: updateSidebarButtonState,
    });

    initializeSidebarButton();
    addSettingsPopoutButton();
    registerDrawerHeaderFix();
    ensureMessageClickHandlers();
}

export { togglePopout as toggleSettingsPopout } from './popout.js';

function insertStyleElement(styleElement) {
    const customStyle = document.getElementById('custom-style');
    if (customStyle && customStyle.parentNode === document.head) {
        document.head.insertBefore(styleElement, customStyle);
    } else {
        document.head.appendChild(styleElement);
    }
}

function initializeSidebarButton() {
    const $sidebarButtons = $('#sidebar-buttons');
    if ($sidebarButtons.length > 0 && $('#moonlit_sidebar_button').length === 0) {
        const buttonEl = document.createElement('div');
        buttonEl.id = 'moonlit_sidebar_button';
        buttonEl.className = 'fa-solid fa-moon';
        buttonEl.title = 'Moonlit Echoes';
        const $button = $(buttonEl);

        $sidebarButtons.append($button);

        $button.on('click', () => {
            togglePopout();
        });
    }

    if (!document.getElementById(CONTROLS_STYLE_ID)) {
        const styleElement = document.createElement('style');
        styleElement.id = CONTROLS_STYLE_ID;
        styleElement.textContent = `
            .moonlit-tip-container {
                margin: 10px 0;
                border: 1px solid color-mix(in srgb, var(--SmartThemeBodyColor) 10%, transparent);
                border-radius: 5px;
                overflow: hidden;
                font-size: 0.9em;
            }

            .moonlit-tip-header {
                padding: 6px 10px;
                background: color-mix(in srgb, var(--SmartThemeBodyColor) 10%, transparent);
                cursor: pointer;
                display: flex;
                align-items: center;
            }

            #moonlit_sidebar_button {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 40px;
                height: 40px;
                cursor: pointer;
                border-radius: 8px;
                margin-bottom: 5px;
                color: var(--SmartThemeBodyColor);
                transition: color 0.3s ease, background-color 0.3s ease, border-color 0.3s ease, opacity 0.3s ease, transform 0.3s ease;
                font-size: 16px;
            }

            #moonlit_sidebar_button:hover {
                background-color: color-mix(in srgb, var(--SmartThemeBodyColor) 15%, var(--SmartThemeBlurTintColor));
                transform: scale(1.05);
            }

            #moonlit_sidebar_button.active {
                background-color: var(--customThemeColor);
                color: var(--SmartThemeBodyColor);
            }

            #moonlit_echoes_popout {
                top: var(--topBarBlockSize);
                max-width: 100dvw;
                max-height: calc(var(--doc-height, 100dvh) - var(--topBarBlockSize));
                overflow: hidden;
                border-radius: 0;
                z-index: 4050;
                padding: 0;
                padding-bottom: 15px;
                border: 0;
                border-top: 1px solid color-mix(in srgb, var(--SmartThemeBodyColor) 25%, transparent);
            }

            #moonlit_echoes_content_container {
                padding: 0 15px;
                overflow: auto;
                max-height: calc(var(--doc-height, 100dvh) - var(--topBarBlockSize) - 65px);
            }

            #moonlit_echoes_content_container .moonlit-tab-buttons {
                position: sticky;
                top: 0;
                -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength));
                backdrop-filter: blur(var(--SmartThemeBlurStrength));
                background-color: var(--SmartThemeBlurTintColor);
                z-index: 100;
            }

            body.no-blur #moonlit_echoes_content_container .moonlit-tab-buttons {
                -webkit-backdrop-filter: none;
                backdrop-filter: none;
            }

            #moonlit_echoes_popout .panelControlBar {
                padding: 10px 15px;
                justify-content: space-between;
                align-items: center;
                position: sticky;
                top: 0;
                font-weight: 500;
                border-bottom: 1px solid color-mix(in srgb, var(--SmartThemeBodyColor) 25%, transparent);
            }

            #moonlit_echoes_popout .dragClose {
                cursor: pointer;
                margin-bottom: 5px;
            }

            @media screen and (max-width: 1000px) {
                #moonlit_echoes_popout {
                    max-height: calc(var(--doc-height, 100dvh) - var(--topBarBlockSize));
                }

                #moonlit_echoes_content_container .inline-drawer-content {
                    padding: 0;
                }
            }

            body.reduced-motion #moonlit_sidebar_button {
                transition: none;
            }

            @media (prefers-reduced-motion: reduce) {
                #moonlit_sidebar_button {
                    transition: none;
                }
            }
        `;

        insertStyleElement(styleElement);
    }

    updateSidebarButtonState();
}

function addSettingsPopoutButton() {
    if (!currentSettingsKey) return;
    if ($('#moonlit_settings_popout_button').length > 0) return;

    const $header = $(`#${currentSettingsKey}-drawer .inline-drawer-header`);
    if ($header.length === 0) return;

    const translate = getTranslate();
    const titleText = translate`Pop out settings to a floating window`;

    const buttonEl = document.createElement('i');
    buttonEl.id = 'moonlit_settings_popout_button';
    buttonEl.className = 'fa-solid fa-window-restore menu_button margin0 interactable';
    buttonEl.tabIndex = 0;
    buttonEl.title = titleText;
    buttonEl.setAttribute('data-i18n', '[title]Pop out settings to a floating window');
    const $button = $(buttonEl);

    const $title = $header.find('b');

    if ($title.length && !$title.parent().hasClass('title-container')) {
        $title.wrap('<div class="title-container" style="display: flex; align-items: center;"></div>');
    }

    $title.after($button);

    $button.css({
        'margin-left': '5px',
        'display': 'inline-flex',
        'vertical-align': 'middle',
    });

    $title.css({
        'flex': '0 1 auto',
        'white-space': 'nowrap',
        'overflow': 'hidden',
        'text-overflow': 'ellipsis',
    });

    $button.on('click', (event) => {
        event.stopPropagation();
        togglePopout();
    });

    $button.on('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            togglePopout();
        }
    });

    $header.css({
        'display': 'flex',
        'align-items': 'center',
        'justify-content': 'space-between',
    });
}

function registerDrawerHeaderFix() {
    if (!currentSettingsKey) return;

    const applyFix = () => fixDrawerHeaderLayout(currentSettingsKey);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyFix, { once: true });
    } else {
        applyFix();
    }
}

function fixDrawerHeaderLayout(settingsKey) {
    if (document.getElementById(HEADER_FIX_STYLE_ID)) return;

    const styleElement = document.createElement('style');
    styleElement.id = HEADER_FIX_STYLE_ID;
    styleElement.textContent = `
        #${settingsKey}-drawer .inline-drawer-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        #${settingsKey}-drawer .inline-drawer-header b {
            flex: 0 1 auto;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-right: 10px;
        }

        #moonlit_settings_popout_button {
            margin-left: 5px;
            margin-right: auto;
        }

        #${settingsKey}-drawer .title-container,
        #moonlit_echoes_popout .title-container {
            display: flex;
            align-items: center;
            flex: 1;
            min-width: 0;
        }

        #${settingsKey}-drawer .inline-drawer-icon {
            margin-left: auto;
        }
    `;

    insertStyleElement(styleElement);
}

function ensureMessageClickHandlers() {
    if (messageClickHandlersInitialized) return;
    document.addEventListener('click', onDocumentClickForMessageToggles);
    messageClickHandlersInitialized = true;
}

function getCurrentSettings() {
    if (!currentSettingsKey || typeof SillyTavern === 'undefined') {
        return null;
    }

    const context = SillyTavern.getContext?.();
    return context?.extensionSettings?.[currentSettingsKey] || null;
}

function onDocumentClickForMessageToggles(event) {
    const settings = getCurrentSettings();
    if (!settings?.enabled || !settings?.enableMessageDetails) {
        return;
    }

    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (!target) {
        return;
    }

    const messageElement = target.closest('.mes');

    if (messageElement) {
        if (target.closest(MESSAGE_ACTION_SELECTOR)) {
            messageElement.classList.add('active-message');
            return;
        }

        if (target.closest(INTERACTIVE_OR_DETAIL_SELECTOR)) {
            return;
        }

        messageElement.classList.toggle('active-message');
    } else {
        document.querySelectorAll('.mes.active-message').forEach((activeMessage) => {
            activeMessage.classList.remove('active-message');
        });
    }
}

function updateSidebarButtonState() {
    const $button = $('#moonlit_sidebar_button');
    if ($button.length === 0) return;

    if (isPopoutVisible()) {
        $button.addClass('active');
    } else {
        $button.removeClass('active');
    }
}

function getTranslate() {
    if (typeof translateTag === 'function') {
        return translateTag;
    }

    return (strings, ...values) => strings.reduce((result, part, index) => {
        const value = index < values.length ? values[index] : '';
        return result + part + value;
    }, '');
}
