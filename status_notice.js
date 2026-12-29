(function (global) {
    "use strict";

    const CONFIG = {
        bannerId: "tfGlobalStatusBanner",
        styleId: "tfGlobalStatusStyles",
        autoHideMs: 4500,
        eventTbodyId: "logTableBody",
        historyTbodyId: "historyTableBody",
        eventBtnId: "exportEventLogBtn",
        historyBtnId: "exportTruckHistoryBtn",
        eventLabel: "EventLog",
        historyLabel: "TruckHistory",
        scopes: {
            addPanel: "#rampInputBox, .ramp-input-panel, .tf-input-box",
            movePanel: "#moveModal, .move-panel, .tf-move-modal",
            tableBody: "#mainRampBody, #rampTableBody, #logTableBody, #historyTableBody, tbody"
        }
    };

    const TYPE_CLASSES = [
        "is-ok",
        "is-warn",
        "is-error",
        "is-delete",
        "is-check",
        "is-add",
        "is-move",
        "is-cancel",
        "is-reset",
        "is-save"
    ];

    let hideTimer = null;
    let hookTimer = null;
    let hookObserver = null;
    let lastDebugHint = "";

    function ensureStyles() {
        if (document.getElementById(CONFIG.styleId)) return;
        const style = document.createElement("style");
        style.id = CONFIG.styleId;
        style.textContent = [
            ".tf-status-toast{position:fixed;right:16px;bottom:16px;z-index:9800;max-width:460px;padding:10px 14px;border-radius:8px;font-size:13px;font-weight:700;line-height:1.35;border:1px solid rgba(125,211,252,.45);background:rgba(9,21,41,.96);color:#e2e8f0;box-shadow:0 10px 28px rgba(0,0,0,.55);opacity:0;transform:translateY(8px);transition:opacity .18s ease,transform .18s ease;pointer-events:none;}",
            ".tf-status-toast.is-visible{opacity:1;transform:translateY(0);}",
            ".tf-status-toast.is-ok{border-color:rgba(74,222,128,.9);background:rgba(20,83,45,.98);color:#dcfce7;}",
            ".tf-status-toast.is-warn{border-color:rgba(251,191,36,.9);background:rgba(120,53,15,.98);color:#fef3c7;}",
            ".tf-status-toast.is-error{border-color:rgba(248,113,113,.95);background:rgba(153,27,27,.98);color:#fee2e2;}",
            ".tf-status-toast.is-delete{border-color:rgba(255,107,129,.98);background:rgba(159,18,57,.98);color:#ffe4e6;}",
            ".tf-status-toast.is-check{border-color:rgba(52,211,153,.98);background:rgba(4,120,87,.98);color:#d1fae5;}",
            ".tf-status-toast.is-add{border-color:rgba(56,189,248,.95);background:rgba(3,105,161,.98);color:#e0f2fe;}",
            ".tf-status-toast.is-move{border-color:rgba(192,132,252,.95);background:rgba(107,33,168,.98);color:#f3e8ff;}",
            ".tf-status-toast.is-cancel{border-color:rgba(148,163,184,.95);background:rgba(51,65,85,.98);color:#f1f5f9;}",
            ".tf-status-toast.is-reset{border-color:rgba(251,146,60,.95);background:rgba(154,52,18,.98);color:#ffedd5;}",
            ".tf-status-toast.is-save{border-color:rgba(45,212,191,.95);background:rgba(15,118,110,.98);color:#ccfbf1;}"
        ].join("");
        document.head.appendChild(style);
    }

    function ensureBanner() {
        ensureStyles();
        let el = document.getElementById(CONFIG.bannerId);
        if (el) return el;

        el = document.createElement("div");
        el.id = CONFIG.bannerId;
        el.className = "tf-status-toast";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        document.body.appendChild(el);
        return el;
    }

    function showStatus(message, type, durationMs) {
        if (!document.body) return;
        const el = ensureBanner();
        el.textContent = String(message || "");
        el.classList.remove.apply(el.classList, TYPE_CLASSES);
        if (type) el.classList.add("is-" + type);

        requestAnimationFrame(function () {
            el.classList.add("is-visible");
        });

        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }

        const ms = typeof durationMs === "number" ? durationMs : CONFIG.autoHideMs;
        if (ms > 0) {
            hideTimer = setTimeout(function () {
                el.classList.remove("is-visible");
            }, ms);
        }
    }

    function countMeaningfulRows(tbodyId) {
        const tbody = document.getElementById(tbodyId);
        if (!tbody) return -1;

        const rows = Array.from(tbody.querySelectorAll("tr"));
        let count = 0;
        for (let i = 0; i < rows.length; i++) {
            const tr = rows[i];
            if (tr.dataset.emptyRow === "1") continue;
            const hasText = Array.from(tr.querySelectorAll("td")).some(function (td) {
                return String(td.textContent || "").trim() !== "";
            });
            if (hasText) count++;
        }
        return count;
    }

    function markButtonReported(btnId) {
        const btn = document.getElementById(btnId);
        if (btn) {
            btn.dataset.tfStatusLastReport = String(Date.now());
        }
    }

    function reportExportResult(label, rowCount, ok, btnId) {
        if (btnId) markButtonReported(btnId);

        if (rowCount < 0) {
            showStatus(label + " táblázat nem található — letöltés sikertelen.", "error", 5000);
            return;
        }
        if (rowCount === 0 || ok === false) {
            showStatus(label + " üres — letöltés sikertelen.", "error", 5000);
            return;
        }
        showStatus(label + " letöltés sikeres (" + rowCount + " sor).", "ok", 4000);
    }

    function wrapExportGlobal(globalName, tbodyId, label, btnId) {
        const orig = global[globalName];
        if (typeof orig !== "function") return false;
        if (orig._tfStatusWrapped) return true;

        const wrapped = function () {
            const rowCount = countMeaningfulRows(tbodyId);
            let ok = false;
            try {
                ok = orig.apply(this, arguments);
            } catch (err) {
                reportExportResult(label, rowCount, false, btnId);
                throw err;
            }
            reportExportResult(label, rowCount, ok, btnId);
            return ok;
        };

        wrapped._tfStatusWrapped = true;
        global[globalName] = wrapped;
        return true;
    }

    function hookExports() {
        const eOk = wrapExportGlobal(
            "TruckFlowExportEventLog",
            CONFIG.eventTbodyId,
            CONFIG.eventLabel,
            CONFIG.eventBtnId
        );
        const hOk = wrapExportGlobal(
            "TruckFlowExportTruckHistory",
            CONFIG.historyTbodyId,
            CONFIG.historyLabel,
            CONFIG.historyBtnId
        );

        if (eOk && hOk && hookTimer) {
            clearInterval(hookTimer);
            hookTimer = null;
        }
        return eOk && hOk;
    }

    function startExportWatcher() {
        hookExports();

        if (!hookTimer) {
            let elapsed = 0;
            hookTimer = setInterval(function () {
                elapsed += 300;
                if (hookExports() || elapsed >= 60000) {
                    clearInterval(hookTimer);
                    hookTimer = null;
                }
            }, 300);
        }

        if (!hookObserver && document.body && typeof MutationObserver === "function") {
            hookObserver = new MutationObserver(function () {
                hookExports();
            });
            hookObserver.observe(document.body, { childList: true, subtree: true });
        }
    }

    function bindButtonFallback() {
        if (!document.body || document.body.dataset.tfStatusBtnBound === "1") return;
        document.body.dataset.tfStatusBtnBound = "1";

        document.addEventListener("click", function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest("button,[role='button']") : null;
            if (!btn) return;

            const isHistory = btn.id === CONFIG.historyBtnId;
            const isEvent = btn.id === CONFIG.eventBtnId;
            if (!isHistory && !isEvent) return;

            const fnName = isHistory ? "TruckFlowExportTruckHistory" : "TruckFlowExportEventLog";
            const tbodyId = isHistory ? CONFIG.historyTbodyId : CONFIG.eventTbodyId;
            const label = isHistory ? CONFIG.historyLabel : CONFIG.eventLabel;
            const stampBefore = Number(btn.dataset.tfStatusLastReport || 0);

            hookExports();

            setTimeout(function () {
                const stampAfter = Number(btn.dataset.tfStatusLastReport || 0);
                if (stampAfter > stampBefore) return;

                const rowCount = countMeaningfulRows(tbodyId);
                reportExportResult(label, rowCount, rowCount > 0 && typeof global[fnName] === "function", btn.id);
            }, 120);
        }, true);
    }

    function bindGlobalErrors() {
        if (global.__tfStatusErrorsBound) return;
        global.__tfStatusErrorsBound = true;

        global.addEventListener("error", function (ev) {
            const msg = ev && ev.message ? String(ev.message) : "Ismeretlen szkript hiba";
            if (msg.indexOf("ResizeObserver loop") !== -1) return;
            showStatus("Hiba: " + msg, "error", 6000);
        });

        global.addEventListener("unhandledrejection", function (ev) {
            const reason = ev && ev.reason
                ? (ev.reason.message || String(ev.reason))
                : "Kezeletlen aszinkron hiba";
            showStatus("Hiba: " + reason, "error", 6000);
        });
    }

    function getElementOwnHints(el) {
        if (!el) return "";
        const parts = [];
        if (el.dataset) {
            if (el.dataset.tfAction) parts.push(el.dataset.tfAction);
            if (el.dataset.action) parts.push(el.dataset.action);
            if (el.dataset.cmd) parts.push(el.dataset.cmd);
            if (el.dataset.type) parts.push(el.dataset.type);
        }
        if (el.id) parts.push(el.id);
        if (typeof el.className === "string" && el.className) parts.push(el.className);
        if (el.getAttribute) {
            const aria = el.getAttribute("aria-label");
            const dataAct = el.getAttribute("data-action");
            const tfAct = el.getAttribute("data-tf-action");
            if (aria) parts.push(aria);
            if (dataAct) parts.push(dataAct);
            if (tfAct) parts.push(tfAct);
        }
        if (el.tagName && !/^(svg|path|g|circle|rect|polygon|use)$/i.test(el.tagName)) {
            const txt = String(el.textContent || "").trim();
            if (txt.length > 0 && txt.length <= 24) parts.push(txt);
        }
        return parts.join(" ").toLowerCase();
    }

    function detectRowIconAction(rawTarget) {
        const row = rawTarget && rawTarget.closest ? rawTarget.closest("tr") : null;
        if (!row) return null;

        const btn = rawTarget.closest
            ? rawTarget.closest("button,[role='button'],[data-tf-action],[data-action],a")
            : null;
        const el = btn || rawTarget;
        if (!el || !row.contains(el)) return null;

        const cls = String(el.className || "").toLowerCase();
        lastDebugHint = "TR:" + (el.id || "") + " " + cls;

        if (cls.indexOf("tf-row-icon-btn--trash") !== -1) {
            return { msg: "Kuka: Rámpa adat Törölve!", type: "delete", ms: 3200 };
        }
        if (cls.indexOf("tf-row-icon-btn--ok") !== -1) {
            return { msg: "Pipa: Rámpa adat Kész!", type: "check", ms: 3000 };
        }

        const explicit = el.closest ? el.closest("[data-tf-action]") : null;
        if (explicit && row.contains(explicit)) {
            const act = String(explicit.dataset.tfAction || "").toLowerCase();
            if (act === "delete") return { msg: "Kuka: Rámpa adat Törölve!", type: "delete", ms: 3200 };
            if (act === "check") return { msg: "Pipa: Rámpa adat Kész!", type: "check", ms: 3000 };
        }

        const hint = getElementOwnHints(el);
        if (/\b(trash|delete|remove|kuka|bin)\b|🗑|✖|✕/.test(hint)) {
            return { msg: "Kuka: Rámpa adat Törölve!", type: "delete", ms: 3200 };
        }
        if (/\b(check|confirm|approve|pipa|tick)\b|✔|✓|✅/.test(hint)) {
            return { msg: "Pipa: Rámpa adat Kész!", type: "check", ms: 3000 };
        }

        return null;
    }

    function detectAction(hint) {
        if (!hint) return null;

        if (/\b(cancel|abort|close|mégse|megse|vissza)\b|cancel-|btn-cancel/.test(hint)) {
            return { msg: "Cancel: művelet megszakítva.", type: "cancel", ms: 3000 };
        }
        if (/\b(move|relocate|transfer|áthelyez|athelyez|mozgat)\b|move-|btn-move/.test(hint)) {
            return { msg: "Move: rámpaadat áthelyezése folyamatban...", type: "move", ms: 3200 };
        }
        if (/\b(reset|clearall|wipe|alaphelyzet)\b|reset-|clear-all/.test(hint)) {
            return { msg: "Reset: teljes alaphelyzetbe állítás elindítva...", type: "reset", ms: 4000 };
        }
        if (/rampeditoraddbtn|tf-editor-btn--add|\b(add|hozzáadás|hozzaadas)\b|add-|btn-add|addbtn/.test(hint)) {
            return { msg: "Add: új rámpaadat hozzáadása folyamatban...", type: "add", ms: 2800 };
        }
        if (/\b(save|mentés|mentes)\b|save-|btn-save/.test(hint)) {
            return { msg: "Save: rámpaadat mentése folyamatban...", type: "save", ms: 2800 };
        }
        return null;
    }

    function detectScopedAction(rawTarget) {
        const rowAction = detectRowIconAction(rawTarget);
        if (rowAction) return rowAction;

        const control = rawTarget && rawTarget.closest
            ? rawTarget.closest("button,[role='button'],[data-tf-action],[data-action],a")
            : null;
        const el = control || rawTarget;
        if (!el) return null;

        const hint = getElementOwnHints(el);
        lastDebugHint = (el.id || "") + " " + hint;

        if (el.id === "rampEditorAddBtn" || (el.className && String(el.className).indexOf("tf-editor-btn--add") !== -1)) {
            return { msg: "Add: új rámpaadat hozzáadása folyamatban...", type: "add", ms: 2800 };
        }

        const moveScope = CONFIG.scopes.movePanel && el.closest ? el.closest(CONFIG.scopes.movePanel) : null;
        if (moveScope) {
            if (/\b(cancel|abort|close|mégse|megse|vissza)\b/.test(hint)) {
                return { msg: "Cancel: áthelyezés megszakítva.", type: "cancel", ms: 3000 };
            }
            return { msg: "Move: rámpaadat áthelyezése folyamatban...", type: "move", ms: 3200 };
        }

        const addScope = CONFIG.scopes.addPanel && el.closest ? el.closest(CONFIG.scopes.addPanel) : null;
        if (addScope) {
            if (/\b(cancel|abort|close|mégse|megse|vissza)\b/.test(hint)) {
                return { msg: "Cancel: bevitel megszakítva.", type: "cancel", ms: 3000 };
            }
            return { msg: "Add: új rámpaadat hozzáadása folyamatban...", type: "add", ms: 2800 };
        }

        return detectAction(hint);
    }

    function bindAutoActions() {
        if (!document.body || document.body.dataset.tfStatusAutoBound === "1") return;
        document.body.dataset.tfStatusAutoBound = "1";

        global.addEventListener("truckflow:status", function (ev) {
            const d = ev && ev.detail ? ev.detail : {};
            if (d.message) {
                showStatus(d.message, d.type || "ok", d.durationMs);
            }
        });

        document.addEventListener("click", function (ev) {
            const rawTarget = ev.target;
            if (!rawTarget) return;

            const btn = rawTarget.closest ? rawTarget.closest("button,[role='button'],[data-tf-action],[data-action],a") : null;
            if (btn && (btn.id === CONFIG.eventBtnId || btn.id === CONFIG.historyBtnId)) return;

            const action = detectScopedAction(rawTarget);
            if (action) {
                showStatus(action.msg, action.type, action.ms);
            }
        }, true);

        document.addEventListener("change", function (ev) {
            const input = ev.target;
            if (input && input.tagName === "INPUT" && input.type === "file" && input.files && input.files.length) {
                showStatus("Fájl kiválasztva feltöltésre: " + input.files[0].name, "ok", 3500);
            }
        }, true);

        if (typeof global.fetch === "function" && !global.fetch._tfStatusWrapped) {
            const origFetch = global.fetch.bind(global);
            const wrappedFetch = function () {
                return origFetch.apply(null, arguments).then(function (res) {
                    if (!res.ok) {
                        showStatus("Hálózati hiba (" + res.status + ").", "error", 5500);
                    }
                    return res;
                }).catch(function (err) {
                    showStatus("Kapcsolati hiba a feltöltés/szinkron során.", "error", 6000);
                    throw err;
                });
            };
            wrappedFetch._tfStatusWrapped = true;
            global.fetch = wrappedFetch;
        }
    }

    function notifyReadyOnce() {
        if (!document.body || document.body.dataset.tfReadyNotified === "1") return;
        document.body.dataset.tfReadyNotified = "1";
        showStatus("Az oldal betöltött, használatra kész.", "ok", 4000);
    }

    function boot() {
        bindGlobalErrors();
        startExportWatcher();
        bindButtonFallback();
        bindAutoActions();
        notifyReadyOnce();
    }

    global.TruckFlowStatus = {
        show: showStatus,
        reportExport: reportExportResult,
        hookExports: hookExports,
        get lastHint() {
            return lastDebugHint;
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
