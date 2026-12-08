import { addThemeButtonsHint, removeThemeButtonsHint } from './hints.js';
import { getSettings as getExtensionSettings } from './settings-service.js';
import { loadPreset } from '../ui/preset-manager.js';

const MOONLIT_LISTENER_KEY = '__moonlitEchoesThemeSelectorListener';

function getMoonlitSettings() {
    const context = SillyTavern?.getContext?.();
    return getExtensionSettings(context) || {};
}

function isMoonlitPreset(presetName, settings) {
    if (!presetName || !settings?.presets) {
        return false;
    }
    return Object.prototype.hasOwnProperty.call(settings.presets, presetName);
}

function handleMoonlitThemeChange(event) {
    const settings = getMoonlitSettings();
    if (!settings.enabled) {
        return;
    }

    const themeSelector = event?.currentTarget ?? document.getElementById('themes');
    if (!themeSelector) {
        return;
    }

    const selectedTheme = themeSelector.value;
    if (!isMoonlitPreset(selectedTheme, settings)) {
        return;
    }

    if (settings.activePreset === selectedTheme) {
        return;
    }

    try {
        loadPreset(selectedTheme, { syncThemeSelector: false });
    } catch {
        // Ignore preset sync errors
    }
}

/**
 * Sync Moonlit's preset dropdown with `#themes` selection changes only.
 * Does NOT hijack `#ui_preset_*` import/export/save/update/delete buttons so
 * SillyTavern and TauriTavern native dialogs/pickers never double-fire.
 */
export function integrateWithThemeSelector() {
    const settings = getMoonlitSettings();
    const themeSelector = document.getElementById('themes');

    if (themeSelector && themeSelector[MOONLIT_LISTENER_KEY] !== handleMoonlitThemeChange) {
        if (themeSelector[MOONLIT_LISTENER_KEY]) {
            themeSelector.removeEventListener('change', themeSelector[MOONLIT_LISTENER_KEY]);
        }
        themeSelector.addEventListener('change', handleMoonlitThemeChange);
        themeSelector[MOONLIT_LISTENER_KEY] = handleMoonlitThemeChange;
    }

    if (settings.enabled) {
        addThemeButtonsHint();
    } else {
        removeThemeButtonsHint();
    }
}
