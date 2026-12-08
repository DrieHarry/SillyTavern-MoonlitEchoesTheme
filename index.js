/**
 * Moonlit Echoes Theme for SillyTavern
 * A beautiful theme with extensive customization options
 */

// Global settings and constants
import { EXTENSION_NAME, THEME_VERSION } from './src/config/theme-info.js';
export { THEME_VERSION } from './src/config/theme-info.js';

// Import required functions for drag functionality
import { dragElement } from '../../../RossAscends-mods.js';
import { loadMovingUIState } from '../../../power-user.js';
import { t } from '../../../i18n.js';
import { DEFAULT_PRESET_NAME } from './src/config/default-settings.js';
import {
    tabMappings,
    getThemeCustomSettings,
    registerCustomSetting,
} from './src/config/theme-settings.js';
import { settingsKey, getSettings as getExtensionSettings, saveSettings as saveExtensionSettings } from './src/services/settings-service.js';
import { initializeSlashCommands } from './src/services/slash-commands.js';
import { initExtension } from './src/bootstrap/init-extension.js';
import { onUserSettingsMounted } from './src/bootstrap/lifecycle-hooks.js';
import {
    registerChatDisplaySelect,
    ensureCustomChatStyleOptions,
    resolveCanonicalChatStyle,
    normalizeChatStyleValue,
    isBodyChatStyleSynced,
    applyChatStyle,
    clearMoonlitChatStyleClasses,
} from './src/services/chat-controls.js';
import { initControls, toggleSettingsPopout } from './src/ui/controls.js';
import {
    configurePresetManager,
    createPresetManagerUI,
    loadPreset,
    applyPresetToSettings,
    syncMoonlitPresetsWithThemeList,
} from './src/ui/preset-manager.js';
import { configureSettingsTabs, createTabbedSettingsUI } from './src/ui/settings-tabs.js';
import {
    configureSettingsFactory,
    createSettingItem,
    updateSettingsUI,
    addModernCompactStyles,
} from './src/ui/settings-factory.js';
import {
    insertStyleBeforeCustomStyle,
    applyAllThemeSettings as applyAllThemeSettingsCore,
    applySingleThemeSetting,
    applyCheckboxCssBlock as applyCheckboxCssBlockCore,
    applyAllCheckboxStyles as applyAllCheckboxStylesCore,
    applyRawCustomCss as applyRawCustomCssCore,
    clearAllThemeStyles,
} from './src/core/theme-applier.js';
import { initAvatarInjector, initFormSheldHeightMonitor } from './src/core/observers.js';
import { addThemeButtonsHint, removeThemeButtonsHint, updateThemeButtonsHint } from './src/services/hints.js';
import { integrateWithThemeSelector } from './src/services/theme-selector.js';

const STYLE_LINK_ID = 'MoonlitEchosTheme-style';
const EXTENSION_LINK_ID = 'MoonlitEchosTheme-extension';
const STYLE_SHEET_URL = new URL('./style.css', import.meta.url).href;
const EXTENSION_SHEET_URL = new URL('./extension.css', import.meta.url).href;
const FORBIDDEN_PRESET_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CHAT_DISPLAY_BOUND_KEY = '__moonlitChatDisplayBound';

const avatarInjector = initAvatarInjector();
const formSheldHeightController = initFormSheldHeightMonitor();

let uiInitialized = false;
let hostThemeSyncInitialized = false;
let customStyleObserver = null;
let observedCustomStyleEl = null;
let hostSyncScheduled = false;

export function applyAllThemeSettings(contextOverride) {
    return applyAllThemeSettingsCore(settingsKey, getThemeCustomSettings(), contextOverride);
}

/**
 * Apply a single theme setting by variable ID and value.
 *
 * @param {string} varId - CSS variable or setting ID.
 * @param {*} value - Setting value.
 * @param {Object} [contextOverride] - Optional SillyTavern context override.
 */
export function applyThemeSetting(varId, value, contextOverride) {
    return applySingleThemeSetting(settingsKey, getThemeCustomSettings(), varId, value, contextOverride);
}

function applyCheckboxCssBlockGuarded(setting, enabled) {
    const settings = getExtensionSettings(SillyTavern?.getContext?.());
    if (settings?.enabled === false) {
        applyCheckboxCssBlockCore(setting, false);
        return;
    }
    applyCheckboxCssBlockCore(setting, enabled);
}

function applyAllCheckboxStylesGuarded(settingsOverride, listOverride) {
    const settings = settingsOverride || getExtensionSettings(SillyTavern?.getContext?.());
    applyAllCheckboxStylesCore(settings, listOverride || getThemeCustomSettings());
}

function applyRawCustomCssGuarded(cssText) {
    const settings = getExtensionSettings(SillyTavern?.getContext?.());
    if (settings?.enabled === false) {
        applyRawCustomCssCore('');
        return;
    }
    applyRawCustomCssCore(cssText);
}

function emitChatLayoutChanged() {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new Event('sillytavern:chat-layout-changed'));
    }
}

function insertStylesheetLink(linkElement) {
    const dynamicStyles = document.getElementById('dynamic-theme-styles');
    if (dynamicStyles && dynamicStyles.parentNode === document.head) {
        document.head.insertBefore(linkElement, dynamicStyles);
        return;
    }
    insertStyleBeforeCustomStyle(linkElement);
}

/**
 * Load or cleanly tear down Moonlit Echoes stylesheets, injected style blocks,
 * body chat-style classes, observers, and theme hints.
 *
 * @param {boolean} shouldLoad - True to enable theme assets, false to tear them down completely.
 */
export function toggleCss(shouldLoad) {
    const existingLinkStyle = document.getElementById(STYLE_LINK_ID);
    const existingLinkExt = document.getElementById(EXTENSION_LINK_ID);

    if (shouldLoad) {
        if (!existingLinkStyle) {
            const linkStyle = document.createElement('link');
            linkStyle.id = STYLE_LINK_ID;
            linkStyle.rel = 'stylesheet';
            linkStyle.href = STYLE_SHEET_URL;
            insertStylesheetLink(linkStyle);
        }

        if (!existingLinkExt) {
            const linkExt = document.createElement('link');
            linkExt.id = EXTENSION_LINK_ID;
            linkExt.rel = 'stylesheet';
            linkExt.href = EXTENSION_SHEET_URL;
            insertStylesheetLink(linkExt);
        }

        const context = SillyTavern?.getContext?.();
        applyAllThemeSettings(context);

        if (document.body) {
            applyChatStyle(resolveCanonicalChatStyle(context), {
                persist: false,
                syncSelect: true,
                contextOverride: context,
            });
            avatarInjector.start();
            formSheldHeightController.start();
        }

        addThemeButtonsHint();
        emitChatLayoutChanged();
    } else {
        if (existingLinkStyle) existingLinkStyle.remove();
        if (existingLinkExt) existingLinkExt.remove();

        clearAllThemeStyles(getThemeCustomSettings());
        clearMoonlitChatStyleClasses();
        avatarInjector.stop();
        formSheldHeightController.stop();
        removeThemeButtonsHint();
        emitChatLayoutChanged();
    }
}

/**
 * Initialize UI elements, host state sync, observers, and events for the extension.
 */
export function initExtensionUI() {
    if (uiInitialized) {
        return;
    }
    uiInitialized = true;

    configureSettingsFactory({
        settingsKey,
        getThemeCustomSettings,
        applyThemeSetting,
        applyCheckboxCssBlock: applyCheckboxCssBlockGuarded,
        applyRawCustomCss: applyRawCustomCssGuarded,
        t,
    });

    configurePresetManager({
        settingsKey,
        themeVersion: THEME_VERSION,
        defaultPresetName: DEFAULT_PRESET_NAME,
        getThemeCustomSettings,
        applyAllThemeSettings,
        applyAllCheckboxStyles: applyAllCheckboxStylesGuarded,
        applyRawCustomCss: applyRawCustomCssGuarded,
        updateSettingsUI,
        updateThemeSelector,
        t,
    });

    configureSettingsTabs({
        t,
        tabMappings,
        getThemeCustomSettings,
        createSettingItem,
        addModernCompactStyles,
    });

    renderExtensionSettings();

    initControls({
        settingsKey,
        dragElement,
        loadMovingUIState,
        t,
    });

    addExtensionMenuButton();

    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context) || {};

    if (settings.enabled) {
        // Apply persisted settings directly without overwriting unsaved edits via applyActivePreset()
        applyAllThemeSettings(context);

        // Apply canonical chat style immediately without waiting for parked #chat_display
        applyChatStyle(resolveCanonicalChatStyle(context), {
            persist: false,
            syncSelect: true,
            contextOverride: context,
        });

        avatarInjector.start();
        formSheldHeightController.start();
        initializeSlashCommands();
    }

    // Targeted observation on #user-settings-block handles parked panels cleanly
    onUserSettingsMounted(handleUserSettingsMounted);

    // Stay in sync with Dynamic Theme, per-chat theme bindings, and programmatic theme switches
    installHostThemeSync(context);
}

function handleUserSettingsMounted() {
    initChatDisplaySwitcher();
    integrateWithThemeSelector();
    syncMoonlitPresetsWithThemeList();
}

function ensureCustomStyleObserver() {
    const customStyleEl = document.getElementById('custom-style');
    if (!customStyleEl || customStyleEl === observedCustomStyleEl) {
        return;
    }

    if (customStyleObserver) {
        customStyleObserver.disconnect();
    }

    observedCustomStyleEl = customStyleEl;
    customStyleObserver = new MutationObserver(() => {
        scheduleHostThemeSync();
    });
    customStyleObserver.observe(customStyleEl, {
        childList: true,
        characterData: true,
        subtree: true,
    });
}

function syncFromHostThemeState() {
    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);
    if (!settings?.enabled) {
        return;
    }

    const hostTheme = context?.powerUserSettings?.theme;
    const hostChatDisplay = normalizeChatStyleValue(context?.powerUserSettings?.chat_display);

    if (hostChatDisplay !== null) {
        const chatSelect = document.getElementById('chat_display');
        const selectMismatch = Boolean(chatSelect && chatSelect.isConnected && chatSelect.value !== hostChatDisplay);
        if (!isBodyChatStyleSynced(hostChatDisplay) || selectMismatch) {
            applyChatStyle(hostChatDisplay, {
                persist: false,
                syncSelect: true,
                contextOverride: context,
            });
        }
    }

    if (
        hostTheme &&
        settings.presets &&
        Object.prototype.hasOwnProperty.call(settings.presets, hostTheme) &&
        settings.activePreset !== hostTheme
    ) {
        loadPreset(hostTheme, { syncThemeSelector: false });
    }

    updateThemeButtonsHint(hostTheme);
}

function scheduleHostThemeSync() {
    ensureCustomStyleObserver();
    if (hostSyncScheduled) {
        return;
    }
    hostSyncScheduled = true;
    const run = () => {
        hostSyncScheduled = false;
        syncFromHostThemeState();
    };
    if (typeof queueMicrotask === 'function') {
        queueMicrotask(run);
    } else {
        setTimeout(run, 0);
    }
}

function installHostThemeSync(context) {
    if (hostThemeSyncInitialized) {
        return;
    }
    hostThemeSyncInitialized = true;

    const chatChangedEvent = context?.eventTypes?.CHAT_CHANGED ?? 'chat_id_changed';
    context?.eventSource?.on?.(chatChangedEvent, () => {
        scheduleHostThemeSync();
        avatarInjector.refresh({ force: true });
    });

    const handleAvatarEdited = () => {
        avatarInjector.refresh({ force: true, bustCache: true });
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => avatarInjector.refresh({ force: true }));
        }
    };
    const handlePersonaChanged = () => {
        avatarInjector.refresh({ force: true });
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => avatarInjector.refresh({ force: true }));
        }
    };

    const characterEditedEvent = context?.eventTypes?.CHARACTER_EDITED ?? 'character_edited';
    const personaUpdatedEvent = context?.eventTypes?.PERSONA_UPDATED ?? 'persona_updated';
    const personaChangedEvent = context?.eventTypes?.PERSONA_CHANGED ?? 'persona_changed';
    context?.eventSource?.on?.(characterEditedEvent, handleAvatarEdited);
    context?.eventSource?.on?.(personaUpdatedEvent, handleAvatarEdited);
    context?.eventSource?.on?.(personaChangedEvent, handlePersonaChanged);

    window.addEventListener('tauritavern:dynamic_theme_changed', scheduleHostThemeSync);

    const colorSchemeQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    if (colorSchemeQuery) {
        if (typeof colorSchemeQuery.addEventListener === 'function') {
            colorSchemeQuery.addEventListener('change', scheduleHostThemeSync);
        } else if (typeof colorSchemeQuery.addListener === 'function') {
            colorSchemeQuery.addListener(scheduleHostThemeSync);
        }
    }

    ensureCustomStyleObserver();
}

/**
 * Adds a button to the Extensions dropdown menu for Moonlit Echoes Theme.
 */
function addExtensionMenuButton() {
    if (document.getElementById('moonlit-extension-menu-button')) {
        return;
    }

    const $extensions_menu = $('#extensionsMenu');
    if (!$extensions_menu.length) {
        return;
    }

    const $button = $(`
        <div id="moonlit-extension-menu-button" class="list-group-item flex-container flexGap5 interactable" title="Open Moonlit Echoes Theme Settings" data-i18n="[title]Open Moonlit Echoes Theme Settings" tabindex="0">
            <i class="fa-solid fa-moon"></i>
            <span>Moonlit Echoes</span>
        </div>
    `);

    $button.appendTo($extensions_menu);

    $button.on('click', () => {
        toggleSettingsPopout();
    });
}

/**
 * Add thumbnail setting tip in the settings panel.
 */
function addThumbnailTip(container) {
    if (!container || document.getElementById('moonlit-thumbnail-tip')) return;

    const tipContainer = document.createElement('div');
    tipContainer.id = 'moonlit-thumbnail-tip';
    tipContainer.classList.add('moonlit-tip-container');
    tipContainer.style.borderRadius = '5px';
    tipContainer.style.overflow = 'hidden';

    const tipHeader = document.createElement('div');
    tipHeader.classList.add('moonlit-tip-header');
    tipHeader.style.display = 'flex';
    tipHeader.style.alignItems = 'center';

    const tipIcon = document.createElement('i');
    tipIcon.classList.add('fa', 'fa-info-circle');
    tipIcon.style.marginRight = '8px';
    tipIcon.style.display = 'flex';
    tipIcon.style.alignItems = 'center';
    tipIcon.style.justifyContent = 'center';
    tipIcon.style.width = '16px';
    tipIcon.style.height = '16px';

    const tipTitle = document.createElement('span');
    tipTitle.textContent = t`Blurry or thumbnail-sized character images in chat?`;
    tipTitle.style.fontWeight = 'normal';

    const toggleIcon = document.createElement('i');
    toggleIcon.classList.add('fa', 'fa-chevron-down');
    toggleIcon.style.marginLeft = 'auto';
    toggleIcon.style.fontSize = '0.85em';
    toggleIcon.style.opacity = '0.8';
    toggleIcon.style.transition = 'transform 0.3s';
    toggleIcon.style.display = 'flex';
    toggleIcon.style.alignItems = 'center';
    toggleIcon.style.width = '16px';
    toggleIcon.style.justifyContent = 'center';

    tipHeader.appendChild(tipIcon);
    tipHeader.appendChild(tipTitle);
    tipHeader.appendChild(toggleIcon);
    tipContainer.appendChild(tipHeader);

    const tipContent = document.createElement('div');
    tipContent.classList.add('moonlit-tip-content');
    tipContent.style.padding = '0 10px';
    tipContent.style.display = 'none';

    tipContent.innerHTML = `
        <div style="line-height: 1.4;">
            <span data-i18n="Please refer to the">Please refer to the</span>
            <a href="https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme" target="_blank" rel="noopener noreferrer">Moonlit Echoes Theme GitHub README</a>
            <span data-i18n="and complete the necessary setup.">and complete the necessary setup.</span>
        </div>
    `;

    tipContainer.appendChild(tipContent);

    tipHeader.addEventListener('click', () => {
        const isExpanded = tipContent.style.display !== 'none';
        if (isExpanded) {
            tipContent.style.display = 'none';
            tipContent.style.padding = '0 10px';
            toggleIcon.style.transform = 'rotate(0deg)';
        } else {
            tipContent.style.display = 'block';
            tipContent.style.padding = '10px';
            toggleIcon.style.transform = 'rotate(180deg)';
        }
    });

    container.appendChild(tipContainer);
}

/**
 * Add a tip about available slash commands in the settings panel.
 */
function addSlashCommandsTip(container) {
    if (!container || document.getElementById('moonlit-slashcmd-tip')) return;

    const tipContainer = document.createElement('div');
    tipContainer.id = 'moonlit-slashcmd-tip';
    tipContainer.classList.add('moonlit-tip-container');
    tipContainer.style.borderRadius = '5px';
    tipContainer.style.overflow = 'hidden';

    const tipHeader = document.createElement('div');
    tipHeader.classList.add('moonlit-tip-header');
    tipHeader.style.display = 'flex';
    tipHeader.style.alignItems = 'center';

    const tipIcon = document.createElement('i');
    tipIcon.classList.add('fa', 'fa-terminal');
    tipIcon.style.marginRight = '8px';
    tipIcon.style.display = 'flex';
    tipIcon.style.alignItems = 'center';
    tipIcon.style.justifyContent = 'center';
    tipIcon.style.width = '16px';
    tipIcon.style.height = '16px';

    const tipTitle = document.createElement('span');
    tipTitle.textContent = t`Chat Style Slash Commands`;
    tipTitle.setAttribute('data-i18n', 'Chat Style Slash Commands');
    tipTitle.style.fontWeight = 'normal';

    const toggleIcon = document.createElement('i');
    toggleIcon.classList.add('fa', 'fa-chevron-down');
    toggleIcon.style.marginLeft = 'auto';
    toggleIcon.style.fontSize = '0.85em';
    toggleIcon.style.opacity = '0.8';
    toggleIcon.style.transition = 'transform 0.3s';
    toggleIcon.style.display = 'flex';
    toggleIcon.style.alignItems = 'center';
    toggleIcon.style.width = '16px';
    toggleIcon.style.justifyContent = 'center';

    tipHeader.appendChild(tipIcon);
    tipHeader.appendChild(tipTitle);
    tipHeader.appendChild(toggleIcon);
    tipContainer.appendChild(tipHeader);

    const tipContent = document.createElement('div');
    tipContent.classList.add('moonlit-tip-content');
    tipContent.style.padding = '0 10px';
    tipContent.style.display = 'none';

    tipContent.innerHTML = `
        <div style="line-height: 1.5;">
            <span style="font-weight:500;" data-i18n="Moonlit Echoes Styles:">Moonlit Echoes Styles:</span>
            <ul style="margin-top: 5px; margin-bottom: 10px; padding-left: 20px;">
                <li style="margin-bottom: 8px;"><code>/echostyle</code> - <span data-i18n="Switch to Echo style">Switch to Echo style</span></li>
                <li style="margin-bottom: 8px;"><code>/whisperstyle</code> - <span data-i18n="Switch to Whisper style">Switch to Whisper style</span></li>
                <li style="margin-bottom: 8px;"><code>/hushstyle</code> - <span data-i18n="Switch to Hush style">Switch to Hush style</span></li>
                <li style="margin-bottom: 8px;"><code>/ripplestyle</code> - <span data-i18n="Switch to Ripple style">Switch to Ripple style</span></li>
                <li><code>/tidestyle</code> - <span data-i18n="Switch to Tide style">Switch to Tide style</span></li>
            </ul>

            <span style="font-weight:500;" data-i18n="SillyTavern Safe Switch Commands:">SillyTavern Safe Switch Commands:</span>
            <ul style="margin-top: 5px; margin-bottom: 10px; padding-left: 20px;">
                <li style="margin-bottom: 8px;"><code>/moonlit-flat</code> - <span data-i18n="Switch to Flat style">Switch to Flat style</span></li>
                <li style="margin-bottom: 8px;"><code>/moonlit-bubble</code> - <span data-i18n="Switch to Bubble style">Switch to Bubble style</span></li>
                <li><code>/moonlit-document</code> - <span data-i18n="Switch to Document style">Switch to Document style</span></li>
            </ul>

            <div style="margin-top: 8px; margin-bottom: 5px; text-align: center;">
                <span data-i18n="For more commands, see">For more commands, see</span>
                <a class="menu_button menu_button_icon inline-flex interactable" href="https://docs.sillytavern.app/usage/st-script/" target="_blank" rel="noopener noreferrer" tabindex="0" style="margin-left: 5px; font-size: 0.9em;">
                    <i class="fa-solid fa-terminal"></i>
                    <span data-i18n="STscript Reference">STscript Reference</span>
                </a>
            </div>
        </div>
    `;

    tipContainer.appendChild(tipContent);

    tipHeader.addEventListener('click', () => {
        const isExpanded = tipContent.style.display !== 'none';
        if (isExpanded) {
            tipContent.style.display = 'none';
            tipContent.style.padding = '0 10px';
            toggleIcon.style.transform = 'rotate(0deg)';
        } else {
            tipContent.style.display = 'block';
            tipContent.style.padding = '10px';
            toggleIcon.style.transform = 'rotate(180deg)';
        }
    });

    container.appendChild(tipContainer);
}

/**
 * Update `#themes` selection when switching presets from Moonlit's preset selector,
 * only if the matching SillyTavern theme option exists and is not already selected.
 *
 * @param {string} presetName - Preset name.
 */
function updateThemeSelector(presetName) {
    const themeSelector = document.getElementById('themes');
    if (!themeSelector || !presetName) return;

    if (themeSelector.value === presetName) {
        return;
    }

    for (let i = 0; i < themeSelector.options.length; i += 1) {
        if (themeSelector.options[i].value === presetName) {
            themeSelector.selectedIndex = i;
            themeSelector.dispatchEvent(new Event('change'));
            return;
        }
    }
}

/**
 * Render extension settings panel with tabbed interface.
 * Relies on the host's delegated `.inline-drawer-toggle` handler for drawer open/close
 * (no conflicting custom click handler).
 */
function renderExtensionSettings() {
    const context = SillyTavern.getContext();
    const settingsContainer = document.getElementById(`${settingsKey}-container`) ?? document.getElementById('extensions_settings2');
    if (!settingsContainer) {
        return;
    }

    if (settingsContainer.querySelector(`#${settingsKey}-drawer`)) {
        return;
    }

    const inlineDrawer = document.createElement('div');
    inlineDrawer.id = `${settingsKey}-drawer`;
    inlineDrawer.classList.add('inline-drawer');
    settingsContainer.append(inlineDrawer);

    const inlineDrawerToggle = document.createElement('div');
    inlineDrawerToggle.classList.add('inline-drawer-toggle', 'inline-drawer-header');

    const extensionNameElement = document.createElement('b');
    extensionNameElement.textContent = EXTENSION_NAME;

    const inlineDrawerIcon = document.createElement('div');
    inlineDrawerIcon.classList.add('inline-drawer-icon', 'fa-solid', 'fa-circle-chevron-down', 'down');

    inlineDrawerToggle.append(extensionNameElement, inlineDrawerIcon);

    const inlineDrawerContent = document.createElement('div');
    inlineDrawerContent.classList.add('inline-drawer-content');

    inlineDrawer.append(inlineDrawerToggle, inlineDrawerContent);

    const settings = getExtensionSettings(context);

    addThemeCreatorInfo(inlineDrawerContent);

    const enabledCheckboxLabel = document.createElement('label');
    enabledCheckboxLabel.classList.add('checkbox_label');
    enabledCheckboxLabel.htmlFor = `${settingsKey}-enabled`;

    const enabledCheckbox = document.createElement('input');
    enabledCheckbox.id = `${settingsKey}-enabled`;
    enabledCheckbox.type = 'checkbox';
    enabledCheckbox.checked = settings.enabled;

    enabledCheckbox.addEventListener('change', () => {
        settings.enabled = enabledCheckbox.checked;
        toggleCss(settings.enabled);

        if (settings.enabled) {
            initializeSlashCommands();
        }

        saveExtensionSettings(context);
    });

    const enabledCheckboxText = document.createElement('span');
    enabledCheckboxText.textContent = t`Enable Moonlit Echoes Theme`;

    enabledCheckboxLabel.append(enabledCheckbox, enabledCheckboxText);
    inlineDrawerContent.append(enabledCheckboxLabel);

    const originalAvatarLabel = document.createElement('label');
    originalAvatarLabel.classList.add('checkbox_label');
    originalAvatarLabel.htmlFor = `${settingsKey}-use-original-avatars`;

    const originalAvatarCheckbox = document.createElement('input');
    originalAvatarCheckbox.id = `${settingsKey}-use-original-avatars`;
    originalAvatarCheckbox.type = 'checkbox';
    originalAvatarCheckbox.checked = settings.useOriginalAvatarImages !== false;

    originalAvatarCheckbox.addEventListener('change', () => {
        settings.useOriginalAvatarImages = originalAvatarCheckbox.checked;
        saveExtensionSettings(context);
        avatarInjector.refresh();
    });

    const originalAvatarText = document.createElement('span');
    originalAvatarText.textContent = t`Use original character avatars in chat messages`;

    originalAvatarLabel.append(originalAvatarCheckbox, originalAvatarText);
    inlineDrawerContent.append(originalAvatarLabel);

    const spacer = document.createElement('div');
    spacer.style.height = '15px';
    inlineDrawerContent.append(spacer);

    createPresetManagerUI(inlineDrawerContent, settings);

    addThumbnailTip(inlineDrawerContent);
    addSlashCommandsTip(inlineDrawerContent);

    const spacer2 = document.createElement('div');
    spacer2.style.height = '10px';
    inlineDrawerContent.append(spacer2);

    createTabbedSettingsUI(inlineDrawerContent, settings);

    addThemeVersionInfo(inlineDrawerContent);
}

/**
 * Add theme creator information to settings panel.
 *
 * @param {HTMLElement} container - Container to append creator info to.
 */
function addThemeCreatorInfo(container) {
    if (!container || document.getElementById('moonlit-echoes-creator')) return;

    const creatorContainer = document.createElement('div');
    creatorContainer.classList.add('moonlit-echoes', 'flex-container', 'flexFlowColumn');
    creatorContainer.style.marginTop = '5px';
    creatorContainer.style.marginBottom = '15px';
    creatorContainer.style.textAlign = 'center';

    creatorContainer.innerHTML = `
        <small id="moonlit-echoes-creator">
            <span>Created with Heartfelt Passion by</span>
            <a href="https://github.com/RivelleDays" target="_blank" rel="noopener noreferrer">Rivelle</a><br>
            <span>Dedicated to All 可愛 (Kind & Wonderful) People</span>
        </small>
    `;

    container.appendChild(creatorContainer);
}

/**
 * Add theme version information to settings panel.
 *
 * @param {HTMLElement} container - Container to append version info to.
 */
function addThemeVersionInfo(container) {
    if (!container || document.getElementById('moonlit-echoes-version')) return;

    const versionContainer = document.createElement('div');
    versionContainer.id = 'moonlit-echoes-version-container';
    versionContainer.classList.add('moonlit-echoes', 'flex-container', 'flexFlowColumn');
    versionContainer.style.marginTop = '5px';
    versionContainer.style.marginBottom = '15px';
    versionContainer.style.textAlign = 'center';

    versionContainer.innerHTML = `
        <small class="flex-container justifyCenter alignitemscenter">
            <span data-i18n="Moonlit Echoes Theme Version">Moonlit Echoes Theme Version</span>
            <a id="moonlit-echoes-version"
                href="https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme"
                target="_blank"
                rel="noopener noreferrer"
                style="margin-left: 5px;">${THEME_VERSION}</a>
        </small>
    `;

    container.appendChild(versionContainer);
}

/**
 * Wire `#chat_display` once mounted (including after TauriTavern unparks
 * `#user-settings-block-content`). Never restores `#themes.value` from
 * `localStorage.savedTheme`, and always injects options `3..7` before syncing.
 */
function initChatDisplaySwitcher() {
    const chatDisplaySelect = document.getElementById('chat_display');
    if (!chatDisplaySelect) return;

    registerChatDisplaySelect(chatDisplaySelect);
    ensureCustomChatStyleOptions(chatDisplaySelect, t);

    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);
    const canonicalStyle = resolveCanonicalChatStyle(context);

    if (chatDisplaySelect.value !== canonicalStyle) {
        chatDisplaySelect.value = canonicalStyle;
    }

    if (!chatDisplaySelect[CHAT_DISPLAY_BOUND_KEY]) {
        chatDisplaySelect[CHAT_DISPLAY_BOUND_KEY] = true;
        chatDisplaySelect.addEventListener('change', () => {
            const currentContext = SillyTavern?.getContext?.();
            const currentSettings = getExtensionSettings(currentContext);
            if (!currentSettings?.enabled) {
                clearMoonlitChatStyleClasses();
                return;
            }
            applyChatStyle(chatDisplaySelect.value, {
                persist: true,
                syncSelect: false,
                contextOverride: currentContext,
            });
        });
    }

    if (settings?.enabled && !isBodyChatStyleSynced(canonicalStyle)) {
        applyChatStyle(canonicalStyle, {
            persist: false,
            syncSelect: false,
            contextOverride: context,
        });
    }
}

/**
 * Dynamically add a new custom setting at runtime and mount it into the
 * tabbed settings UI without wiping the drawer.
 *
 * @param {Object} settingConfig - Setting configuration object.
 */
export function addCustomSetting(settingConfig) {
    if (!registerCustomSetting(settingConfig)) {
        return;
    }

    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);
    if (!settings) {
        return;
    }

    const defaultVal = settingConfig.default !== undefined
        ? settingConfig.default
        : settingConfig.defaultValue;

    if (settings[settingConfig.varId] === undefined) {
        settings[settingConfig.varId] = defaultVal;
    }

    saveExtensionSettings(context);

    if (settings.enabled) {
        applyThemeSetting(settingConfig.varId, settings[settingConfig.varId], context);
    }

    const drawerContent =
        document.querySelector(`#${settingsKey}-drawer .inline-drawer-content`) ||
        document.querySelector('#moonlit_echoes_content_container .inline-drawer-content');
    if (!drawerContent) {
        return;
    }

    const category = settingConfig.category || 'general';
    const existingSectionContent = drawerContent.querySelector(`#moonlit-section-${CSS.escape(category)} .moonlit-section-content`);
    if (existingSectionContent) {
        const settingItem = document.createElement('div');
        settingItem.classList.add('theme-setting-item');
        createSettingItem(settingItem, settingConfig, settings);
        existingSectionContent.appendChild(settingItem);
        return;
    }

    // Re-render only the tabbed container if a new section is needed
    const existingTabs = drawerContent.querySelector('.moonlit-tabs');
    if (existingTabs) {
        const versionFooter = drawerContent.querySelector('#moonlit-echoes-version-container');
        existingTabs.remove();
        createTabbedSettingsUI(drawerContent, settings);
        if (versionFooter && versionFooter.parentElement === drawerContent) {
            drawerContent.appendChild(versionFooter);
        }
    }
}

export { addModernCompactStyles };

function initializeThemeColorOnDemand() {
    applyAllThemeSettings();
    syncMoonlitPresetsWithThemeList();
}

function setupPublicMoonlitApi() {
    window.initializeThemeColorOnDemand = initializeThemeColorOnDemand;

    window.MoonlitEchoesTheme = {
        init() {
            applyAllThemeSettings();
            syncMoonlitPresetsWithThemeList();
        },

        addSetting: addCustomSetting,

        applySetting: applyThemeSetting,

        getSettings() {
            return getExtensionSettings();
        },

        getSettingsConfig() {
            return [...getThemeCustomSettings()];
        },

        presets: {
            getAll() {
                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);
                return settings?.presets || {};
            },

            getActive() {
                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);
                if (!settings) {
                    return { name: DEFAULT_PRESET_NAME, settings: {} };
                }
                const activeName = settings.activePreset || DEFAULT_PRESET_NAME;
                const presets = settings.presets || {};
                const activeSettings = Object.prototype.hasOwnProperty.call(presets, activeName)
                    ? presets[activeName]
                    : {};
                return {
                    name: activeName,
                    settings: activeSettings,
                };
            },

            create(name, settingsObj) {
                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);

                if (!settings?.presets || !name || typeof name !== 'string' || !name.trim() || FORBIDDEN_PRESET_KEYS.has(name)) {
                    return false;
                }

                settings.presets[name] = settingsObj && typeof settingsObj === 'object' ? { ...settingsObj } : {};
                saveExtensionSettings(context);
                syncMoonlitPresetsWithThemeList();

                return true;
            },

            load(name, options) {
                return loadPreset(name, options);
            },

            update(name, settingsObj) {
                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);

                if (!settings?.presets || !name || FORBIDDEN_PRESET_KEYS.has(name) || !Object.prototype.hasOwnProperty.call(settings.presets, name)) {
                    return false;
                }

                settings.presets[name] = settingsObj && typeof settingsObj === 'object'
                    ? { ...settingsObj }
                    : settings.presets[name];
                saveExtensionSettings(context);

                return true;
            },

            delete(name) {
                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);

                if (!settings?.presets || !name || name === DEFAULT_PRESET_NAME || FORBIDDEN_PRESET_KEYS.has(name)) {
                    return false;
                }

                if (!Object.prototype.hasOwnProperty.call(settings.presets, name)) {
                    return false;
                }

                if (Object.keys(settings.presets).length <= 1) {
                    return false;
                }

                delete settings.presets[name];

                if (settings.activePreset === name) {
                    const fallbackPreset = Object.prototype.hasOwnProperty.call(settings.presets, DEFAULT_PRESET_NAME)
                        ? DEFAULT_PRESET_NAME
                        : Object.keys(settings.presets)[0];
                    settings.activePreset = fallbackPreset;
                    applyPresetToSettings(fallbackPreset);
                }

                saveExtensionSettings(context);
                syncMoonlitPresetsWithThemeList();

                return true;
            },

            export(name) {
                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);

                if (!settings?.presets || !name || !Object.prototype.hasOwnProperty.call(settings.presets, name)) {
                    return null;
                }

                return {
                    moonlitEchoesPreset: true,
                    presetVersion: THEME_VERSION,
                    presetName: name,
                    settings: settings.presets[name],
                };
            },

            import(jsonData) {
                if (!jsonData || !jsonData.moonlitEchoesPreset || !jsonData.presetName || !jsonData.settings || typeof jsonData.settings !== 'object') {
                    return false;
                }

                const context = SillyTavern?.getContext?.();
                const settings = getExtensionSettings(context);
                const presetName = String(jsonData.presetName).trim();

                if (!settings?.presets || !presetName || FORBIDDEN_PRESET_KEYS.has(presetName)) {
                    return false;
                }

                const sanitized = {};
                for (const def of getThemeCustomSettings()) {
                    if (def?.varId && !FORBIDDEN_PRESET_KEYS.has(def.varId) && Object.prototype.hasOwnProperty.call(jsonData.settings, def.varId)) {
                        sanitized[def.varId] = jsonData.settings[def.varId];
                    }
                }

                settings.presets[presetName] = sanitized;
                saveExtensionSettings(context);
                syncMoonlitPresetsWithThemeList();

                return true;
            },
        },
    };

    window.formSheldHeightController = formSheldHeightController;
}

setupPublicMoonlitApi();
initExtension({ initExtensionUI, toggleCss });
