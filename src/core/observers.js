import { getSettings as getExtensionSettings } from '../services/settings-service.js';

const PASSTHROUGH_SCHEME_RE = /^(?:data:|blob:|https?:|asset:|tauri:|file:)/i;

function stripOrigin(url) {
    if (!url) return '';
    const origin = window.location?.origin;
    if (origin && origin !== 'null' && url.startsWith(origin)) {
        return url.slice(origin.length);
    }
    return url;
}

function safeDecodeSegment(segment) {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

function encodePathSegments(path) {
    return String(path)
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
}

function toCssUrl(url) {
    const escaped = String(url)
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/[\r\n]/g, '');
    return `url("${escaped}")`;
}

function formatSrcsetUrl(url) {
    return String(url)
        .replace(/,/g, '%2C')
        .replace(/\s/g, (ch) => encodeURIComponent(ch));
}

function normalizeComparableUrl(url) {
    if (!url) return '';
    const stripped = stripOrigin(url.trim());
    if (PASSTHROUGH_SCHEME_RE.test(stripped)) {
        return stripped;
    }
    try {
        const parsed = new URL(stripped, window.location.origin);
        return `${parsed.pathname}${parsed.search}`;
    } catch {
        return stripped;
    }
}

function parseAvatarSource(rawSrc) {
    if (!rawSrc || typeof rawSrc !== 'string') {
        return null;
    }

    const trimmedRaw = rawSrc.trim();
    if (!trimmedRaw) {
        return null;
    }

    const normalized = stripOrigin(trimmedRaw);

    // Leave external/special scheme URLs completely untouched
    if (PASSTHROUGH_SCHEME_RE.test(normalized)) {
        return { type: null, file: normalized, passthrough: true, fromThumbnail: false };
    }

    try {
        const parsed = new URL(normalized, window.location.origin);
        if (parsed.pathname === '/thumbnail' || parsed.pathname.endsWith('/thumbnail')) {
            const type = parsed.searchParams.get('type');
            const file = parsed.searchParams.get('file');
            if ((type === 'avatar' || type === 'persona') && file) {
                // URLSearchParams.get() already percent-decodes once; do not decode again
                return { type, file, passthrough: false, fromThumbnail: true };
            }
        }

        if (parsed.pathname.startsWith('/characters/')) {
            const rawPath = parsed.pathname.slice('/characters/'.length);
            const decodedFile = rawPath.split('/').map(safeDecodeSegment).join('/');
            return { type: 'avatar', file: decodedFile, passthrough: false, fromThumbnail: false };
        }

        if (parsed.pathname.startsWith('/User Avatars/') || parsed.pathname.startsWith('/User%20Avatars/')) {
            const rawPath = parsed.pathname.replace(/^\/User(?:%20| )Avatars\//, '');
            const decodedFile = rawPath.split('/').map(safeDecodeSegment).join('/');
            return { type: 'persona', file: decodedFile, passthrough: false, fromThumbnail: false };
        }
    } catch {
        // Fall through to plain relative path handling
    }

    const ensured = normalized.startsWith('/') ? normalized : `/${normalized}`;
    return { type: null, file: ensured, passthrough: true, fromThumbnail: false };
}

function getAvatarSources(rawSrc) {
    const info = parseAvatarSource(rawSrc);
    if (!info) {
        return null;
    }

    if (info.passthrough) {
        return {
            thumb: info.file,
            original: info.file,
            fromThumbnail: false,
            passthrough: true,
        };
    }

    const { type, file, fromThumbnail } = info;
    const encodedSegments = encodePathSegments(file);
    const thumb = `/thumbnail?type=${encodeURIComponent(type)}&file=${encodeURIComponent(file)}`;
    const original = type === 'avatar'
        ? `/characters/${encodedSegments}`
        : `/User%20Avatars/${encodedSegments}`;

    return {
        thumb,
        original,
        fromThumbnail,
        passthrough: false,
    };
}

function appendCacheBuster(url, revision) {
    if (!url || !revision) {
        return url;
    }
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}_mlv=${revision}`;
}

/**
 * Create the avatar injector controller (does not auto-start).
 * Observes `#chat` with `{ childList: true }` ONLY so streaming tokens inside
 * `.mes_text` incur zero observer work, and processes newly added `.mes` nodes
 * synchronously (avoiding virtualized-scroll FOUC).
 *
 * @returns {{ start: Function, stop: Function, refresh: Function }} Controller methods.
 */
export function initAvatarInjector() {
    let chatObserver = null;
    let active = false;
    let cacheGeneration = 0;
    let avatarRevision = 0;
    const mesStateCache = new WeakMap();

    function getAvatarMode() {
        const context = SillyTavern?.getContext?.();
        const settings = getExtensionSettings(context) || {};
        if (!settings.enabled) {
            return { enabled: false, preferOriginal: false, isRipple: false };
        }
        const isRipple = Boolean(document.body?.classList?.contains('ripplestyle'));
        const preferOriginal = settings.useOriginalAvatarImages !== false || isRipple;
        return { enabled: true, preferOriginal, isRipple };
    }

    function applyToMessage(mes, preferOriginal, isRipple) {
        if (!mes || mes.nodeType !== 1) {
            return;
        }

        const avatarImg = mes.querySelector('.avatar img');
        if (!avatarImg) {
            return;
        }

        const srcCandidate = avatarImg.getAttribute('src') || avatarImg.getAttribute('data-src') || '';
        if (!srcCandidate) {
            return;
        }

        const cached = mesStateCache.get(mes);
        if (
            cached &&
            cached.generation === cacheGeneration &&
            cached.revision === avatarRevision &&
            cached.srcCandidate === srcCandidate &&
            cached.preferOriginal === preferOriginal &&
            cached.isRipple === isRipple
        ) {
            return;
        }

        const sources = getAvatarSources(srcCandidate);
        if (!sources) {
            return;
        }

        const baseThumbUrl = sources.thumb || sources.original;
        const baseOriginalUrl = sources.original || baseThumbUrl;
        const thumbUrl = sources.passthrough ? baseThumbUrl : appendCacheBuster(baseThumbUrl, avatarRevision);
        const originalUrl = sources.passthrough ? baseOriginalUrl : appendCacheBuster(baseOriginalUrl, avatarRevision);
        // If host already rendered the original image (e.g. TauriTavern avatar_persona_original_images_enabled),
        // keep using originalUrl so CSS backgrounds reuse the cached image without extra /thumbnail fetches.
        const useOriginalForCss = preferOriginal || (!sources.fromThumbnail && !sources.passthrough);
        const targetUrl = useOriginalForCss ? originalUrl : thumbUrl;

        mes.dataset.avatarThumb = thumbUrl;
        mes.dataset.avatarOriginal = originalUrl;
        mes.dataset.avatar = targetUrl;

        mes.style.setProperty('--mes-avatar-thumb-url', toCssUrl(thumbUrl));
        mes.style.setProperty('--mes-avatar-original-url', toCssUrl(originalUrl));
        mes.style.setProperty('--mes-avatar-url', toCssUrl(targetUrl));

        const currentComparable = normalizeComparableUrl(avatarImg.getAttribute('src') || '');
        const originalComparable = normalizeComparableUrl(originalUrl);
        const shouldUpgradeViaSrcset =
            preferOriginal &&
            !sources.passthrough &&
            Boolean(originalUrl) &&
            (avatarRevision > 0 || currentComparable !== originalComparable);

        if (shouldUpgradeViaSrcset) {
            const formatted = formatSrcsetUrl(originalUrl);
            if (avatarImg.getAttribute('srcset') !== formatted) {
                avatarImg.setAttribute('srcset', formatted);
            }
            avatarImg.dataset.moonlitSrcset = '1';
        } else if (avatarImg.dataset.moonlitSrcset === '1') {
            avatarImg.removeAttribute('srcset');
            delete avatarImg.dataset.moonlitSrcset;
        }

        mesStateCache.set(mes, {
            generation: cacheGeneration,
            revision: avatarRevision,
            srcCandidate,
            preferOriginal,
            isRipple,
        });
    }

    function refresh(options = {}) {
        const mode = getAvatarMode();
        if (!mode.enabled) {
            return;
        }

        if (options?.bustCache) {
            avatarRevision += 1;
        }
        if (options?.force || options?.bustCache) {
            cacheGeneration += 1;
        }

        const chatContainer = document.getElementById('chat');
        const scope = chatContainer || document;
        scope.querySelectorAll('.mes').forEach((mes) => {
            applyToMessage(mes, mode.preferOriginal, mode.isRipple);
        });
    }

    function start() {
        const mode = getAvatarMode();
        if (!mode.enabled) {
            stop();
            return;
        }

        const chatContainer = document.getElementById('chat');
        if (!active && chatContainer) {
            chatObserver = new MutationObserver((records) => {
                const currentMode = getAvatarMode();
                if (!currentMode.enabled) {
                    return;
                }

                for (const record of records) {
                    for (const node of record.addedNodes) {
                        if (node.nodeType !== 1) {
                            continue;
                        }
                        if (node.classList.contains('mes')) {
                            applyToMessage(node, currentMode.preferOriginal, currentMode.isRipple);
                        } else if (node.firstElementChild?.classList?.contains('mes')) {
                            node.querySelectorAll('.mes').forEach((mes) => {
                                applyToMessage(mes, currentMode.preferOriginal, currentMode.isRipple);
                            });
                        }
                    }
                }
            });

            // Observe ONLY direct children of #chat (no subtree: true!)
            chatObserver.observe(chatContainer, { childList: true });
            active = true;
        }

        refresh();
    }

    function stop() {
        active = false;
        if (chatObserver) {
            chatObserver.disconnect();
            chatObserver = null;
        }
        cacheGeneration += 1;

        const chatContainer = document.getElementById('chat');
        if (chatContainer) {
            chatContainer.querySelectorAll('.mes').forEach((mes) => {
                mes.style.removeProperty('--mes-avatar-thumb-url');
                mes.style.removeProperty('--mes-avatar-original-url');
                mes.style.removeProperty('--mes-avatar-url');
                delete mes.dataset.avatarThumb;
                delete mes.dataset.avatarOriginal;
                delete mes.dataset.avatar;

                const avatarImg = mes.querySelector('.avatar img[data-moonlit-srcset="1"]');
                if (avatarImg) {
                    avatarImg.removeAttribute('srcset');
                    delete avatarImg.dataset.moonlitSrcset;
                }
            });
        }
    }

    window.updateAvatars = refresh;

    return {
        start,
        stop,
        refresh,
    };
}

/**
 * Create a lightweight `#form_sheld` height monitor (does not auto-start).
 * Discovers `#form_sheld` once (disconnecting discovery immediately), then uses
 * ONLY `ResizeObserver` with memoized integer pixel writes including `0px` when hidden.
 *
 * @returns {{ update: Function, start: Function, stop: Function }} Control helpers.
 */
export function initFormSheldHeightMonitor() {
    let resizeObserver = null;
    let discoveryObserver = null;
    let active = false;
    let lastWrittenHeight = null;

    function writeHeight(rawHeight) {
        const rounded = Math.max(0, Math.round(Number.isFinite(rawHeight) ? rawHeight : 0));
        if (rounded === lastWrittenHeight) {
            return;
        }
        lastWrittenHeight = rounded;
        document.documentElement?.style?.setProperty('--formSheldHeight', `${rounded}px`);
    }

    function measureElementHeight(element) {
        if (!element || !element.isConnected) {
            return 0;
        }
        return element.getBoundingClientRect().height;
    }

    function updateFormSheldHeight() {
        if (!active) {
            return;
        }
        const formSheld = document.getElementById('form_sheld');
        writeHeight(formSheld ? measureElementHeight(formSheld) : 0);
    }

    function attachResizeObserver(formSheld) {
        if (discoveryObserver) {
            discoveryObserver.disconnect();
            discoveryObserver = null;
        }

        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }

        if (typeof ResizeObserver === 'function') {
            resizeObserver = new ResizeObserver((entries) => {
                if (!active) {
                    return;
                }
                for (const entry of entries) {
                    const borderBox = Array.isArray(entry.borderBoxSize)
                        ? entry.borderBoxSize[0]
                        : entry.borderBoxSize;
                    const height = borderBox?.blockSize ?? entry.target.getBoundingClientRect().height;
                    writeHeight(height);
                }
            });
            resizeObserver.observe(formSheld);
        }

        writeHeight(measureElementHeight(formSheld));
    }

    function start() {
        if (active) {
            updateFormSheldHeight();
            return;
        }

        active = true;

        const formSheld = document.getElementById('form_sheld');
        if (formSheld) {
            attachResizeObserver(formSheld);
            return;
        }

        const root = document.body || document.documentElement;
        if (!root) {
            return;
        }

        discoveryObserver = new MutationObserver(() => {
            if (!active) {
                return;
            }
            const found = document.getElementById('form_sheld');
            if (found) {
                attachResizeObserver(found);
            }
        });

        discoveryObserver.observe(root, { childList: true, subtree: true });
    }

    function stop() {
        active = false;
        if (discoveryObserver) {
            discoveryObserver.disconnect();
            discoveryObserver = null;
        }
        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }
        lastWrittenHeight = null;
        document.documentElement?.style?.removeProperty('--formSheldHeight');
    }

    return {
        update: updateFormSheldHeight,
        start,
        stop,
    };
}
