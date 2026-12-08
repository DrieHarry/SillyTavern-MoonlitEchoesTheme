import { getSettings as getExtensionSettings } from './settings-service.js';

export const ALL_CHAT_STYLE_CLASSES = Object.freeze([
    'flatchat',
    'bubblechat',
    'documentstyle',
    'echostyle',
    'whisperstyle',
    'hushstyle',
    'ripplestyle',
    'tidestyle',
]);

export const MOONLIT_CHAT_STYLE_CLASSES = Object.freeze([
    'echostyle',
    'whisperstyle',
    'hushstyle',
    'ripplestyle',
    'tidestyle',
]);

export const CHAT_STYLE_VALUE_TO_CLASS = Object.freeze({
    0: 'flatchat',
    1: 'bubblechat',
    2: 'documentstyle',
    3: 'echostyle',
    4: 'whisperstyle',
    5: 'hushstyle',
    6: 'ripplestyle',
    7: 'tidestyle',
});

/**
 * Shared access to the host chat controls the extension augments.
 *
 * TauriTavern's panel runtime keeps closed settings drawers detached from the
 * document tree, so `document.getElementById` misses `#chat_display` while
 * its drawer is parked. The node itself stays alive, so once the chat display
 * switcher has resolved it we keep a reference for the rest of the session.
 *
 * @type {{ chatDisplaySelect?: HTMLSelectElement }}
 */
const chatControls = {};

/**
 * Normalize a numeric or string chat style value into `'0'..'7'`, or `null` if invalid.
 *
 * @param {string|number|null|undefined} value - Candidate chat display value.
 * @returns {string|null} Normalized `'0'..'7'` string or null.
 */
export function normalizeChatStyleValue(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    const key = String(value).trim();
    return Object.prototype.hasOwnProperty.call(CHAT_STYLE_VALUE_TO_CLASS, key) ? key : null;
}

/**
 * Resolve the canonical chat display style (`'0'..'7'`).
 * Treats `context.powerUserSettings.chat_display` as the single source of truth,
 * falling back to legacy `localStorage.savedChatStyle` ONLY when `chat_display`
 * is undefined or invalid.
 *
 * @param {object} [context=SillyTavern?.getContext?.()] - SillyTavern context.
 * @returns {string} Valid chat style value `'0'..'7'`.
 */
export function resolveCanonicalChatStyle(context = SillyTavern?.getContext?.()) {
    const hostValue = normalizeChatStyleValue(context?.powerUserSettings?.chat_display);
    if (hostValue !== null) {
        return hostValue;
    }

    try {
        const legacyValue = normalizeChatStyleValue(localStorage.getItem('savedChatStyle'));
        if (legacyValue !== null) {
            return legacyValue;
        }
    } catch {
        // Ignore storage errors in restricted contexts
    }

    return '0';
}

/**
 * Check whether custom Moonlit `<option value="3..7">` elements have been
 * appended to `#chat_display`. Guarding against missing options avoids the
 * SillyTavern `power-user.js` trap where dispatching `change` writes `NaN -> null -> 0`.
 *
 * @param {HTMLSelectElement|null} select - `#chat_display` select element.
 * @returns {boolean} True when all options `3..7` exist on `select`.
 */
export function hasCustomChatStyleOptions(select) {
    if (!select || typeof select.querySelector !== 'function') {
        return false;
    }
    for (let value = 3; value <= 7; value += 1) {
        if (!select.querySelector(`option[value="${value}"]`)) {
            return false;
        }
    }
    return true;
}

/**
 * Idempotently ensure Moonlit's custom chat style options (`3..7`) exist on `#chat_display`.
 *
 * @param {HTMLSelectElement|null} select - `#chat_display` select element.
 * @param {Function} translate - Localization tag function `t`.
 */
export function ensureCustomChatStyleOptions(select, translate) {
    if (!select) {
        return;
    }

    const t = typeof translate === 'function'
        ? translate
        : (strings) => strings[0];

    const customOptions = [
        ['3', t`Echo`],
        ['4', t`Whisper`],
        ['5', t`Hush`],
        ['6', t`Ripple`],
        ['7', t`Tide`],
    ];

    for (const [value, label] of customOptions) {
        let option = select.querySelector(`option[value="${value}"]`);
        if (!option) {
            option = document.createElement('option');
            option.value = value;
            select.appendChild(option);
        }
        option.textContent = label;
    }
}

/**
 * Remove only Moonlit's custom body chat-style classes (`echostyle..tidestyle`).
 */
export function clearMoonlitChatStyleClasses() {
    if (!document.body) {
        return;
    }
    document.body.classList.remove(...MOONLIT_CHAT_STYLE_CLASSES);
}

/**
 * Check whether `document.body` already has exclusively the expected class for `value`.
 *
 * @param {string|number} value - Chat style value (`0..7`).
 * @returns {boolean} True if body classes are already in exact sync.
 */
export function isBodyChatStyleSynced(value) {
    const normalized = normalizeChatStyleValue(value);
    if (!normalized || !document.body) {
        return false;
    }

    const expectedClass = CHAT_STYLE_VALUE_TO_CLASS[normalized];
    for (const className of ALL_CHAT_STYLE_CLASSES) {
        const hasClass = document.body.classList.contains(className);
        if (className === expectedClass ? !hasClass : hasClass) {
            return false;
        }
    }
    return true;
}

/**
 * Centralized chat style applicator used across startup, `#chat_display` changes,
 * slash commands, and Dynamic Theme / per-chat theme binding sync.
 *
 * Works cleanly even when `#user-settings-block-content` (and `#chat_display`)
 * is parked/detached by TauriTavern's panel runtime.
 *
 * @param {string|number} value - Chat display style (`0..7`).
 * @param {object} [options]
 * @param {boolean} [options.persist=false] - Update `powerUserSettings.chat_display` and save debounced.
 * @param {boolean} [options.syncSelect=true] - Sync `#chat_display.value` if mounted and custom options exist.
 * @param {boolean} [options.dispatchChange=false] - Dispatch `change` on `#chat_display` (strictly guarded).
 * @param {object|null} [options.contextOverride=null] - Optional SillyTavern context override.
 * @returns {boolean} True when a valid style value was applied.
 */
export function applyChatStyle(
    value,
    { persist = false, syncSelect = true, dispatchChange = false, contextOverride = null } = {},
) {
    const normalized = normalizeChatStyleValue(value);
    if (normalized === null) {
        return false;
    }

    const context = contextOverride || SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);
    const numericValue = Number(normalized);
    const targetClass = CHAT_STYLE_VALUE_TO_CLASS[normalized];

    if (document.body) {
        document.body.classList.remove(...ALL_CHAT_STYLE_CLASSES);
        if (targetClass && (numericValue <= 2 || settings?.enabled !== false)) {
            document.body.classList.add(targetClass);
        }
    }

    if (persist) {
        if (context?.powerUserSettings) {
            context.powerUserSettings.chat_display = numericValue;
        }
        context?.saveSettingsDebounced?.();
    }

    if (syncSelect) {
        const select = document.getElementById('chat_display');
        const canSelectValue =
            Boolean(select && select.isConnected) &&
            (numericValue <= 2 || hasCustomChatStyleOptions(select));

        if (canSelectValue) {
            if (select.value !== normalized) {
                select.value = normalized;
            }
            // Strictly guard synthetic change events: only dispatch when mounted AND custom options exist
            if (dispatchChange && hasCustomChatStyleOptions(select) && select.value === normalized) {
                select.dispatchEvent(new Event('change'));
            }
        }
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new Event('sillytavern:chat-layout-changed'));
    }

    if (settings?.enabled !== false) {
        window.updateAvatars?.();
    }

    return true;
}

/**
 * Publish the `#chat_display` element resolved by the chat display switcher.
 *
 * @param {HTMLSelectElement} chatDisplaySelect - Live chat display select element.
 */
export function registerChatDisplaySelect(chatDisplaySelect) {
    chatControls.chatDisplaySelect = chatDisplaySelect;
}

/**
 * Resolve the live `#chat_display` element even when its settings drawer is
 * currently detached from the document.
 *
 * @returns {HTMLSelectElement|null} The select element, or null when it has
 * never been reachable during this session.
 */
export function getChatDisplaySelect() {
    return document.getElementById('chat_display') ?? chatControls.chatDisplaySelect ?? null;
}
