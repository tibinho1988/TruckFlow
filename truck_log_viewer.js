/* ============================================================
   TRUCK LOG VIEWER (FULL-PAGE WIDE, EventID + 19 RAMP COLS + AUDIT COLS)
   ============================================================ */

(function () {
    "use strict";

    const ADMIN_EMAILS = [
        "tibinho1988@gmail.com",
        "tibor.kovacs@raben-group.com"
    ];

    const RAMP_COLUMNS = [
        "RowID",
        "RampCategory",
        "RampID",
        "Ramp",
        "RampState",
        "LocID",
        "LocName",
        "RouteName",
        "RouteType",
        "TruckID",
        "Driver",
        "BoxID",
        "PlombaID",
        "Flow",
        "FlowState",
        "GateTime",
        "Date",
        "Time",
        "Comment"
    ];

    const EXTRA_LOG_COLUMNS = [
        "HtmlFile",
        "JsFile",
        "JsFunction",
        "ActionType",
        "PrcID",
        "ExactDateTime"
    ];

    const LOG_COLUMNS = ["EventID"].concat(RAMP_COLUMNS, EXTRA_LOG_COLUMNS);
    const LOG_DB_PATHS = ["logs", "eventLog"];
    const RESET_STORAGE_KEY = "truckflow_log_reset_ts_v1";
    const isLocalMode = window.location.protocol === "file:";

    let isAdmin = false;
    let observerStarted = false;
    let syncTimer = null;
    let localSeq = 0;
    let resetTimestamp = loadResetTimestamp();

    function el(id) {
        return document.getElementById(id);
    }

    function loadResetTimestamp() {
        try {
            const raw = localStorage.getItem(RESET_STORAGE_KEY);
            const num = raw ? Number(raw) : 0;
            return Number.isFinite(num) && num > 0 ? num : 0;
        } catch (_e) {
            return 0;
        }
    }

    function saveResetTimestamp(ts) {
        resetTimestamp = Number(ts) || 0;
        try {
            if (resetTimestamp > 0) {
                localStorage.setItem(RESET_STORAGE_KEY, String(resetTimestamp));
            } else {
                localStorage.removeItem(RESET_STORAGE_KEY);
            }
        } catch (_e) {
            // localStorage nem elérhető
        }
    }

    function getDbInstance() {
        if (typeof db !== "undefined" && db && typeof db.ref === "function") return db;
        if (window.db && typeof window.db.ref === "function") return window.db;
        if (
            typeof firebase !== "undefined" &&
            firebase.apps &&
            firebase.apps.length &&
            typeof firebase.database === "function"
        ) {
            return firebase.database();
        }
        return null;
    }

    function getCurrentHtmlFile() {
        const path = String(window.location.pathname || "");
        const last = path.split("/").pop();
        return last && last.trim() ? decodeURIComponent(last) : "index.html";
    }

    function formatExactDateTime(dateObj) {
        const d = dateObj instanceof Date ? dateObj : new Date();
        const pad = function (n) {
            return String(n).padStart(2, "0");
        };
        return (
            d.getFullYear() + "." +
            pad(d.getMonth() + 1) + "." +
            pad(d.getDate()) + " " +
            pad(d.getHours()) + ":" +
            pad(d.getMinutes()) + ":" +
            pad(d.getSeconds())
        );
    }

    function generatePrcId() {
        const now = Date.now().toString(36).toUpperCase();
        const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
        return "PRC-" + now + "-" + rnd;
    }

    function parseCallerFromStack() {
        const result = { jsFile: "", jsFunction: "" };
        try {
            const err = new Error();
            const stackLines = String(err.stack || "").split("\n");
            for (let i = 0; i < stackLines.length; i += 1) {
                const line = stackLines[i].trim();
                if (!line || line.includes("truck_log_viewer.js")) continue;
                if (line.startsWith("Error")) continue;

                const fnMatch = line.match(/at\s+(?:async\s+)?([^\s(]+)\s*\(?([^)]+)\)?/);
                if (fnMatch) {
                    const rawFn = fnMatch[1] || "";
                    const rawLoc = fnMatch[2] || "";
                    if (!rawFn.includes("parseCallerFromStack") && !rawFn.includes("recordLog")) {
                        result.jsFunction = rawFn.split(".").pop() || rawFn;
                        const fileMatch = rawLoc.match(/([^\/\\?]+\.js)(?::\d+:\d+)?$/i);
                        result.jsFile = fileMatch ? fileMatch[1] : rawLoc;
                        break;
                    }
                }
            }
        } catch (_e) {
            // Stack nem minden böngészőben elérhető
        }
        return result;
    }

    function ensureBackdrop() {
        let backdrop = el("tileFullscreenBackdrop");
        if (backdrop) return backdrop;

        backdrop = document.createElement("div");
        backdrop.id = "tileFullscreenBackdrop";
        backdrop.addEventListener("click", function () {
            closeLogFullscreen();
        });
        document.body.appendChild(backdrop);
        return backdrop;
    }

    function closeLogFullscreen() {
        const panel = el("truckLogPanel");
        if (!panel) return;
        panel.classList.remove("tile-fullscreen");
        const btn = el("tlToggleEyeBtn");
        if (btn) {
            btn.classList.remove("is-expanded");
            btn.innerHTML = "&#128065; <span>Nagyít</span>";
        }
        const backdrop = el("tileFullscreenBackdrop");
        if (backdrop && !document.querySelector(".site-container.tile-fullscreen")) {
            backdrop.classList.remove("open");
        }
    }

    function injectStyles() {
        if (el("truckLogViewerStyles")) return;

        const style = document.createElement("style");
        style.id = "truckLogViewerStyles";
        style.textContent = `
            #truckLogPanel {
                margin: 14px auto 28px auto;
                width: calc(100% - 24px);
                max-width: 100%;
                box-sizing: border-box;
                clear: both;
            }
            #truckLogPanel .log-scroll {
                max-height: 360px;
                overflow-y: auto;
                overflow-x: auto;
            }
            #truckLogPanel .log-count-badge {
                font-size: 12px;
                font-weight: 700;
                color: #1d4ed8;
                background: #dbeafe;
                padding: 3px 8px;
                border-radius: 999px;
            }
            #truckLogPanel .log-action-pill {
                display: inline-block;
                padding: 2px 7px;
                border-radius: 5px;
                font-size: 11px;
                font-weight: 700;
                background: #334155;
                color: #f8fafc;
                text-transform: lowercase;
            }
            #truckLogPanel .log-action-pill[data-action="torles"] { background: #991b1b; }
            #truckLogPanel .log-action-pill[data-action="iras"] { background: #0f766e; }
            #truckLogPanel .log-action-pill[data-action="bevitel"] { background: #1d4ed8; }
            #truckLogPanel .log-action-pill[data-action="letoltes"] { background: #7c2d12; }
            #truckLogPanel .log-action-pill[data-action="kattintas"] { background: #475569; }
            #truckLogPanel .log-action-pill[data-action="hiba"] { background: #b91c1c; }
		#truckLogPanel .log-action-pill[data-action="kiallas"] { background: #15803d; }


            .site-container.tile-collapsed .log-scroll {
                display: none !important;
            }
            .site-container.tile-fullscreen .log-scroll {
                display: block !important;
                flex: 1 1 auto !important;
                max-height: none !important;
                overflow: auto !important;
                width: 100% !important;
            }
            body.not-admin #tlClearLogBtn {
                display: none !important;
                pointer-events: none !important;
            }
        `;
        document.head.appendChild(style);
    }

    function applyAdminState(adminFlag) {
        isAdmin = Boolean(adminFlag);
        const clearBtn = el("tlClearLogBtn");
        if (clearBtn) {
            clearBtn.style.display = isAdmin ? "" : "none";
            clearBtn.disabled = !isAdmin;
        }
    }

    function initAdminCheck() {
        if (isLocalMode) {
            applyAdminState(true);
            return;
        }
        if (typeof firebase === "undefined" || typeof firebase.auth !== "function") {
            applyAdminState(false);
            return;
        }
        firebase.auth().onAuthStateChanged(function (user) {
            const email = (user && user.email ? user.email : "").toLowerCase();
            applyAdminState(Boolean(user && ADMIN_EMAILS.includes(email)));
        });
    }

    function toggleLogFullscreen() {
        const panel = el("truckLogPanel");
        const btn = el("tlToggleEyeBtn");
        if (!panel || !btn) return;

        const backdrop = ensureBackdrop();
        const isOpen = panel.classList.contains("tile-fullscreen");

        document.querySelectorAll(".site-container.tile-fullscreen").forEach(function (c) {
            c.classList.remove("tile-fullscreen");
        });

        if (isOpen) {
            btn.classList.remove("is-expanded");
            btn.innerHTML = "&#128065; <span>Nagyít</span>";
            backdrop.classList.remove("open");
        } else {
            panel.classList.remove("tile-collapsed");
            panel.classList.add("tile-fullscreen");
            btn.classList.add("is-expanded");
            btn.innerHTML = "&#128065; <span>Vissza</span>";
            backdrop.classList.add("open");
        }
    }

    function resetLogState() {
        localSeq = 0;
        saveResetTimestamp(Date.now());
        const tbody = el("truckLogWideBody");
        if (tbody) tbody.innerHTML = "";
        const badge = el("tlCountBadge");
        if (badge) badge.textContent = "0 bejegyzés";
    }

    function createLogPanel() {
        const existing = el("truckLogPanel");
        const mainContainer = document.querySelector(".container") || document.body;
        const historyPanel = el("truckHistoryPanel");

        const panel = existing || document.createElement("div");
        if (!existing) {
            panel.id = "truckLogPanel";
            panel.className = "site-container special-ramps-container";

            const theadCols = LOG_COLUMNS.map(function (col) {
                return `<th>${col}</th>`;
            }).join("");

            panel.innerHTML = `
                <div class="site-header-row">
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <h2>EventLog</h2>
                        <span class="log-count-badge" id="tlCountBadge">0 bejegyzés</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <button type="button" class="header-btn" id="tlDownloadBtn">Log.txt letöltés</button>
                        <button type="button" class="danger-btn" id="tlClearLogBtn" style="display:none;">Napló törlése</button>
                        <button type="button" class="tile-eye-btn" id="tlToggleEyeBtn" title="TruckLog teljes képernyős nagyítása">
                            &#128065; <span>Nagyít</span>
                        </button>
                    </div>
                </div>
                <div class="log-scroll">
                    <table class="ramp-table">
                        <thead><tr>${theadCols}</tr></thead>
                        <tbody id="truckLogWideBody"></tbody>
                    </table>
                </div>
            `;

            const toggleBtn = panel.querySelector("#tlToggleEyeBtn");
            if (toggleBtn) {
                toggleBtn.addEventListener("click", function (ev) {
                    ev.stopPropagation();
                    toggleLogFullscreen();
                });
            }

            const downloadBtn = panel.querySelector("#tlDownloadBtn");
            if (downloadBtn) {
                downloadBtn.addEventListener("click", function () {
                    downloadLogsTxt();
                    recordLog({
                        ActionType: "letoltes",
                        Comment: "TruckLog TXT export"
                    });
                });
            }

            const clearBtn = panel.querySelector("#tlClearLogBtn");
            if (clearBtn) {
                clearBtn.addEventListener("click", function () {
                    if (!isAdmin) return;
                    if (!confirm("Biztosan törlöd a teljes TruckLog naplót?")) return;
                    const dbInstance = getDbInstance();
                    if (dbInstance) {
                        dbInstance.ref("logs").remove().catch(function () {});
                    }
                    resetLogState();
                });
            }
        }

        if (historyPanel && historyPanel.parentElement === mainContainer) {
            if (panel.previousElementSibling !== historyPanel) {
                historyPanel.insertAdjacentElement("afterend", panel);
            }
        } else if (panel.parentElement !== mainContainer) {
            mainContainer.appendChild(panel);
        }

        applyAdminState(isAdmin);
        return panel;
    }

    function pickField(item, keys) {
        for (let i = 0; i < keys.length; i += 1) {
            const v = item[keys[i]];
            if (v !== undefined && v !== null && String(v).trim() !== "") {
                return String(v).trim();
            }
        }
        return "";
    }

    function extractRampSnapshot(item) {
        const snapshot = {
            RowID: pickField(item, ["RowID", "rowId"]),
            RampCategory: pickField(item, ["RampCategory", "rampCategory"]),
            RampID: pickField(item, ["RampID", "rampId"]),
            Ramp: pickField(item, ["Ramp", "ramp"]),
            RampState: pickField(item, ["RampState", "rampState"]),
            LocID: pickField(item, ["LocID", "locId"]),
            LocName: pickField(item, ["LocName", "locName", "location"]),
            RouteName: pickField(item, ["RouteName", "routeName", "truck"]),
            RouteType: pickField(item, ["RouteType", "routeType"]),
            TruckID: pickField(item, ["TruckID", "truckId", "plate"]),
            Driver: pickField(item, ["Driver", "driver"]),
            BoxID: pickField(item, ["BoxID", "boxId", "KontenerID"]),
            PlombaID: pickField(item, ["PlombaID", "plombaId"]),
            Flow: pickField(item, ["Flow", "flow", "operation"]),
            FlowState: pickField(item, ["FlowState", "flowState", "event"]),
            GateTime: pickField(item, ["GateTime", "gateTime", "slot"]),
            Date: pickField(item, ["Date", "date"]),
            Time: pickField(item, ["Time", "time"]),
            Comment: pickField(item, ["Comment", "comment"])
        };

        const hasRampMovement = Boolean(
            item && (
                item.isRampMove === true ||
                snapshot.RowID ||
                snapshot.RampID ||
                snapshot.Ramp ||
                snapshot.LocID ||
                snapshot.LocName ||
                snapshot.RouteName ||
                snapshot.TruckID ||
                snapshot.Driver ||
                snapshot.BoxID ||
                snapshot.PlombaID ||
                snapshot.Flow ||
                snapshot.FlowState ||
                snapshot.GateTime
            )
        );

        if (!hasRampMovement) {
            RAMP_COLUMNS.forEach(function (col) {
                snapshot[col] = "";
            });
        }

        return snapshot;
    }

    function normalizeLogEntry(raw, fallbackKey) {
        const item = raw && typeof raw === "object" ? raw : {};
        const caller = parseCallerFromStack();
        const now = new Date();
        const exactDt = pickField(item, ["ExactDateTime", "exactDateTime", "DateTime", "dateTime"]) || formatExactDateTime(now);
        const ramp = extractRampSnapshot(item);

        localSeq += 1;

        return {
            __key: fallbackKey || ("local_" + Date.now() + "_" + localSeq),
            timestamp: Number(item.timestamp || item.createdAt || now.getTime()) || now.getTime(),
            EventID: pickField(item, ["EventID", "eventId"]),
            RowID: ramp.RowID,
            RampCategory: ramp.RampCategory,
            RampID: ramp.RampID,
            Ramp: ramp.Ramp,
            RampState: ramp.RampState,
            LocID: ramp.LocID,
            LocName: ramp.LocName,
            RouteName: ramp.RouteName,
            RouteType: ramp.RouteType,
            TruckID: ramp.TruckID,
            Driver: ramp.Driver,
            BoxID: ramp.BoxID,
            PlombaID: ramp.PlombaID,
            Flow: ramp.Flow,
            FlowState: ramp.FlowState,
            GateTime: ramp.GateTime,
            Date: ramp.Date,
            Time: ramp.Time,
            Comment: ramp.Comment,
            HtmlFile: pickField(item, ["HtmlFile", "htmlFile"]) || getCurrentHtmlFile(),
            JsFile: pickField(item, ["JsFile", "jsFile"]) || caller.jsFile || "truck_log_viewer.js",
            JsFunction: pickField(item, ["JsFunction", "jsFunction"]) || caller.jsFunction || "anonymous",
            ActionType: (pickField(item, ["ActionType", "actionType", "action"]) || "iras").toLowerCase(),
            PrcID: pickField(item, ["PrcID", "prcId"]) || generatePrcId(),
            ExactDateTime: exactDt
        };
    }

    function renderLogRows(rawData) {
        const tbody = el("truckLogWideBody");
        const badge = el("tlCountBadge");
        if (!tbody) return;

        tbody.innerHTML = "";

        if (!rawData || typeof rawData !== "object") {
            if (badge) badge.textContent = "0 bejegyzés";
            return;
        }

        const entries = Object.keys(rawData)
            .map(function (key) {
                return normalizeLogEntry(rawData[key], key);
            })
            .filter(function (entry) {
                return !resetTimestamp || entry.timestamp >= resetTimestamp;
            });

        entries.sort(function (a, b) {
            if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
            return String(b.__key).localeCompare(String(a.__key));
        });

        if (badge) badge.textContent = `${entries.length} bejegyzés`;

        entries.forEach(function (entry, idx) {
            const tr = document.createElement("tr");
            // Legfrissebb felül, de az EventID 1-től indul a legkorábbihoz képest
            const computedEventId = entry.EventID || String(entries.length - idx);

            LOG_COLUMNS.forEach(function (colName) {
                const td = document.createElement("td");
                td.dataset.col = colName;

                if (colName === "EventID") {
                    td.textContent = computedEventId;
                } else if (colName === "ActionType") {
                    const pill = document.createElement("span");
                    pill.className = "log-action-pill";
                    pill.dataset.action = entry.ActionType || "iras";
                    pill.textContent = entry.ActionType || "iras";
                    td.appendChild(pill);
                } else {
                    td.textContent = entry[colName] || "";
                }
                tr.appendChild(td);
            });

            tbody.appendChild(tr);
        });
    }

    function downloadLogsTxt() {
        const tbody = el("truckLogWideBody");
        const lines = [LOG_COLUMNS.join(";")];
        if (tbody) {
            tbody.querySelectorAll("tr").forEach(function (tr) {
                const cells = Array.from(tr.querySelectorAll("td")).map(function (td) {
                    return String(td.textContent || "").replace(/;/g, ",");
                });
                lines.push(cells.join(";"));
            });
        }
        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "TruckLog_" + formatExactDateTime(new Date()).replace(/[:\s.]/g, "_") + ".txt";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function recordLog(payload) {
        const entry = normalizeLogEntry(payload || {}, "");
        const dbInstance = getDbInstance();

        if (dbInstance) {
            dbInstance.ref(LOG_DB_PATHS[0]).push(entry).catch(function (err) {
                console.warn("TruckLog mentési hiba:", err);
            });
        } else {
            renderLogRows({ [entry.__key]: entry });
        }
        return entry.PrcID;
    }

    function listenLogs() {
        const dbInstance = getDbInstance();
        if (!dbInstance) return;

        function startListening() {
            const ref = dbInstance.ref(LOG_DB_PATHS[0]);
            ref.off("value");
            ref.on(
                "value",
                function (snap) {
                    renderLogRows(snap.val());
                },
                function (err) {
                    console.warn("TruckLog olvasási hiba:", err);
                }
            );
        }

        if (isLocalMode) {
            startListening();
            return;
        }
        if (typeof firebase !== "undefined" && typeof firebase.auth === "function") {
            firebase.auth().onAuthStateChanged(function (user) {
                if (user) {
                    startListening();
                } else {
                    renderLogRows(null);
                }
            });
        }
    }

    function bindUiActionsAudit() {
        const map = [
            { id: "refreshDataBtn", action: "frissites" },
            { id: "startupBtn", action: "megnyitas" },
            { id: "openHistoryBtn", action: "megnyitas" },
            { id: "openLogBtn", action: "megnyitas" },
            { id: "downloadLogBtn", action: "letoltes" },
            { id: "downloadHistoryBtn", action: "letoltes" },
            { id: "saveTruckDataBtn", action: "bevitel" },
            { id: "saveLocationsBtn", action: "iras" },
            { id: "modalAssignBtn", action: "iras" },
            { id: "modalMoveBtn", action: "iras" }
        ];

        map.forEach(function (item) {
            const btn = el(item.id);
            if (!btn || btn.dataset.tlBound === "1") return;
            btn.dataset.tlBound = "1";
            btn.addEventListener("click", function () {
                const caller = parseCallerFromStack();
                recordLog({
                    ActionType: item.action,
                    JsFile: caller.jsFile || "ui-action",
                    JsFunction: caller.jsFunction || "clickListener"
                });
            });
        });
    }

    function bindGlobalButtonAudit() {
        if (document.body.dataset.tlGlobalBound === "1") return;
        document.body.dataset.tlGlobalBound = "1";

        document.addEventListener(
            "click",
            function (ev) {
                const btn = ev.target && ev.target.closest ? ev.target.closest("button, [role='button']") : null;
                if (!btn) return;
                if (btn.id && btn.id.startsWith("tl")) return;
                if (btn.dataset.tlBound === "1") return;

                const caller = parseCallerFromStack();
                recordLog({
                    ActionType: "kattintas",
                    JsFile: caller.jsFile || "dom-click",
                    JsFunction: caller.jsFunction || "clickListener"
                });
            },
            true
        );

        window.addEventListener("error", function (ev) {
            recordLog({
                ActionType: "hiba",
                JsFile: ev.filename ? String(ev.filename).split("/").pop() : "",
                JsFunction: "window.onerror"
            });
        });

        window.addEventListener("unhandledrejection", function (ev) {
            recordLog({
                ActionType: "hiba",
                JsFile: getCurrentHtmlFile(),
                JsFunction: "unhandledrejection"
            });
        });
    }

    function safeSync() {
        try {
            injectStyles();
            ensureBackdrop();
            createLogPanel();
            bindUiActionsAudit();
            bindGlobalButtonAudit();
            applyAdminState(isAdmin);
        } catch (err) {
            console.error("TruckLogViewer hiba:", err);
        }
    }

    function startObserver() {
        if (observerStarted || !document.body) return;
        observerStarted = true;

        const observer = new MutationObserver(function () {
            if (syncTimer) return;
            syncTimer = setTimeout(function () {
                syncTimer = null;
                if (!el("truckLogPanel")) safeSync();
            }, 150);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") closeLogFullscreen();
    });

    window.TruckFlowLog = {
        record: recordLog,
        downloadTxt: downloadLogsTxt,
        prcId: generatePrcId,
        reset: resetLogState
    };

    function init() {
        safeSync();
        startObserver();
        initAdminCheck();
        listenLogs();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
