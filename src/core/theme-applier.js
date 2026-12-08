const DYNAMIC_STYLE_ID = 'dynamic-theme-styles';
const RAW_CSS_STYLE_ID = 'moonlit-raw-css';
const CSS_BLOCK_PREFIX = 'css-block-';

const cssFileFetchTokens = new Map();
const extraCssVars = new Map();

/**
 * Insert a `<style>` or `<link>` element into `document.head` immediately before
 * `#custom-style` so User Settings Custom CSS always wins cascade ties.
 * Falls back to `document.head.appendChild(el)` if `#custom-style` is absent.
 *
 * @param {HTMLElement} el - Element to insert into `document.head`.
 */
export function insertStyleBeforeCustomStyle(el) {
    if (!el || !document.head) {
        return;
    }

    const customStyle = document.getElementById('custom-style');
    if (customStyle && customStyle.parentNode === document.head) {
        document.head.insertBefore(el, customStyle);
    } else {
        document.head.appendChild(el);
    }
}

function insertBeforePreferredAnchor(el, anchorIds) {
    if (!el || !document.head) {
        return;
    }

    for (const anchorId of anchorIds) {
        const anchor = document.getElementById(anchorId);
        if (anchor && anchor.parentNode === document.head && anchor !== el) {
            document.head.insertBefore(el, anchor);
            return;
        }
    }

    insertStyleBeforeCustomStyle(el);
}

function emitChatLayoutChanged() {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new Event('sillytavern:chat-layout-changed'));
    }
}

function isCssVarSetting(setting) {
    return Boolean(
        setting &&
        setting.varId &&
        setting.type !== 'checkbox' &&
        setting.type !== 'textarea' &&
        setting.varId !== 'rawCustomCss'
    );
}

function removeInlineCustomProperties(themeCustomSettingsList = []) {
    const rootStyle = document.documentElement?.style;
    if (!rootStyle) {
        return;
    }

    if (Array.isArray(themeCustomSettingsList)) {
        for (const setting of themeCustomSettingsList) {
            if (setting?.varId) {
                rootStyle.removeProperty(`--${setting.varId}`);
            }
        }
    }

    for (const varId of extraCssVars.keys()) {
        rootStyle.removeProperty(`--${varId}`);
    }
}

function writeDynamicThemeStyles(settings, themeCustomSettingsList, overrideVarId = null, overrideValue = undefined) {
    let themeStyleElement = document.getElementById(DYNAMIC_STYLE_ID);
    if (!themeStyleElement) {
        themeStyleElement = document.createElement('style');
        themeStyleElement.id = DYNAMIC_STYLE_ID;
        insertBeforePreferredAnchor(themeStyleElement, [RAW_CSS_STYLE_ID, 'custom-style']);
    }

    const lines = [':root {'];
    const writtenIds = new Set();

    if (Array.isArray(themeCustomSettingsList)) {
        for (const setting of themeCustomSettingsList) {
            if (!isCssVarSetting(setting)) {
                continue;
            }
            const { varId } = setting;
            const rawValue = varId === overrideVarId
                ? overrideValue
                : (settings[varId] !== undefined ? settings[varId] : setting.default);

            if (rawValue !== undefined && rawValue !== null && rawValue !== '') {
                lines.push(`  --${varId}: ${rawValue};`);
                writtenIds.add(varId);
            }
        }
    }

    for (const [varId, value] of extraCssVars.entries()) {
        if (!writtenIds.has(varId) && value !== undefined && value !== null && value !== '') {
            lines.push(`  --${varId}: ${value};`);
        }
    }

    lines.push('}');
    themeStyleElement.textContent = lines.join('\n');
}

/**
 * Create, update, or remove the `<style id="css-block-${setting.varId}">` tag
 * for a checkbox setting, decoupled from settings UI DOM lifecycle.
 *
 * @param {Object} setting - Setting definition containing `varId` and `cssBlock` or `cssFile`.
 * @param {boolean} enabled - Whether the checkbox CSS block should be active.
 */
export function applyCheckboxCssBlock(setting, enabled) {
    if (!setting || !setting.varId) {
        return;
    }

    const { varId, cssBlock, cssFile } = setting;
    const styleId = `${CSS_BLOCK_PREFIX}${varId}`;
    const nextToken = (cssFileFetchTokens.get(varId) || 0) + 1;
    cssFileFetchTokens.set(varId, nextToken);

    const existing = document.getElementById(styleId);
    if (!enabled) {
        if (existing) {
            existing.remove();
        }
        return;
    }

    if (cssFile) {
        const cssUrl = new URL(`../../css/${cssFile}`, import.meta.url).href;
        fetch(cssUrl)
            .then((response) => (response.ok ? response.text() : ''))
            .then((cssText) => {
                if (cssFileFetchTokens.get(varId) !== nextToken) {
                    return;
                }
                if (!cssText) {
                    const stale = document.getElementById(styleId);
                    if (stale) stale.remove();
                    return;
                }
                let styleElement = document.getElementById(styleId);
                if (!styleElement) {
                    styleElement = document.createElement('style');
                    styleElement.id = styleId;
                    insertBeforePreferredAnchor(styleElement, [RAW_CSS_STYLE_ID, 'custom-style']);
                }
                styleElement.textContent = cssText;
            })
            .catch(() => {
                // Ignore missing optional cssFile without breaking theme application
            });
        return;
    }

    if (cssBlock) {
        let styleElement = existing;
        if (!styleElement) {
            styleElement = document.createElement('style');
            styleElement.id = styleId;
            insertBeforePreferredAnchor(styleElement, [RAW_CSS_STYLE_ID, 'custom-style']);
        }
        styleElement.textContent = cssBlock;
    }
}

/**
 * Apply all `type === 'checkbox'` CSS blocks for the given settings object.
 *
 * @param {Object} settings - Extension settings object.
 * @param {Array<Object>} themeCustomSettingsList - List of setting definitions.
 */
export function applyAllCheckboxStyles(settings, themeCustomSettingsList) {
    if (!settings || !Array.isArray(themeCustomSettingsList)) {
        return;
    }

    const extensionEnabled = settings.enabled !== false;

    for (const setting of themeCustomSettingsList) {
        if (setting?.type !== 'checkbox' || (!setting.cssBlock && !setting.cssFile)) {
            continue;
        }
        const checked = settings[setting.varId] !== undefined
            ? settings[setting.varId] === true
            : setting.default === true;
        applyCheckboxCssBlock(setting, extensionEnabled && checked);
    }
}

/**
 * Inject or remove raw unfiltered user CSS via `#moonlit-raw-css`, placed before `#custom-style`.
 *
 * @param {string} cssText - Raw CSS text.
 */
export function applyRawCustomCss(cssText) {
    const text = typeof cssText === 'string' ? cssText : '';
    const existing = document.getElementById(RAW_CSS_STYLE_ID);

    if (!text.trim()) {
        if (existing) {
            existing.remove();
        }
        return;
    }

    let rawStyle = existing;
    if (!rawStyle) {
        rawStyle = document.createElement('style');
        rawStyle.id = RAW_CSS_STYLE_ID;
        insertStyleBeforeCustomStyle(rawStyle);
    }
    rawStyle.textContent = text;
}

/**
 * Apply all theme CSS variables, checkbox CSS blocks, and raw custom CSS in a single pass.
 * Clears any stale inline `--*` variables on `document.documentElement` and notifies the host
 * chat layout listeners once done.
 *
 * @param {string} settingsKey - Extension settings key.
 * @param {Array<Object>} themeCustomSettingsList - Setting definitions.
 * @param {Object} [contextOverride] - Optional SillyTavern context override.
 */
export function applyAllThemeSettings(settingsKey, themeCustomSettingsList, contextOverride) {
    if (!settingsKey || !Array.isArray(themeCustomSettingsList)) {
        return;
    }

    const context = contextOverride || SillyTavern?.getContext?.();
    const settings = context?.extensionSettings?.[settingsKey];
    if (!settings) {
        return;
    }

    if (settings.enabled === false) {
        clearAllThemeStyles(themeCustomSettingsList);
        return;
    }

    removeInlineCustomProperties(themeCustomSettingsList);
    writeDynamicThemeStyles(settings, themeCustomSettingsList);
    applyAllCheckboxStyles(settings, themeCustomSettingsList);
    applyRawCustomCss(settings.rawCustomCss || '');
    emitChatLayoutChanged();
}

/**
 * Apply a single theme setting by dispatching on its setting type without writing
 * inline `!important` styles to `document.documentElement`.
 *
 * @param {string} settingsKey - Extension settings key.
 * @param {Array<Object>} themeCustomSettingsList - Setting definitions.
 * @param {string} varId - Setting variable ID.
 * @param {*} value - New setting value.
 * @param {Object} [contextOverride] - Optional SillyTavern context override.
 */
export function applySingleThemeSetting(settingsKey, themeCustomSettingsList, varId, value, contextOverride) {
    if (!varId) {
        return;
    }

    const context = contextOverride || SillyTavern?.getContext?.();
    const settings = settingsKey ? context?.extensionSettings?.[settingsKey] : null;
    const settingsList = Array.isArray(themeCustomSettingsList) ? themeCustomSettingsList : [];
    const setting = settingsList.find((item) => item?.varId === varId);

    // Ensure no legacy inline !important var shadows #dynamic-theme-styles
    document.documentElement?.style?.removeProperty(`--${varId}`);

    if (settings?.enabled !== false) {
        if (setting?.type === 'checkbox') {
            applyCheckboxCssBlock(setting, value === true || value === 'true');
        } else if (setting?.type === 'textarea' || varId === 'rawCustomCss') {
            applyRawCustomCss(typeof value === 'string' ? value : '');
        } else {
            if (!setting) {
                if (value === undefined || value === null || value === '') {
                    extraCssVars.delete(varId);
                } else {
                    extraCssVars.set(varId, value);
                }
            }
            writeDynamicThemeStyles(settings || {}, settingsList, varId, value);
        }
    }

    document.dispatchEvent(new CustomEvent('themeSettingChanged', {
        detail: { varId, value },
    }));
    emitChatLayoutChanged();
}

/**
 * Remove all style tags and inline custom properties injected by Moonlit Echoes.
 *
 * @param {Array<Object>} [themeCustomSettingsList=[]] - Setting definitions whose inline `--*` properties should be cleared.
 */
export function clearAllThemeStyles(themeCustomSettingsList = []) {
    const dynamicStyle = document.getElementById(DYNAMIC_STYLE_ID);
    if (dynamicStyle) {
        dynamicStyle.remove();
    }

    const rawStyle = document.getElementById(RAW_CSS_STYLE_ID);
    if (rawStyle) {
        rawStyle.remove();
    }

    // Cancel any in-flight external CSS block fetches
    for (const [varId, token] of cssFileFetchTokens.entries()) {
        cssFileFetchTokens.set(varId, token + 1);
    }

    document.querySelectorAll(`style[id^="${CSS_BLOCK_PREFIX}"]`).forEach((element) => {
        element.remove();
    });

    removeInlineCustomProperties(themeCustomSettingsList);
    extraCssVars.clear();
}
