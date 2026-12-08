import { getThemeCustomSettings } from './theme-settings.js';

export const DEFAULT_PRESET_NAME = 'Moonlit Echoes - by Rivelle';

/**
 * Generate default settings snapshot used for initial bootstrapping.
 */
function generateDefaultSettings() {
    const settings = {
        enabled: true,
        useOriginalAvatarImages: false,
        presets: {
            [DEFAULT_PRESET_NAME]: {},
        },
        activePreset: DEFAULT_PRESET_NAME,
    };

    getThemeCustomSettings().forEach((setting) => {
        settings[setting.varId] = setting.default;
        settings.presets[DEFAULT_PRESET_NAME][setting.varId] = setting.default;
    });

    return Object.freeze(settings);
}

export const defaultSettings = generateDefaultSettings();

/**
 * Ensure the settings structure is up-to-date.
 * Returns true if any migration or structural repair mutated `settings`.
 *
 * @param {Object} settings - Extension settings object.
 * @returns {boolean} Whether `settings` was modified.
 */
export function ensureSettingsStructure(settings) {
    if (!settings || typeof settings !== 'object') {
        return false;
    }

    let mutated = false;

    if (!settings.presets || typeof settings.presets !== 'object' || Array.isArray(settings.presets)) {
        settings.presets = {};
        mutated = true;
    }

    // Migrate legacy "Moonlit Echoes" preset name before resolving fallback/activePreset.
    if (Object.prototype.hasOwnProperty.call(settings.presets, 'Moonlit Echoes')) {
        if (!Object.prototype.hasOwnProperty.call(settings.presets, DEFAULT_PRESET_NAME)) {
            settings.presets[DEFAULT_PRESET_NAME] = settings.presets['Moonlit Echoes'];
        }

        delete settings.presets['Moonlit Echoes'];

        if (settings.activePreset === 'Moonlit Echoes') {
            settings.activePreset = DEFAULT_PRESET_NAME;
        }
        mutated = true;
    }

    if (Object.keys(settings.presets).length === 0) {
        settings.presets[DEFAULT_PRESET_NAME] = {};

        getThemeCustomSettings().forEach((setting) => {
            const { varId } = setting;
            settings.presets[DEFAULT_PRESET_NAME][varId] =
                settings[varId] !== undefined ? settings[varId] : setting.default;
        });
        mutated = true;
    }

    if (
        !settings.activePreset ||
        !Object.prototype.hasOwnProperty.call(settings.presets, settings.activePreset)
    ) {
        const fallbackPreset = Object.prototype.hasOwnProperty.call(settings.presets, DEFAULT_PRESET_NAME)
            ? DEFAULT_PRESET_NAME
            : (Object.keys(settings.presets)[0] || DEFAULT_PRESET_NAME);
        settings.activePreset = fallbackPreset;
        mutated = true;
    }

    return mutated;
}
