import { defaultSettings, ensureSettingsStructure } from '../config/default-settings.js';
import { settingsKey, getSettings as getExtensionSettings, saveSettings as saveExtensionSettings } from '../services/settings-service.js';
import { registerDomReadyHandler } from './lifecycle-hooks.js';

/**
 * Initialize the Moonlit Echoes extension context and schedule UI setup.
 * Only persists settings if bootstrapping or migration actually mutated them.
 *
 * @param {{ initExtensionUI: Function, toggleCss: Function }} dependencies - Startup dependencies provided by index.js.
 */
export function initExtension({ initExtensionUI, toggleCss }) {
    const context = SillyTavern.getContext();

    let extensionSettings = getExtensionSettings(context);
    let mutated = false;

    if (!extensionSettings) {
        context.extensionSettings[settingsKey] = structuredClone(defaultSettings);
        extensionSettings = getExtensionSettings(context);
        mutated = true;
    }

    if (ensureSettingsStructure(extensionSettings)) {
        mutated = true;
    }

    for (const key of Object.keys(defaultSettings)) {
        if (key !== 'presets' && key !== 'activePreset' && extensionSettings[key] === undefined) {
            extensionSettings[key] = defaultSettings[key];
            mutated = true;
        }
    }

    if (mutated) {
        saveExtensionSettings(context);
    }

    toggleCss(extensionSettings.enabled);

    registerDomReadyHandler(initExtensionUI);
}
