import { THEME_VERSION } from '../config/theme-info.js';
import { getSettings as getExtensionSettings } from './settings-service.js';

const HINT_ELEMENT_ID = 'moonlit-theme-buttons-hint';
const boundThemeSelectors = new WeakSet();
let lastHintElement = null;

function renderHintContent(hintElement, themeValue) {
    const currentTheme = typeof themeValue === 'string' ? themeValue : '';
    const isRivelleTheme = currentTheme.includes('- by Rivelle');

    if (isRivelleTheme) {
        hintElement.innerHTML = `<i class="fa-solid fa-info-circle"></i>  <b><span data-i18n="You are currently using the third-party extension theme">You are currently using the third-party extension theme</span> Moonlit Echoes Theme <a href="https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme" target="_blank" rel="noopener noreferrer">${THEME_VERSION}</a></b><br>
        <small><span data-i18n="Thank you for choosing my theme! This extension is unofficial. For issues, please contact">Thank you for choosing my theme! This extension is unofficial. For issues, please contact</span> <a href="https://github.com/RivelleDays" target="_blank" rel="noopener noreferrer">Rivelle</a></small>`;
        hintElement.style.borderLeft = '3px solid var(--customThemeColor)';
    } else {
        hintElement.innerHTML = `<i class="fa-solid fa-info-circle"></i>  <b><span data-i18n="You are currently using the third-party extension theme">You are currently using the third-party extension theme</span> Moonlit Echoes Theme <a href="https://github.com/RivelleDays/SillyTavern-MoonlitEchoesTheme" target="_blank" rel="noopener noreferrer">${THEME_VERSION}</a></b><br>
        <small><span data-i18n="customThemeIssue">This unofficial extension may not work with all custom themes. Please troubleshoot first; if confirmed, contact</span> <a href="https://github.com/RivelleDays" target="_blank" rel="noopener noreferrer">Rivelle</a></small>`;
        hintElement.style.borderLeft = '3px solid var(--SmartThemeBodyColor)';
    }
}

function handleThemeSelectorChange(event) {
    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);
    if (!settings?.enabled) {
        return;
    }

    const hintElement = document.getElementById(HINT_ELEMENT_ID);
    if (!hintElement) {
        return;
    }

    const themeValue = event?.currentTarget?.value ?? context?.powerUserSettings?.theme ?? '';
    renderHintContent(hintElement, themeValue);
}

/**
 * Remove the Moonlit theme buttons hint if present (including when its parent
 * panel was parked by TauriTavern), releasing any cached reference.
 */
export function removeThemeButtonsHint() {
    const existingHint = document.getElementById(HINT_ELEMENT_ID);
    if (existingHint) {
        existingHint.remove();
    }
    if (lastHintElement && lastHintElement !== existingHint) {
        lastHintElement.remove();
    }
    lastHintElement = null;
}

/**
 * Refresh the hint message/border to match a new active theme if currently mounted.
 *
 * @param {string} [themeName] - Active host theme name.
 */
export function updateThemeButtonsHint(themeName) {
    const hintElement = document.getElementById(HINT_ELEMENT_ID);
    if (!hintElement) {
        return;
    }
    const context = SillyTavern?.getContext?.();
    const themeValue = themeName ?? document.getElementById('themes')?.value ?? context?.powerUserSettings?.theme ?? '';
    renderHintContent(hintElement, themeValue);
}

/**
 * Ensure the Moonlit theme buttons hint is visible when the theme is enabled,
 * attaching at most one idempotent listener on `#themes`.
 */
export function addThemeButtonsHint() {
    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);

    if (!settings?.enabled) {
        removeThemeButtonsHint();
        return;
    }

    const themesContainer = document.getElementById('UI-presets-block');
    if (!themesContainer) {
        return;
    }

    const themeSelector = document.getElementById('themes');
    const currentTheme = themeSelector?.value || context?.powerUserSettings?.theme || '';

    let hintElement = document.getElementById(HINT_ELEMENT_ID);
    if (!hintElement) {
        hintElement = document.createElement('small');
        hintElement.id = HINT_ELEMENT_ID;
        hintElement.style.margin = '5px 0';
        hintElement.style.padding = '5px 10px';
        hintElement.style.display = 'block';
        hintElement.style.lineHeight = '1.5';
        themesContainer.appendChild(hintElement);
    }

    lastHintElement = hintElement;
    renderHintContent(hintElement, currentTheme);

    if (themeSelector && !boundThemeSelectors.has(themeSelector)) {
        boundThemeSelectors.add(themeSelector);
        themeSelector.addEventListener('change', handleThemeSelectorChange);
    }
}
