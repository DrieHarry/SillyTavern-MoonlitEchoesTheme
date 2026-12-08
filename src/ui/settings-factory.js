import { t as defaultTranslate } from '../../../../../i18n.js';
import {
    themeCustomSettings as defaultThemeCustomSettings,
    getThemeCustomSettings as defaultGetThemeCustomSettings,
} from '../config/theme-settings.js';
import { getSettings as getExtensionSettings, saveSettings as saveExtensionSettings } from '../services/settings-service.js';
import { rgbaToHex, getAlphaFromRgba, hexToRgba, parseColorInput } from '../utils/color.js';

const SETTINGS_STYLES_ID = 'moonlit-modern-styles';
const SETTINGS_STYLES_URL = new URL('./settings-factory.css', import.meta.url).href;
const RAW_CSS_DEBOUNCE_MS = 150;

const noop = () => {};

let factoryConfig = {
    settingsKey: '',
    getThemeCustomSettings: defaultGetThemeCustomSettings,
    applyThemeSetting: noop,
    applyCheckboxCssBlock: noop,
    applyRawCustomCss: noop,
    t: defaultTranslate,
};

export function configureSettingsFactory(options = {}) {
    factoryConfig = {
        ...factoryConfig,
        ...options,
        getThemeCustomSettings: options.getThemeCustomSettings || factoryConfig.getThemeCustomSettings,
        applyThemeSetting: options.applyThemeSetting || factoryConfig.applyThemeSetting,
        applyCheckboxCssBlock: options.applyCheckboxCssBlock || factoryConfig.applyCheckboxCssBlock,
        applyRawCustomCss: options.applyRawCustomCss || factoryConfig.applyRawCustomCss,
        t: options.t || factoryConfig.t,
    };
}

function getSettingsDefinitions() {
    if (typeof factoryConfig.getThemeCustomSettings === 'function') {
        return factoryConfig.getThemeCustomSettings();
    }
    return defaultThemeCustomSettings;
}

function getCurrentSettings(context) {
    if (factoryConfig.settingsKey && context?.extensionSettings?.[factoryConfig.settingsKey]) {
        return context.extensionSettings[factoryConfig.settingsKey];
    }
    return getExtensionSettings(context);
}

function getSettingDefault(setting) {
    return setting.default !== undefined ? setting.default : setting.defaultValue;
}

function getSettingDisplayText(setting) {
    return setting.displayText ?? setting.name ?? setting.varId;
}

export function addModernCompactStyles() {
    if (document.getElementById(SETTINGS_STYLES_ID)) {
        return;
    }

    const linkElement = document.createElement('link');
    linkElement.id = SETTINGS_STYLES_ID;
    linkElement.rel = 'stylesheet';
    linkElement.href = SETTINGS_STYLES_URL;

    const customStyle = document.getElementById('custom-style');
    if (customStyle && customStyle.parentNode === document.head) {
        document.head.insertBefore(linkElement, customStyle);
    } else {
        document.head.appendChild(linkElement);
    }
}

export function createSettingItem(container, setting, settings) {
    const settingContainer = document.createElement('div');
    settingContainer.classList.add('theme-setting-container');

    if (setting.type !== 'checkbox') {
        const label = document.createElement('label');
        label.textContent = getSettingDisplayText(setting);
        settingContainer.appendChild(label);

        if (setting.description) {
            const description = document.createElement('small');
            description.textContent = setting.description;
            settingContainer.appendChild(description);
        }
    }

    switch (setting.type) {
        case 'color':    createColorPicker(settingContainer, setting, settings); break;
        case 'slider':   createSlider(settingContainer, setting, settings); break;
        case 'select':   createSelect(settingContainer, setting, settings); break;
        case 'text':     createTextInput(settingContainer, setting, settings); break;
        case 'checkbox': createCheckbox(settingContainer, setting, settings); break;
        case 'textarea': createTextareaInput(settingContainer, setting, settings); break;
        default:
            break;
    }

    container.appendChild(settingContainer);
}

function createColorPicker(container, setting, settings) {
    const context = SillyTavern.getContext();
    const t = factoryConfig.t;
    const { varId } = setting;
    const defaultValue = getSettingDefault(setting);
    const currentValue = settings[varId] ?? defaultValue;
    const initialHex = rgbaToHex(currentValue) || '#ffffff';
    const initialAlphaPercent = Math.round(getAlphaFromRgba(currentValue) * 100);

    const colorPickerContainer = document.createElement('div');
    colorPickerContainer.classList.add('theme-color-picker');
    colorPickerContainer.style.display = 'flex';
    colorPickerContainer.style.alignItems = 'center';
    colorPickerContainer.style.gap = '10px';
    colorPickerContainer.style.padding = '2px 0';
    colorPickerContainer.style.minHeight = '36px';

    const colorPreview = document.createElement('div');
    colorPreview.id = `cts-${varId}-preview`;
    colorPreview.classList.add('color-preview');
    colorPreview.style.width = '30px';
    colorPreview.style.height = '30px';
    colorPreview.style.minWidth = '30px';
    colorPreview.style.minHeight = '30px';
    colorPreview.style.borderRadius = '4px';
    colorPreview.style.border = '1px solid color-mix(in srgb, var(--SmartThemeBodyColor) 10%, transparent)';
    colorPreview.style.background = currentValue;
    colorPreview.style.cursor = 'pointer';
    colorPreview.style.boxShadow = '0 1px 3px var(--SmartThemeShadowColor)';

    const textInput = document.createElement('input');
    textInput.id = `cts-${varId}-text`;
    textInput.type = 'text';
    textInput.value = rgbaToHex(currentValue) || currentValue;
    textInput.classList.add('color-input-text');
    textInput.style.flex = '1';
    textInput.style.minWidth = '80px';
    textInput.style.minHeight = '28px';
    textInput.style.padding = '4px 6px';
    textInput.style.backgroundColor = 'var(--black30a)';
    textInput.style.border = '1px solid color-mix(in srgb, var(--SmartThemeBodyColor) 10%, transparent)';
    textInput.style.borderRadius = '4px';
    textInput.style.color = 'var(--SmartThemeBodyColor)';

    const colorInput = document.createElement('input');
    colorInput.id = `cts-${varId}-color`;
    colorInput.type = 'color';
    colorInput.value = initialHex;
    colorInput.style.width = '1px';
    colorInput.style.height = '1px';
    colorInput.style.opacity = '0';
    colorInput.style.position = 'absolute';
    colorInput.style.pointerEvents = 'auto';

    const alphaContainer = document.createElement('div');
    alphaContainer.style.display = 'flex';
    alphaContainer.style.flexDirection = 'column';
    alphaContainer.style.width = '120px';
    alphaContainer.style.gap = '3px';

    const alphaLabel = document.createElement('span');
    alphaLabel.textContent = t`Opacity`;
    alphaLabel.style.fontSize = '10px';
    alphaLabel.style.opacity = '0.7';
    alphaLabel.style.alignSelf = 'flex-start';

    const alphaRow = document.createElement('div');
    alphaRow.style.display = 'flex';
    alphaRow.style.alignItems = 'center';
    alphaRow.style.width = '100%';
    alphaRow.style.gap = '5px';

    const alphaSlider = document.createElement('input');
    alphaSlider.id = `cts-${varId}-alpha`;
    alphaSlider.classList.add('moonlit-alpha-slider');
    alphaSlider.type = 'range';
    alphaSlider.min = '0';
    alphaSlider.max = '100';
    alphaSlider.step = '1';
    alphaSlider.value = String(initialAlphaPercent);
    alphaSlider.style.flex = '1';
    alphaSlider.style.height = '5px';
    alphaSlider.style.backgroundColor = 'rgba(0, 0, 0, 0.3)';
    alphaSlider.style.borderRadius = '2px';
    alphaSlider.style.appearance = 'none';
    alphaSlider.style.outline = 'none';
    alphaSlider.style.setProperty('--thumb-color', initialHex);

    const alphaValue = document.createElement('span');
    alphaValue.id = `cts-${varId}-alpha-value`;
    alphaValue.textContent = String(initialAlphaPercent);
    alphaValue.style.minWidth = '28px';
    alphaValue.style.textAlign = 'right';

    function updateColorAndAlpha({ syncTextInput = false, explicitRgba = null } = {}) {
        const hexColor = rgbaToHex(colorInput.value) || '#ffffff';
        const clampedPercent = Math.min(100, Math.max(0, Math.round(Number(alphaSlider.value))));
        const alpha = clampedPercent / 100;
        const rgbaColor = explicitRgba || hexToRgba(hexColor, alpha);

        colorInput.value = hexColor;
        colorPreview.style.background = rgbaColor;
        alphaSlider.value = String(clampedPercent);
        alphaValue.textContent = String(clampedPercent);
        alphaSlider.style.setProperty('--thumb-color', hexColor);

        if (syncTextInput) {
            textInput.value = hexColor;
        }

        settings[varId] = rgbaColor;
        if (settings.enabled !== false) {
            factoryConfig.applyThemeSetting(varId, rgbaColor);
        }
        saveExtensionSettings(context);
    }

    function restoreTextInput() {
        const previousValue = settings[varId] ?? defaultValue;
        textInput.value = rgbaToHex(previousValue) || previousValue;
    }

    textInput.addEventListener('input', () => {
        const rawText = textInput.value.trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(rawText)) {
            const normalizedHex = rawText.toLowerCase();
            const rgbaColor = hexToRgba(normalizedHex, Number(alphaSlider.value) / 100);
            colorPreview.style.background = rgbaColor;
            colorInput.value = normalizedHex;
            alphaSlider.style.setProperty('--thumb-color', normalizedHex);
        }
    });

    textInput.addEventListener('change', () => {
        const rawText = textInput.value.trim();
        const parsed = parseColorInput(rawText);
        if (!parsed) {
            restoreTextInput();
            return;
        }

        const isOpaqueHexOnly = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(rawText);
        colorInput.value = parsed.hex;

        if (isOpaqueHexOnly) {
            updateColorAndAlpha({ syncTextInput: true });
        } else {
            const alphaPercent = Math.round(parsed.alpha * 100);
            alphaSlider.value = String(alphaPercent);
            updateColorAndAlpha({ syncTextInput: true, explicitRgba: parsed.rgba });
        }
    });

    textInput.addEventListener('focusout', () => {
        const rawText = textInput.value.trim();
        if (!parseColorInput(rawText)) {
            restoreTextInput();
        }
    });

    colorPreview.addEventListener('click', () => {
        colorInput.click();
    });

    colorInput.addEventListener('input', () => {
        updateColorAndAlpha({ syncTextInput: true });
    });

    alphaSlider.addEventListener('input', () => {
        updateColorAndAlpha({ syncTextInput: false });
    });

    alphaSlider.addEventListener('change', () => {
        const hexColor = rgbaToHex(colorInput.value) || '#ffffff';
        const alpha = Math.min(100, Math.max(0, Math.round(Number(alphaSlider.value)))) / 100;
        const nextRgba = hexToRgba(hexColor, alpha);
        if (settings[varId] !== nextRgba) {
            updateColorAndAlpha({ syncTextInput: false });
        }
    });

    alphaRow.appendChild(alphaSlider);
    alphaRow.appendChild(alphaValue);
    alphaContainer.appendChild(alphaLabel);
    alphaContainer.appendChild(alphaRow);

    colorPickerContainer.appendChild(colorPreview);
    colorPickerContainer.appendChild(textInput);
    colorPickerContainer.appendChild(alphaContainer);
    colorPickerContainer.appendChild(colorInput);

    container.appendChild(colorPickerContainer);
}

function createSlider(container, setting, settings) {
    const context = SillyTavern.getContext();
    const { varId, min, max, step } = setting;
    const defaultValue = getSettingDefault(setting);
    const initialValue = settings[varId] ?? defaultValue;

    const sliderContainer = document.createElement('div');
    sliderContainer.style.display = 'flex';
    sliderContainer.style.alignItems = 'center';
    sliderContainer.style.gap = '10px';
    sliderContainer.style.maxWidth = '480px';

    const slider = document.createElement('input');
    slider.id = `cts-slider-${varId}`;
    slider.type = 'range';
    slider.min = min;
    slider.max = max;
    slider.step = step;
    slider.value = initialValue;
    slider.classList.add('moonlit-neo-range-input');
    slider.style.flex = '1';

    const numberInput = document.createElement('input');
    numberInput.id = `cts-number-${varId}`;
    numberInput.type = 'number';
    numberInput.min = min;
    numberInput.max = max;
    numberInput.step = step;
    numberInput.value = initialValue;
    numberInput.classList.add('moonlit-neo-range-input');
    numberInput.style.width = '60px';

    slider.addEventListener('input', () => {
        numberInput.value = slider.value;
        settings[varId] = slider.value;
        if (settings.enabled !== false) {
            factoryConfig.applyThemeSetting(varId, slider.value);
        }
        saveExtensionSettings(context);
    });

    numberInput.addEventListener('change', () => {
        slider.value = numberInput.value;
        settings[varId] = numberInput.value;
        if (settings.enabled !== false) {
            factoryConfig.applyThemeSetting(varId, numberInput.value);
        }
        saveExtensionSettings(context);
    });

    sliderContainer.appendChild(slider);
    sliderContainer.appendChild(numberInput);
    container.appendChild(sliderContainer);
}

function createSelect(container, setting, settings) {
    const context = SillyTavern.getContext();
    const { varId, options } = setting;
    const defaultValue = getSettingDefault(setting);
    const initialValue = settings[varId] ?? defaultValue;

    const select = document.createElement('select');
    select.id = `cts-${varId}`;
    select.classList.add('widthNatural', 'flex1', 'margin0', 'moonlit-select');

    (options || []).forEach((option) => {
        const optionElement = document.createElement('option');
        optionElement.value = option.value;
        optionElement.textContent = option.label;
        optionElement.selected = initialValue === option.value;
        select.appendChild(optionElement);
    });

    select.addEventListener('change', () => {
        settings[varId] = select.value;
        if (settings.enabled !== false) {
            factoryConfig.applyThemeSetting(varId, select.value);
        }
        saveExtensionSettings(context);
    });

    container.appendChild(select);
}

function createTextInput(container, setting, settings) {
    const context = SillyTavern.getContext();
    const { varId } = setting;
    const defaultValue = getSettingDefault(setting);

    const input = document.createElement('input');
    input.id = `cts-${varId}`;
    input.type = 'text';
    input.value = settings[varId] ?? defaultValue ?? '';
    input.classList.add('text_pole', 'wide100p', 'widthNatural', 'flex1', 'margin0', 'moonlit-input');

    input.addEventListener('change', () => {
        settings[varId] = input.value;
        if (settings.enabled !== false) {
            factoryConfig.applyThemeSetting(varId, input.value);
        }
        saveExtensionSettings(context);
    });

    container.appendChild(input);
}

function createTextareaInput(container, setting, settings) {
    const context = SillyTavern.getContext();
    const { varId } = setting;
    const defaultValue = getSettingDefault(setting);

    const textarea = document.createElement('textarea');
    textarea.id = `cts-${varId}`;
    textarea.classList.add('text_pole', 'margin0', 'margin-r5', 'textarea_compact', 'monospace');
    textarea.rows = 10;
    textarea.spellcheck = false;
    textarea.value = settings[varId] ?? defaultValue ?? '';

    let debounceTimer = null;

    const applyNow = () => {
        if (debounceTimer !== null) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }

        settings[varId] = textarea.value;
        if (settings.enabled !== false) {
            if (varId === 'rawCustomCss') {
                factoryConfig.applyRawCustomCss(settings[varId]);
            } else {
                factoryConfig.applyThemeSetting(varId, settings[varId]);
            }
        }
        saveExtensionSettings(context);
    };

    textarea.addEventListener('input', () => {
        settings[varId] = textarea.value;
        if (debounceTimer !== null) {
            clearTimeout(debounceTimer);
        }
        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            applyNow();
        }, RAW_CSS_DEBOUNCE_MS);
    });

    textarea.addEventListener('change', applyNow);
    textarea.addEventListener('blur', applyNow);

    container.appendChild(textarea);
}

function createCheckbox(container, setting, settings) {
    const context = SillyTavern.getContext();
    const { varId, description } = setting;
    const defaultValue = getSettingDefault(setting);
    const displayText = getSettingDisplayText(setting);

    const checkboxContainer = document.createElement('div');
    checkboxContainer.classList.add('checkbox-container');
    checkboxContainer.style.display = 'flex';
    checkboxContainer.style.flexDirection = 'column';
    checkboxContainer.style.marginTop = '8px';

    const checkboxRow = document.createElement('div');
    checkboxRow.style.display = 'flex';
    checkboxRow.style.alignItems = 'center';

    const label = document.createElement('label');
    label.htmlFor = `cts-checkbox-${varId}`;
    label.textContent = displayText;
    label.style.marginRight = '8px';
    label.style.cursor = 'pointer';

    const checkbox = document.createElement('input');
    checkbox.id = `cts-checkbox-${varId}`;
    checkbox.type = 'checkbox';
    checkbox.checked = (settings[varId] ?? defaultValue) === true;
    checkbox.style.marginLeft = 'auto';

    checkbox.addEventListener('change', () => {
        settings[varId] = checkbox.checked;
        const effectiveEnabled = settings.enabled !== false && checkbox.checked;
        factoryConfig.applyCheckboxCssBlock(setting, effectiveEnabled);
        if (settings.enabled !== false) {
            factoryConfig.applyThemeSetting(varId, checkbox.checked);
        }
        saveExtensionSettings(context);
    });

    checkboxRow.appendChild(label);
    checkboxRow.appendChild(checkbox);
    checkboxContainer.appendChild(checkboxRow);

    if (description) {
        const descriptionElement = document.createElement('small');
        descriptionElement.textContent = description;
        descriptionElement.style.marginLeft = '0';
        descriptionElement.style.marginTop = '4px';
        descriptionElement.style.opacity = '0.7';
        descriptionElement.style.fontSize = '0.85em';
        checkboxContainer.appendChild(descriptionElement);
    }

    container.appendChild(checkboxContainer);
}

export function updateSettingsUI() {
    const context = SillyTavern.getContext();
    const settings = getCurrentSettings(context);
    if (!settings) return;

    getSettingsDefinitions().forEach((setting) => {
        const { varId, type } = setting;
        const value = settings[varId] !== undefined ? settings[varId] : getSettingDefault(setting);

        switch (type) {
            case 'color':
                updateColorPickerUI(varId, value);
                break;
            case 'slider':
                updateSliderUI(varId, value);
                break;
            case 'select':
                updateSelectUI(varId, value);
                break;
            case 'text':
                updateTextInputUI(varId, value);
                break;
            case 'textarea':
                updateTextareaUI(varId, value);
                break;
            case 'checkbox':
                updateCheckboxUI(varId, value);
                break;
            default:
                break;
        }
    });
}

export function updateColorPickerUI(varId, value) {
    const normalizedValue = value ?? '';
    const hexColor = rgbaToHex(normalizedValue);

    const colorPreview = document.querySelector(`#cts-${varId}-preview`);
    if (colorPreview) {
        colorPreview.style.background = normalizedValue;
    }

    const colorPicker = document.querySelector(`#cts-${varId}-color`);
    if (colorPicker && hexColor) {
        colorPicker.value = hexColor;
    }

    const textInput = document.querySelector(`#cts-${varId}-text`);
    if (textInput) {
        textInput.value = hexColor || normalizedValue;
    }

    const alphaSlider = document.querySelector(`#cts-${varId}-alpha`);
    const alphaValue = document.querySelector(`#cts-${varId}-alpha-value`);

    if (alphaSlider && alphaValue) {
        const alpha = getAlphaFromRgba(normalizedValue);
        const alphaPercent = Math.round(alpha * 100);
        alphaSlider.value = String(alphaPercent);
        alphaValue.textContent = String(alphaPercent);

        if (hexColor) {
            alphaSlider.style.setProperty('--thumb-color', hexColor);
        }
    }
}

function updateSliderUI(varId, value) {
    const normalizedValue = value ?? '';

    const slider = document.querySelector(`#cts-slider-${varId}`);
    if (slider) {
        slider.value = normalizedValue;
    }

    const numberInput = document.querySelector(`#cts-number-${varId}`);
    if (numberInput) {
        numberInput.value = normalizedValue;
    }
}

export function updateSelectUI(varId, value) {
    const select = document.querySelector(`#cts-${varId}`);
    if (!select) return;

    const settingConfig = getSettingsDefinitions().find((s) => s.varId === varId);
    if (settingConfig && Array.isArray(settingConfig.options)) {
        const needsRebuild = select.options.length !== settingConfig.options.length
            || settingConfig.options.some((option, idx) => select.options[idx]?.value !== String(option.value));

        if (needsRebuild) {
            select.innerHTML = '';
            settingConfig.options.forEach((option) => {
                const optionElement = document.createElement('option');
                optionElement.value = option.value;
                optionElement.textContent = option.label;
                select.appendChild(optionElement);
            });
        }
    }

    select.value = value ?? '';
}

export function updateTextInputUI(varId, value) {
    const input = document.querySelector(`#cts-${varId}`);
    if (input) {
        input.value = value ?? '';
    }
}

export function updateTextareaUI(varId, value) {
    const textarea = document.querySelector(`#cts-${varId}`);
    if (textarea) {
        textarea.value = value ?? '';
    }
}

export function updateCheckboxUI(varId, value) {
    const checkbox = document.querySelector(`#cts-checkbox-${varId}`);
    if (checkbox) {
        checkbox.checked = value === true;
    }
}
