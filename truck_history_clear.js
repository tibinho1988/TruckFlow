(function (global) {
    "use strict";

    const HISTORY_STORAGE_KEYS = [
        "TruckFlowTruckHistoryRows_v1",
        "TruckFlowHistoryRows_v1"
    ];
    const HISTORY_TBODY_ID = "historyTableBody";

    const CLEAR_SELECTORS = [
        "#clearHistoryBtn",
        "#clearTruckHistoryBtn",
        "#clearHistoryButton",
        "[data-action='clear-history']",
        "[data-action='clear-truck-history']"
    ].join(", ");

    function normalizeText(text) {
        return String(text || "")
            .trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    function isClearHistoryButton(el) {
        if (!el || !(el instanceof Element)) return false;
        if (el.closest("#clearEventLogBtn, #clearLogBtn, #clearAllDataBtn")) return false;
        if (el.matches(CLEAR_SELECTORS)) return true;

        const clean = normalizeText(el.innerText || el.textContent);
        return (
            clean === "tortenet torlese" ||
            clean === "history torlese" ||
            clean === "truckhistory torlese"
        );
    }

    function clearTruckHistoryOnly() {
        try {
            HISTORY_STORAGE_KEYS.forEach(function (key) {
                global.localStorage.removeItem(key);
            });
        } catch (_) {}

        const tbody = document.getElementById(HISTORY_TBODY_ID);
        if (tbody) {
            tbody.replaceChildren();
        }

        const historyApi = global.TruckFlowTruckHistory;
        if (historyApi) {
            if (typeof historyApi.clear === "function" && historyApi.clear !== clearTruckHistoryOnly) {
                try {
                    historyApi.clear();
                } catch (_) {}
            }
            if (typeof historyApi.setCount === "function") {
                try {
                    historyApi.setCount(0);
                } catch (_) {}
            }
        }

        document.dispatchEvent(new CustomEvent("truckflow:history-cleared", {
            detail: { tbodyId: HISTORY_TBODY_ID }
        }));
    }

    function bindClearListener() {
        if (!document.body || document.body.dataset.tfHistoryClearBound === "1") return;
        document.body.dataset.tfHistoryClearBound = "1";

        document.addEventListener("click", function (ev) {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;

            const btn = target.closest("button, [role='button'], a, input[type='button']");
            if (!btn || !isClearHistoryButton(btn)) return;

            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === "function") {
                ev.stopImmediatePropagation();
            }

            clearTruckHistoryOnly();
        }, true);
    }

    global.TruckFlowClearTruckHistory = clearTruckHistoryOnly;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bindClearListener);
    } else {
        bindClearListener();
    }
})(window);
