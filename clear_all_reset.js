(function (global) {
    "use strict";

    const DEFAULT_PATHS = [
        "TruckFlow",
        "truckflow",
        "ramps",
        "mainDatabase",
        "eventLog",
        "truckHistory",
        "history",
        "layout"
    ];

    const KNOWN_LOCAL_KEYS = [
        "TruckFlowEventLogRows_v1",
        "TruckFlowEventLogUser_v1",
        "TruckFlowTruckHistoryRows_v1",
        "TruckFlowHistoryRows_v1",
        "TruckFlowMainDatabaseRows_v1",
        "TruckFlowLayout_v1",
        "TruckFlowSettings_v1"
    ];

    function normalizeText(text) {
        return String(text || "")
            .trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    function isClearAllButton(el) {
        if (!el || !(el instanceof Element)) return false;
        if (el.id === "clearAllDataBtn") return true;
        if (el.matches("[data-action='clear-all'], #clearAllResetBtn")) return true;
        const clean = normalizeText(el.innerText || el.textContent);
        return clean === "clearalldata" || clean === "clear all" || clean === "reset all";
    }

    function clearBrowserStorage() {
        try {
            KNOWN_LOCAL_KEYS.forEach(function (k) { global.localStorage.removeItem(k); });
            const keys = Object.keys(global.localStorage);
            keys.forEach(function (k) {
                if (/truckflow|ramp|eventlog|history/i.test(k)) {
                    global.localStorage.removeItem(k);
                }
            });
        } catch (_) {}

        try {
            global.sessionStorage.clear();
        } catch (_) {}

        if (typeof global.indexedDB !== "undefined" && typeof global.indexedDB.databases === "function") {
            global.indexedDB.databases().then(function (dbs) {
                (dbs || []).forEach(function (db) {
                    if (db && db.name) {
                        try { global.indexedDB.deleteDatabase(db.name); } catch (_) {}
                    }
                });
            }).catch(function () {});
        }
    }

    function clearInMemoryState() {
        if (Array.isArray(global.TruckFlowMainDatabaseRows)) {
            global.TruckFlowMainDatabaseRows.forEach(function (row) {
                if (!row || typeof row !== "object") return;
                Object.keys(row).forEach(function (key) {
                    if (["RowID", "RampCategory", "RampID", "Ramp"].indexOf(key) === -1) {
                        row[key] = "";
                    }
                });
                row.RampState = "Free";
            });
        }

        ["specialRampTable", "xRampTable", "dRampTable", "historyTableBody", "logTableBody"].forEach(function (id) {
            const tbody = document.getElementById(id);
            if (tbody) tbody.replaceChildren();
        });

        if (global.TruckFlowEventLog && typeof global.TruckFlowEventLog.clear === "function") {
            try { global.TruckFlowEventLog.clear(); } catch (_) {}
        }
        if (global.TruckFlowTruckHistory && typeof global.TruckFlowTruckHistory.setCount === "function") {
            try { global.TruckFlowTruckHistory.setCount(0); } catch (_) {}
        }
    }

    function getFirebasePaths() {
        const extra = Array.isArray(global.TruckFlowFirebaseResetPaths)
            ? global.TruckFlowFirebaseResetPaths
            : [];
        return Array.from(new Set(DEFAULT_PATHS.concat(extra)));
    }

    function clearFirebaseRealtimeDb() {
        const tasks = [];

        try {
            if (global.firebase && typeof global.firebase.database === "function") {
                const db = global.firebase.database();
                const paths = getFirebasePaths();

                paths.forEach(function (p) {
                    const clean = String(p || "").replace(/^\/+|\/+$/g, "");
                    if (!clean) return;
                    tasks.push(
                        db.ref(clean).remove().catch(function () {
                            return db.ref(clean).set(null).catch(function () {});
                        })
                    );
                });

                if (global.TruckFlowFirebaseRootPath) {
                    const root = String(global.TruckFlowFirebaseRootPath).replace(/^\/+|\/+$/g, "");
                    if (root) {
                        tasks.push(db.ref(root).remove().catch(function () {}));
                    }
                }
            }
        } catch (_) {}

        return Promise.allSettled(tasks);
    }

    async function clearAllReset(options) {
        const opts = options || {};
        const skipConfirm = Boolean(opts.skipConfirm);

        if (!skipConfirm) {
            const ok = global.confirm(
                "FIGYELEM: Ez mindent töröl (helyi adatok, naplók, előzmények és a Firebase Realtime DB érintett ágai). Biztosan folytatod?"
            );
            if (!ok) return false;
        }

        clearBrowserStorage();
        clearInMemoryState();
        await clearFirebaseRealtimeDb();

        document.dispatchEvent(new CustomEvent("truckflow:full-reset"));

        if (!opts.noReload) {
            global.location.reload();
        }
        return true;
    }

    function bindResetButton() {
        if (!document.body || document.body.dataset.tfClearAllBound === "1") return;
        document.body.dataset.tfClearAllBound = "1";

        document.addEventListener("click", function (ev) {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;

            const btn = target.closest("button, [role='button'], a, input[type='button']");
            if (!btn || !isClearAllButton(btn)) return;

            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === "function") {
                ev.stopImmediatePropagation();
            }

            clearAllReset({ skipConfirm: false });
        }, true);
    }

    global.TruckFlowClearAllReset = clearAllReset;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bindResetButton);
    } else {
        bindResetButton();
    }
})(window);
