import { DEFAULT_PRESET_NAME } from '../config/default-settings.js';
import {
    themeCustomSettings as defaultThemeCustomSettings,
    getThemeCustomSettings as defaultGetThemeCustomSettings,
} from '../config/theme-settings.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const defaultTranslate = (strings, ...values) => strings.reduce((result, part, index) => {
    const value = index < values.length ? values[index] : '';
    return result + part + value;
}, '');

const noop = () => {};

let managerConfig = {
    settingsKey: '',
    themeVersion: '',
    defaultPresetName: DEFAULT_PRESET_NAME,
    t: defaultTranslate,
    themeCustomSettings: defaultThemeCustomSettings,
    getThemeCustomSettings: defaultGetThemeCustomSettings,
    applyAllThemeSettings: noop,
    applyAllCheckboxStyles: noop,
    applyRawCustomCss: noop,
    updateSettingsUI: noop,
    updateThemeSelector: null,
};

export function configurePresetManager(options = {}) {
    managerConfig = {
        ...managerConfig,
        ...options,
        defaultPresetName: options.defaultPresetName || managerConfig.defaultPresetName || DEFAULT_PRESET_NAME,
        t: options.t || managerConfig.t || defaultTranslate,
        themeCustomSettings: options.themeCustomSettings || managerConfig.themeCustomSettings,
        getThemeCustomSettings: options.getThemeCustomSettings || managerConfig.getThemeCustomSettings,
        applyAllThemeSettings: options.applyAllThemeSettings || managerConfig.applyAllThemeSettings,
        applyAllCheckboxStyles: options.applyAllCheckboxStyles || managerConfig.applyAllCheckboxStyles,
        applyRawCustomCss: options.applyRawCustomCss || managerConfig.applyRawCustomCss,
        updateSettingsUI: options.updateSettingsUI || managerConfig.updateSettingsUI,
        updateThemeSelector: options.updateThemeSelector !== undefined
            ? options.updateThemeSelector
            : managerConfig.updateThemeSelector,
    };
}

function hasOwn(obj, key) {
    return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
}

function isForbiddenKey(key) {
    return typeof key !== 'string' || !key.trim() || FORBIDDEN_KEYS.has(key);
}

function getDefaultPresetName() {
    return managerConfig.defaultPresetName || DEFAULT_PRESET_NAME;
}

function getSettingsDefinitions() {
    if (typeof managerConfig.getThemeCustomSettings === 'function') {
        return managerConfig.getThemeCustomSettings();
    }
    return managerConfig.themeCustomSettings || defaultThemeCustomSettings;
}

function getSettingDefault(setting) {
    return setting.default !== undefined ? setting.default : setting.defaultValue;
}

function getFallbackPresetName(presets) {
    const defaultName = getDefaultPresetName();
    if (hasOwn(presets, defaultName)) {
        return defaultName;
    }
    const presetNames = Object.keys(presets || {});
    return presetNames[0] || defaultName;
}

function getContextAndSettings() {
    const context = SillyTavern.getContext();
    const settings = managerConfig.settingsKey ? context.extensionSettings[managerConfig.settingsKey] : undefined;
    return { context, settings };
}

function buildPopupContent(title, message) {
    const wrapper = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = title;
    const paragraph = document.createElement('p');
    paragraph.textContent = message;
    wrapper.appendChild(heading);
    wrapper.appendChild(paragraph);
    return wrapper;
}

function notifySuccess(message) {
    toastr.success(message, '', { escapeHtml: true });
}

function notifyError(message) {
    toastr.error(message, '', { escapeHtml: true });
}

function snapshotCurrentSettings(settings) {
    const currentSettings = {};
    getSettingsDefinitions().forEach((setting) => {
        const varId = setting?.varId;
        if (!varId || FORBIDDEN_KEYS.has(varId)) return;
        currentSettings[varId] = settings[varId] !== undefined
            ? settings[varId]
            : getSettingDefault(setting);
    });
    return currentSettings;
}

function sanitizeImportedSettings(rawSettings) {
    const sanitized = {};
    if (!rawSettings || typeof rawSettings !== 'object' || Array.isArray(rawSettings)) {
        return sanitized;
    }

    getSettingsDefinitions().forEach((setting) => {
        const varId = setting?.varId;
        if (!varId || FORBIDDEN_KEYS.has(varId)) return;
        if (hasOwn(rawSettings, varId)) {
            sanitized[varId] = rawSettings[varId];
        }
    });

    return sanitized;
}

function syncThemeSelectorOption(presetName) {
    if (typeof managerConfig.updateThemeSelector === 'function') {
        managerConfig.updateThemeSelector(presetName);
        return;
    }

    const themeSelector = document.getElementById('themes');
    if (!themeSelector) return;

    for (let i = 0; i < themeSelector.options.length; i++) {
        if (themeSelector.options[i].value === presetName) {
            if (themeSelector.value !== presetName) {
                themeSelector.selectedIndex = i;
                themeSelector.dispatchEvent(new Event('change'));
            }
            break;
        }
    }
}

export function createPresetManagerUI(container, settingsOverride) {
    if (!container) {
        return;
    }

    const { settings: contextSettings } = getContextAndSettings();
    const settings = settingsOverride || contextSettings || {};
    const t = managerConfig.t;
    const defaultName = getDefaultPresetName();

    const presetManagerContainer = document.createElement('div');
    presetManagerContainer.id = 'moonlit-preset-manager';
    presetManagerContainer.classList.add('moonlit-preset-manager');
    presetManagerContainer.style.marginBottom = '5px';

    const presetTitle = document.createElement('h4');
    presetTitle.textContent = t`Moonlit Echoes Theme Presets`;
    presetTitle.style.marginBottom = '10px';
    presetManagerContainer.appendChild(presetTitle);

    const presetSelector = document.createElement('select');
    presetSelector.id = 'moonlit-preset-selector';
    presetSelector.classList.add('moonlit-preset-selector');
    presetSelector.style.width = '100%';

    const presets = settings.presets || { [defaultName]: {} };
    Object.keys(presets).forEach((presetName) => {
        const option = document.createElement('option');
        option.value = presetName;
        option.textContent = presetName;
        option.selected = settings.activePreset === presetName;
        presetSelector.appendChild(option);
    });

    presetSelector.addEventListener('change', () => {
        loadPreset(presetSelector.value);
    });

    presetManagerContainer.appendChild(presetSelector);

    const buttonsRow = document.createElement('div');
    buttonsRow.style.display = 'flex';
    buttonsRow.style.alignItems = 'center';
    buttonsRow.style.gap = '8px';
    buttonsRow.style.justifyContent = 'flex-start';

    const importButton = document.createElement('button');
    importButton.type = 'button';
    importButton.id = 'moonlit-preset-import';
    importButton.classList.add('menu_button');
    importButton.title = t`Import Preset`;
    importButton.innerHTML = '<i class="fa-solid fa-file-import"></i>';
    importButton.addEventListener('click', importPreset);
    buttonsRow.appendChild(importButton);

    const exportButton = document.createElement('button');
    exportButton.type = 'button';
    exportButton.id = 'moonlit-preset-export';
    exportButton.classList.add('menu_button');
    exportButton.title = t`Export Preset`;
    exportButton.innerHTML = '<i class="fa-solid fa-file-export"></i>';
    exportButton.addEventListener('click', exportActivePreset);
    buttonsRow.appendChild(exportButton);

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.id = 'moonlit-preset-save';
    saveButton.classList.add('menu_button');
    saveButton.title = t`Update Current Preset`;
    saveButton.innerHTML = '<i class="fa-solid fa-save"></i>';
    saveButton.addEventListener('click', updateCurrentPreset);
    buttonsRow.appendChild(saveButton);

    const newButton = document.createElement('button');
    newButton.type = 'button';
    newButton.id = 'moonlit-preset-new';
    newButton.classList.add('menu_button');
    newButton.title = t`Save as New Preset`;
    newButton.innerHTML = '<i class="fa-solid fa-file-circle-plus"></i>';
    newButton.addEventListener('click', saveAsNewPreset);
    buttonsRow.appendChild(newButton);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.id = 'moonlit-preset-delete';
    deleteButton.classList.add('menu_button');
    deleteButton.title = t`Delete Preset`;
    deleteButton.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    deleteButton.addEventListener('click', deleteCurrentPreset);
    buttonsRow.appendChild(deleteButton);

    presetManagerContainer.appendChild(buttonsRow);

    const fileInput = document.createElement('input');
    fileInput.id = 'moonlit-preset-file-input';
    fileInput.type = 'file';
    fileInput.accept = '.json';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', handlePresetFileSelected);
    presetManagerContainer.appendChild(fileInput);

    container.appendChild(presetManagerContainer);
}

function handlePresetFileSelected(event) {
    const inputElement = event.target;
    const file = inputElement?.files?.[0];
    if (!file) return;

    const t = managerConfig.t;
    const reader = new FileReader();

    reader.onerror = () => {
        const message = reader.error?.message || t`Invalid Moonlit Echoes theme preset file format`;
        notifyError(`${t`Error importing preset:`} ${message}`);
        inputElement.value = '';
    };

    reader.onload = (loadEvent) => {
        try {
            const jsonData = JSON.parse(String(loadEvent.target?.result ?? ''));

            if (
                !jsonData ||
                typeof jsonData !== 'object' ||
                !jsonData.moonlitEchoesPreset ||
                typeof jsonData.presetName !== 'string' ||
                !jsonData.settings ||
                typeof jsonData.settings !== 'object' ||
                Array.isArray(jsonData.settings)
            ) {
                throw new Error(t`Invalid Moonlit Echoes theme preset file format`);
            }

            let presetName = jsonData.presetName.trim();
            if (presetName.startsWith('[Moonlit] ')) {
                presetName = presetName.slice('[Moonlit] '.length).trim();
            }
            if (isForbiddenKey(presetName)) {
                throw new Error(t`Invalid Moonlit Echoes theme preset file format`);
            }

            const { context, settings } = getContextAndSettings();
            if (!settings) {
                throw new Error(t`Invalid Moonlit Echoes theme preset format`);
            }

            if (!settings.presets || typeof settings.presets !== 'object') {
                settings.presets = {};
            }

            settings.presets[presetName] = sanitizeImportedSettings(jsonData.settings);
            settings.activePreset = presetName;

            applyPresetToSettings(presetName);
            updatePresetSelector();
            syncMoonlitPresetsWithThemeList();

            context.saveSettingsDebounced();
            notifySuccess(t`Preset "${presetName}" imported successfully`);
        } catch (error) {
            notifyError(`${t`Error importing preset:`} ${error.message}`);
        } finally {
            inputElement.value = '';
        }
    };

    reader.readAsText(file);
}

export function importPreset() {
    const fileInput = document.getElementById('moonlit-preset-file-input');
    if (fileInput) {
        fileInput.click();
    } else {
        notifyError(managerConfig.t`File input element not found`);
    }
}

export function exportActivePreset() {
    const { settings } = getContextAndSettings();
    if (!settings) return;

    const t = managerConfig.t;
    const presetName = settings.activePreset;
    const preset = hasOwn(settings.presets, presetName) ? settings.presets[presetName] : null;

    if (!preset) {
        notifyError(t`Moonlit Echoes theme preset "${presetName}" not found`);
        return;
    }

    const exportData = {
        moonlitEchoesPreset: true,
        presetVersion: managerConfig.themeVersion,
        presetName,
        settings: preset,
    };

    const jsonString = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `[Moonlit] ${presetName.replace(/\s+/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    // Defer revocation for Safari/WKWebView and TauriTavern Web Host safety.
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    // TauriTavern's native download-bridge already reports actual Save Dialog delivery/cancel.
    if (!window.__TAURITAVERN__) {
        notifySuccess(t`Moonlit Echoes theme preset "${presetName}" exported successfully`);
    }
}

export function updateCurrentPreset() {
    const { context, settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    const t = managerConfig.t;
    const presetName = settings.activePreset;
    if (isForbiddenKey(presetName)) return;

    const commitUpdate = () => {
        settings.presets[presetName] = snapshotCurrentSettings(settings);
        context.saveSettingsDebounced();
        notifySuccess(t`Moonlit Echoes theme preset "${presetName}" updated successfully`);
    };

    const defaultName = getDefaultPresetName();
    if (presetName === defaultName && Object.keys(settings.presets).length > 1) {
        import('../../../../../popup.js').then(({ POPUP_TYPE, callGenericPopup }) => {
            callGenericPopup(
                buildPopupContent(
                    t`Update Current Preset`,
                    t`Are you sure you want to update the Default preset? This will overwrite the original settings.`
                ),
                POPUP_TYPE.CONFIRM
            ).then((confirmed) => {
                if (!confirmed) return;
                commitUpdate();
            });
        });
        return;
    }

    commitUpdate();
}

export function saveAsNewPreset() {
    const t = managerConfig.t;

    import('../../../../../popup.js').then(({ POPUP_TYPE, callGenericPopup }) => {
        callGenericPopup(
            buildPopupContent(
                t`Save New Moonlit Echoes Theme Preset`,
                t`Please enter a name for your new Moonlit Echoes theme preset:`
            ),
            POPUP_TYPE.INPUT,
            '',
            { placeholder: t`New preset name` }
        ).then((presetName) => {
            if (presetName === null || presetName === undefined || presetName === false) return;

            const trimmedName = String(presetName).trim();
            if (!trimmedName) {
                notifyError(t`Preset name cannot be empty`);
                return;
            }

            if (FORBIDDEN_KEYS.has(trimmedName)) {
                notifyError(t`Invalid Moonlit Echoes theme preset format`);
                return;
            }

            const { context, settings } = getContextAndSettings();
            if (!settings) return;

            if (!settings.presets || typeof settings.presets !== 'object') {
                settings.presets = {};
            }

            if (hasOwn(settings.presets, trimmedName)) {
                callGenericPopup(
                    buildPopupContent(
                        t`Confirm Overwrite`,
                        t`A preset named "${trimmedName}" already exists. Do you want to overwrite it?`
                    ),
                    POPUP_TYPE.CONFIRM
                ).then((confirmed) => {
                    if (!confirmed) return;
                    createNewPreset(trimmedName, context, settings);
                });
            } else {
                createNewPreset(trimmedName, context, settings);
            }
        });
    });
}

function createNewPreset(presetName, context, settings) {
    settings.presets[presetName] = snapshotCurrentSettings(settings);
    settings.activePreset = presetName;

    updatePresetSelector();
    syncMoonlitPresetsWithThemeList();
    context.saveSettingsDebounced();
    notifySuccess(managerConfig.t`Preset "${presetName}" saved successfully`);
}

export function deleteCurrentPreset() {
    const { context, settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    const t = managerConfig.t;
    const presetName = settings.activePreset;
    const defaultName = getDefaultPresetName();

    if (Object.keys(settings.presets).length <= 1) {
        notifyError(t`Cannot delete the only preset`);
        return;
    }

    if (presetName === defaultName) {
        notifyError(t`Cannot delete the Moonlit Echoes theme preset`);
        return;
    }

    import('../../../../../popup.js').then(({ POPUP_TYPE, callGenericPopup }) => {
        callGenericPopup(
            buildPopupContent(
                t`Delete Theme Preset`,
                t`Are you sure you want to delete the preset "${presetName}"?`
            ),
            POPUP_TYPE.CONFIRM
        ).then((confirmed) => {
            if (!confirmed) return;

            delete settings.presets[presetName];
            const fallbackPreset = getFallbackPresetName(settings.presets);
            settings.activePreset = fallbackPreset;

            applyPresetToSettings(fallbackPreset);
            updatePresetSelector();
            syncMoonlitPresetsWithThemeList();
            context.saveSettingsDebounced();
            notifySuccess(t`Preset "${presetName}" deleted successfully`);
        });
    });
}

export function loadPreset(presetName, { syncThemeSelector = true } = {}) {
    const { context, settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    const t = managerConfig.t;
    if (!hasOwn(settings.presets, presetName)) {
        notifyError(t`Moonlit Echoes theme preset "${presetName}" not found`);
        return;
    }

    settings.activePreset = presetName;
    applyPresetToSettings(presetName);
    updatePresetSelector();

    if (syncThemeSelector) {
        syncThemeSelectorOption(presetName);
    }

    context.saveSettingsDebounced();
    notifySuccess(t`Preset "${presetName}" loaded successfully`);
}

export function applyActivePreset() {
    const { settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    if (!settings.activePreset || !hasOwn(settings.presets, settings.activePreset)) {
        settings.activePreset = getFallbackPresetName(settings.presets);
    }

    applyPresetToSettings(settings.activePreset);
}

export function applyPresetToSettings(presetName) {
    const { settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    if (!hasOwn(settings.presets, presetName)) return;

    const preset = settings.presets[presetName];
    if (!preset || typeof preset !== 'object') return;

    getSettingsDefinitions().forEach((setting) => {
        const varId = setting?.varId;
        if (!varId || FORBIDDEN_KEYS.has(varId)) return;

        const defaultValue = getSettingDefault(setting);
        settings[varId] = hasOwn(preset, varId) && preset[varId] !== undefined
            ? preset[varId]
            : defaultValue;
    });

    // Apply all CSS variables, checkbox CSS blocks, and rawCustomCss in one batch.
    managerConfig.applyAllThemeSettings();
    managerConfig.updateSettingsUI();
}

export function updatePresetSelector() {
    const presetSelector = document.getElementById('moonlit-preset-selector');
    if (!presetSelector) return;

    const { settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    presetSelector.innerHTML = '';

    Object.keys(settings.presets).forEach((presetName) => {
        const option = document.createElement('option');
        option.value = presetName;
        option.textContent = presetName;
        option.selected = settings.activePreset === presetName;
        presetSelector.appendChild(option);
    });
}

export function syncMoonlitPresetsWithThemeList() {
    const { settings } = getContextAndSettings();
    if (!settings || !settings.presets) return;

    if (!settings.activePreset || !hasOwn(settings.presets, settings.activePreset)) {
        settings.activePreset = getFallbackPresetName(settings.presets);
    }

    updatePresetSelector();
}
