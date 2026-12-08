let colorCanvasCtx = null;

function getColorCanvasContext() {
    if (colorCanvasCtx) {
        return colorCanvasCtx;
    }
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return null;
    }
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        colorCanvasCtx = canvas.getContext('2d');
        return colorCanvasCtx;
    } catch {
        return null;
    }
}

function clampAlpha(alpha) {
    if (!Number.isFinite(alpha)) {
        return 1;
    }
    const clamped = Math.min(Math.max(alpha, 0), 1);
    return Math.round(clamped * 10000) / 10000;
}

function rgbToHex(r, g, b) {
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function buildParsedColor(r, g, b, alpha) {
    const normalizedAlpha = clampAlpha(alpha);
    return {
        hex: rgbToHex(r, g, b),
        alpha: normalizedAlpha,
        rgba: `rgba(${r}, ${g}, ${b}, ${normalizedAlpha})`,
    };
}

function parseHexColor(trimmed) {
    const match = trimmed.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
    if (!match) {
        return null;
    }

    const raw = match[1];
    if (raw.length === 3 || raw.length === 4) {
        const r = parseInt(raw[0] + raw[0], 16);
        const g = parseInt(raw[1] + raw[1], 16);
        const b = parseInt(raw[2] + raw[2], 16);
        const alpha = raw.length === 4 ? parseInt(raw[3] + raw[3], 16) / 255 : 1;
        return buildParsedColor(r, g, b, alpha);
    }

    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    const alpha = raw.length === 8 ? parseInt(raw.slice(6, 8), 16) / 255 : 1;
    return buildParsedColor(r, g, b, alpha);
}

function parseRgbChannel(token) {
    if (token.endsWith('%')) {
        const pct = Number(token.slice(0, -1));
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            return null;
        }
        return Math.round((pct / 100) * 255);
    }

    const value = Number(token);
    if (!Number.isFinite(value) || value < 0 || value > 255) {
        return null;
    }
    return Math.round(value);
}

function parseAlphaToken(token) {
    if (token === undefined || token === null || token === '') {
        return 1;
    }

    if (token.endsWith('%')) {
        const pct = Number(token.slice(0, -1));
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            return null;
        }
        return clampAlpha(pct / 100);
    }

    const value = Number(token);
    if (!Number.isFinite(value) || value < 0) {
        return null;
    }
    return clampAlpha(value);
}

function parseRgbColor(trimmed) {
    const fnMatch = trimmed.match(/^rgba?\(\s*([^)]+?)\s*\)$/i);
    if (!fnMatch) {
        return null;
    }

    const body = fnMatch[1];
    let channels;
    let alphaToken;

    if (body.includes(',')) {
        // Legacy comma-separated syntax: rgb(r, g, b) or rgba(r, g, b, a)
        if (body.includes('/')) {
            return null;
        }
        const parts = body.split(',').map((part) => part.trim());
        if (parts.length !== 3 && parts.length !== 4) {
            return null;
        }
        channels = parts.slice(0, 3);
        alphaToken = parts[3];
    } else {
        // CSS Color 4 space-separated syntax: rgb(r g b) or rgb(r g b / a)
        const slashParts = body.split('/');
        if (slashParts.length > 2) {
            return null;
        }
        channels = slashParts[0].trim().split(/\s+/).filter(Boolean);
        if (channels.length !== 3) {
            return null;
        }
        if (slashParts.length === 2) {
            alphaToken = slashParts[1].trim();
            if (!alphaToken) {
                return null;
            }
        }
    }

    const r = parseRgbChannel(channels[0]);
    const g = parseRgbChannel(channels[1]);
    const b = parseRgbChannel(channels[2]);
    if (r === null || g === null || b === null) {
        return null;
    }

    const alpha = parseAlphaToken(alphaToken);
    if (alpha === null) {
        return null;
    }

    return buildParsedColor(r, g, b, alpha);
}

function parseCanvasColor(trimmed) {
    const ctx = getColorCanvasContext();
    if (!ctx) {
        return null;
    }

    ctx.fillStyle = '#010203';
    ctx.fillStyle = trimmed;
    const first = ctx.fillStyle;

    ctx.fillStyle = '#040506';
    ctx.fillStyle = trimmed;
    const second = ctx.fillStyle;

    if (first !== second || typeof first !== 'string') {
        return null;
    }

    return parseHexColor(first) || parseRgbColor(first);
}

/**
 * Parse a CSS color string into normalized 6-digit hex, alpha (0..1), and rgba() components.
 * Supports 3/4/6/8-digit hex, rgb/rgba (comma and CSS Color 4 space/slash syntax),
 * percentage channels/alpha, and named/browser-supported CSS colors via a 2D canvas context.
 *
 * @param {string} input - Raw CSS color string.
 * @returns {{ hex: string, alpha: number, rgba: string } | null} Parsed color or null if invalid.
 */
export function parseColorInput(input) {
    if (typeof input !== 'string') {
        return null;
    }

    const trimmed = input.trim();
    if (!trimmed || /^var\(/i.test(trimmed)) {
        return null;
    }

    if (trimmed.startsWith('#')) {
        return parseHexColor(trimmed);
    }

    if (/^rgba?\(/i.test(trimmed)) {
        return parseRgbColor(trimmed);
    }

    return parseCanvasColor(trimmed);
}

/**
 * Convert a CSS color string to a valid 6-digit `#rrggbb` hex string.
 *
 * @param {string} color - Input color string.
 * @returns {string | null} Normalized 6-digit `#rrggbb` string or null.
 */
export function rgbaToHex(color) {
    const parsed = parseColorInput(color);
    return parsed ? parsed.hex : null;
}

/**
 * Extract the alpha channel (`0..1`) from any supported CSS color string.
 *
 * @param {string} color - Input color string.
 * @returns {number} Opacity value between 0 and 1 (defaults to 1).
 */
export function getAlphaFromRgba(color) {
    const parsed = parseColorInput(color);
    return parsed ? parsed.alpha : 1;
}

/**
 * Convert a HEX color string and alpha value into an `rgba(r, g, b, a)` string.
 *
 * @param {string} hex - HEX color string (3/4/6/8 digits, with or without leading `#`).
 * @param {number} [alpha=1] - Alpha value between 0 and 1.
 * @returns {string} RGBA formatted string.
 */
export function hexToRgba(hex, alpha = 1) {
    if (typeof hex !== 'string' || !hex.trim()) {
        return 'rgba(0, 0, 0, 1)';
    }

    const trimmed = hex.trim();
    const candidate = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    const parsed = parseHexColor(candidate);
    if (!parsed) {
        return 'rgba(0, 0, 0, 1)';
    }

    const r = parseInt(parsed.hex.slice(1, 3), 16);
    const g = parseInt(parsed.hex.slice(3, 5), 16);
    const b = parseInt(parsed.hex.slice(5, 7), 16);
    const effectiveAlpha = alpha === undefined ? parsed.alpha : clampAlpha(alpha);
    return `rgba(${r}, ${g}, ${b}, ${effectiveAlpha})`;
}
