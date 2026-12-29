(function (global) {
    "use strict";

    const LOG_STORAGE_KEY = "TruckFlowEventLogRows_v1";
    const LOG_TBODY_ID = "logTableBody";

    const CLEAR_SELECTORS = [
        "#clearEventLogBtn",
        "#clearLogBtn",
        "#clearEventLogButton",
        "#naploTorleseBtn",
        "[data-action='clear-event-log']",
        "[data-action='clear-log']"
    ].join(", ");

    function normalizeText(text) {
        return String(text || "")
            .trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    function isClearButton(el) {
        if (!el || !(el instanceof Element)) return false;
        if (el.closest("#clearHistoryBtn, #clearAllDataBtn")) return false;
        if (el.matches(CLEAR_SELECTORS)) return true;

        const clean = normalizeText(el.innerText || el.textContent);
        return clean === "naplo torlese" || clean === "event log torlese";
    }

    function clearEventLogTableOnly() {
        try {
            global.localStorage.removeItem(LOG_STORAGE_KEY);
        } catch (_) {}

        const tbody = document.getElementById(LOG_TBODY_ID);
        if (tbody) {
            tbody.replaceChildren();
        }

        const eventLogApi = global.TruckFlowEventLog;
        if (eventLogApi && typeof eventLogApi.clear === "function" && eventLogApi.clear !== clearEventLogTableOnly) {
            try {
                eventLogApi.clear();
            } catch (_) {}
        }

        document.dispatchEvent(new CustomEvent("truckflow:event-log-cleared", {
            detail: { tbodyId: LOG_TBODY_ID }
        }));
    }

    function bindClearListener() {
        if (!document.body || document.body.dataset.tfEventLogClearBound === "1") return;
        document.body.dataset.tfEventLogClearBound = "1";

        document.addEventListener("click", function (ev) {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;

            const btn = target.closest("button, [role='button'], a, input[type='button']");
            if (!btn || !isClearButton(btn)) return;

            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === "function") {
                ev.stopImmediatePropagation();
            }

            clearEventLogTableOnly();
        }, true);
    }

    global.TruckFlowClearEventLog = clearEventLogTableOnly;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bindClearListener);
    } else {
        bindClearListener();
    }
})(window);
