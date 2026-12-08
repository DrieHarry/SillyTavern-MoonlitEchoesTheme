import { t } from '../../../../../i18n.js';
import { getSettings as getExtensionSettings } from './settings-service.js';
import { applyChatStyle } from './chat-controls.js';

let slashCommandsRegistered = false;

/**
 * Initialize slash commands once when the theme is enabled.
 * All 8 commands work even while TauriTavern has `#user-settings-block-content`
 * (and `#chat_display`) parked/detached from the DOM.
 */
export function initializeSlashCommands() {
    if (slashCommandsRegistered) {
        return;
    }

    const context = SillyTavern?.getContext?.();
    const settings = getExtensionSettings(context);

    if (!settings?.enabled) {
        return;
    }

    const { SlashCommandParser, SlashCommand } = context || {};
    if (
        !SlashCommandParser ||
        typeof SlashCommandParser.addCommandObject !== 'function' ||
        !SlashCommand ||
        typeof SlashCommand.fromProps !== 'function'
    ) {
        return;
    }

    function switchChatStyle(styleName, styleValue) {
        try {
            const currentContext = SillyTavern?.getContext?.();
            const currentSettings = getExtensionSettings(currentContext);
            if (!currentSettings?.enabled) {
                return t`Moonlit Echoes Theme is currently disabled.`;
            }

            applyChatStyle(styleValue, {
                persist: true,
                syncSelect: true,
                contextOverride: currentContext,
            });

            return t`Chat style switched to ${styleName}`;
        } catch (error) {
            return t`Error switching chat style: ${error.message}`;
        }
    }

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'echostyle',
        description: t`Switch to Echo chat style`,
        callback: () => switchChatStyle('echostyle', '3'),
        helpString: t`Switch to Echo chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'whisperstyle',
        description: t`Switch to Whisper chat style`,
        callback: () => switchChatStyle('whisperstyle', '4'),
        helpString: t`Switch to Whisper chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'hushstyle',
        description: t`Switch to Hush chat style`,
        callback: () => switchChatStyle('hushstyle', '5'),
        helpString: t`Switch to Hush chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'ripplestyle',
        description: t`Switch to Ripple chat style`,
        callback: () => switchChatStyle('ripplestyle', '6'),
        helpString: t`Switch to Ripple chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'tidestyle',
        description: t`Switch to Tide chat style`,
        callback: () => switchChatStyle('tidestyle', '7'),
        helpString: t`Switch to Tide chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'moonlit-bubble',
        description: t`Switch to Bubble chat style`,
        callback: () => switchChatStyle('bubblechat', '1'),
        helpString: t`Switch to Bubble chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'moonlit-flat',
        description: t`Switch to Flat chat style`,
        callback: () => switchChatStyle('flatchat', '0'),
        helpString: t`Switch to Flat chat style by Moonlit Echoes Theme`,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'moonlit-document',
        description: t`Switch to Document chat style`,
        callback: () => switchChatStyle('documentstyle', '2'),
        helpString: t`Switch to Document chat style by Moonlit Echoes Theme`,
    }));

    slashCommandsRegistered = true;
}
