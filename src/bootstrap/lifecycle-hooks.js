const domReadyHandlers = new Set();
let hasRunDomReadyHandlers = false;

function defer(callback) {
    if (typeof queueMicrotask === 'function') {
        queueMicrotask(callback);
    } else {
        setTimeout(callback, 0);
    }
}

function invokeGuardedHandler(handler, failureLabel) {
    try {
        handler();
    } catch (error) {
        console.error(failureLabel, error);
    }
}

function invokeDomReadyHandler(handler) {
    invokeGuardedHandler(handler, 'Moonlit Echoes DOM ready handler failed');
}

/**
 * Register a handler to run once the DOM is ready.
 * If the DOM is already ready, the handler runs on the next tick so module
 * initialization can finish before any startup work executes.
 *
 * @param {Function} handler - Function to invoke when DOM is ready.
 */
export function registerDomReadyHandler(handler) {
    if (typeof handler !== 'function') {
        return;
    }

    if (document.readyState === 'loading') {
        domReadyHandlers.add(handler);
    } else {
        defer(() => invokeDomReadyHandler(handler));
    }
}

/**
 * Register a handler to run once every element listed in `ids` is present in
 * the document. The returned disposer cancels both the observer and any pending
 * deferred microtask.
 *
 * @param {string[]} ids - Element ids the handler depends on.
 * @param {Function} handler - Function to invoke once all ids resolve.
 * @returns {Function} Disposer that cancels the pending registration.
 */
export function whenElementsAvailable(ids, handler) {
    if (typeof handler !== 'function' || !Array.isArray(ids)) {
        return () => {};
    }

    let disposed = false;
    let invoked = false;

    const pendingIds = () => ids.filter((id) => !document.getElementById(id));

    const observer = new MutationObserver(() => {
        if (disposed || invoked) {
            return;
        }
        if (pendingIds().length === 0) {
            invoked = true;
            observer.disconnect();
            invokeGuardedHandler(handler, 'Moonlit Echoes element availability handler failed');
        }
    });

    if (pendingIds().length === 0) {
        defer(() => {
            if (disposed || invoked) {
                return;
            }
            invoked = true;
            invokeGuardedHandler(handler, 'Moonlit Echoes element availability handler failed');
        });
    } else {
        observer.observe(document.documentElement, { childList: true, subtree: true });
    }

    return () => {
        disposed = true;
        observer.disconnect();
    };
}

/**
 * Observe `#user-settings-block` for mounting/hydration of its controls
 * (`#themes`, `#chat_display`, `#UI-presets-block`) without attaching a
 * permanent document-wide `subtree: true` observer.
 *
 * TauriTavern's panel runtime parks `#user-settings-block-content` by removing
 * that direct child from `#user-settings-block` when closed and re-inserting it
 * on open. Observing only `#user-settings-block` (`childList` and drawer class/style
 * attributes, without `subtree`) incurs zero cost during chat streaming or scrolling
 * and cleanly fires whenever the drawer hydrates.
 *
 * @param {Function} callback - Function invoked whenever User Settings controls mount.
 * @returns {Function} Disposer that disconnects the observer and cancels pending microtasks.
 */
export function onUserSettingsMounted(callback) {
    if (typeof callback !== 'function') {
        return () => {};
    }

    let disposed = false;
    const isControlsMounted = () => Boolean(document.getElementById('themes') || document.getElementById('chat_display'));

    const runCallback = () => {
        if (disposed || !isControlsMounted()) {
            return;
        }
        invokeGuardedHandler(callback, 'Moonlit Echoes user settings mount handler failed');
    };

    const userSettingsBlock = document.getElementById('user-settings-block');
    if (!userSettingsBlock) {
        return whenElementsAvailable(['themes', 'chat_display'], () => {
            if (!disposed) {
                callback();
            }
        });
    }

    let wasMounted = isControlsMounted();
    if (wasMounted) {
        defer(runCallback);
    }

    const observer = new MutationObserver(() => {
        if (disposed) {
            return;
        }
        const currentlyMounted = isControlsMounted();
        if (currentlyMounted && !wasMounted) {
            wasMounted = true;
            runCallback();
        } else if (!currentlyMounted) {
            wasMounted = false;
        }
    });

    observer.observe(userSettingsBlock, {
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'style'],
    });

    return () => {
        disposed = true;
        observer.disconnect();
    };
}

function runDomReadyHandlers() {
    if (hasRunDomReadyHandlers) {
        return;
    }

    hasRunDomReadyHandlers = true;
    domReadyHandlers.forEach((handler) => {
        invokeDomReadyHandler(handler);
    });
    domReadyHandlers.clear();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runDomReadyHandlers, { once: true });
} else {
    defer(runDomReadyHandlers);
}
