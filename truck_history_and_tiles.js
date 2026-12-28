/* ============================================================
   TRUCK HISTORY VIEWER (FULL-PAGE WIDE) + FULLSCREEN RAMP TILES + ADMIN LOCK
   ============================================================ */

(function () {
    "use strict";

    const ADMIN_EMAILS = [
        "tibinho1988@gmail.com",
        "tibor.kovacs@raben-group.com"
    ];

    const TABLE_IDS = ["specialRampTable", "xRampTable", "dRampTable"];

    const HISTORY_COLUMNS = [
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

    let isAdmin = false;
    const isLocalMode = window.location.protocol === "file:";
    let observerStarted = false;

    function el(id) {
        return document.getElementById(id);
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

    function ensureBackdrop() {
        let backdrop = el("tileFullscreenBackdrop");
        if (backdrop) return backdrop;

        backdrop = document.createElement("div");
        backdrop.id = "tileFullscreenBackdrop";
        backdrop.addEventListener("click", function () {
            closeAllFullscreenTiles();
        });
        document.body.appendChild(backdrop);
        return backdrop;
    }

    function closeAllFullscreenTiles() {
        document.querySelectorAll(".site-container.tile-fullscreen").forEach(function (container) {
            container.classList.remove("tile-fullscreen");
            const table = container.querySelector(".ramp-table");
            if (table) table.style.display = "";
            const btn = container.querySelector(".tile-eye-btn, #thToggleEyeBtn");
            if (btn) setTileButtonState(btn, "normal");
        });
        const backdrop = el("tileFullscreenBackdrop");
        if (backdrop) backdrop.classList.remove("open");
    }

    function injectStyles() {
        if (el("truckHistoryTilesStyles")) return;

        const style = document.createElement("style");
        style.id = "truckHistoryTilesStyles";
        style.textContent = `
            .site-header-row {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 10px !important;
                width: 100%;
                box-sizing: border-box;
            }
            .site-header-row h1,
            .site-header-row h2,
            .site-header-row h3 {
                margin: 0 !important;
            }
            .tile-eye-btn {
                display: inline-flex !important;
                align-items: center !important;
                gap: 6px;
                background: #0f766e;
                color: #ffffff;
                border: none;
                border-radius: 6px;
                padding: 5px 10px;
                font-size: 13px;
                font-weight: 700;
                cursor: pointer;
                flex-shrink: 0;
                transition: background 0.15s ease;
            }
            .tile-eye-btn:hover {
                background: #115e59;
            }
            .tile-eye-btn.is-expanded {
                background: #2563eb;
            }
            .tile-eye-btn.is-collapsed {
                background: #475569;
            }

            /* Összecsukott állapot */
            .site-container.tile-collapsed .ramp-table,
            .site-container.tile-collapsed .history-scroll {
                display: none !important;
            }
            .site-container.tile-collapsed {
                min-height: 46px;
                padding-bottom: 8px;
            }

            /* Teljes képernyős / oldalra kirakott nagyítás */
            #tileFullscreenBackdrop {
                position: fixed;
                inset: 0;
                background: rgba(2, 6, 23, 0.78);
                z-index: 9980;
                display: none;
            }
            #tileFullscreenBackdrop.open {
                display: block;
            }
            .site-container.tile-fullscreen {
                position: fixed !important;
                top: 16px !important;
                left: 16px !important;
                right: 16px !important;
                bottom: 16px !important;
                width: auto !important;
                max-width: none !important;
                height: auto !important;
                max-height: none !important;
                margin: 0 !important;
                z-index: 9990 !important;
                overflow: auto !important;
                background: #0f172a !important;
                box-shadow: 0 25px 70px rgba(0, 0, 0, 0.65) !important;
                display: flex !important;
                flex-direction: column !important;
            }
            .site-container.tile-fullscreen .ramp-table,
            .site-container.tile-fullscreen .history-scroll {
                display: block !important;
                flex: 1 1 auto !important;
                max-height: none !important;
                overflow: auto !important;
                width: 100% !important;
            }

            /* Teljes oldalszélességű TruckHistory (a gombos sáv alatt) */
            #truckHistoryPanel {
                margin: 14px auto 24px auto;
                width: calc(100% - 24px);
                max-width: 100%;
                box-sizing: border-box;
                clear: both;
            }
            #truckHistoryPanel .history-scroll {
                max-height: 360px;
                overflow-y: auto;
                overflow-x: auto;
            }
            #truckHistoryPanel .history-count-badge {
                font-size: 12px;
                font-weight: 700;
                color: #0f766e;
                background: #ccfbf1;
                padding: 3px 8px;
                border-radius: 999px;
            }

            body.not-admin #clearAllDataBtn,
            body.not-admin #clearHistoryBtn,
            body.not-admin #clearLogBtn,
            body.not-admin #thClearHistoryBtn,
            body.not-admin td[data-trash-cell="1"] button {
                display: none !important;
                pointer-events: none !important;
            }
        `;
        document.head.appendChild(style);
    }

    function applyAdminState(adminFlag) {
        isAdmin = Boolean(adminFlag);
        document.body.classList.toggle("not-admin", !isAdmin);

        const clearBtn = el("thClearHistoryBtn");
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

    function setTileButtonState(btn, state) {
        btn.classList.remove("is-expanded", "is-collapsed");
        if (state === "expanded") {
            btn.classList.add("is-expanded");
            btn.innerHTML = "&#128065; <span>Vissza</span>";
            btn.setAttribute("aria-pressed", "true");
        } else if (state === "collapsed") {
            btn.classList.add("is-collapsed");
            btn.innerHTML = "&#128065; <span>Megnyit</span>";
            btn.setAttribute("aria-pressed", "false");
        } else {
            btn.innerHTML = "&#128065; <span>Nagyít</span>";
            btn.setAttribute("aria-pressed", "false");
        }
    }

    function toggleFullscreen(container, table, btn) {
        const backdrop = ensureBackdrop();
        const isFullscreen = container.classList.contains("tile-fullscreen");

        closeAllFullscreenTiles();

        if (!isFullscreen) {
            container.classList.remove("tile-collapsed");
            container.classList.add("tile-fullscreen");
            if (table) table.style.display = "";
            backdrop.classList.add("open");
            setTileButtonState(btn, "expanded");
        }
    }

    function getRampTileTargets() {
        const targets = [];

        TABLE_IDS.forEach(function (tbodyId) {
            const tbody = el(tbodyId);
            if (!tbody) return;

            const table = tbody.closest("table");
            if (!table) return;

            const container =
                table.closest(".site-container, .special-ramps-container") ||
                table.parentElement;
            if (!container) return;

            let headerRow = container.querySelector(".site-header-row");
            if (!headerRow) {
                headerRow = document.createElement("div");
                headerRow.className = "site-header-row";
                const heading = container.querySelector("h1, h2, h3, h4");
                if (heading && heading.parentNode) {
                    heading.parentNode.insertBefore(headerRow, heading);
                    headerRow.appendChild(heading);
                } else {
                    const label = document.createElement("h2");
                    label.textContent =
                        tbodyId === "specialRampTable" ? "OtherRamps" :
                        tbodyId === "xRampTable" ? "X-Site" : "D-Site";
                    headerRow.appendChild(label);
                    container.prepend(headerRow);
                }
            }

            targets.push({ tbodyId, table, container, headerRow });
        });

        return targets;
    }

    function setupCollapsibleTiles() {
        const targets = getRampTileTargets();

        targets.forEach(function (item) {
            const { tbodyId, table, container, headerRow } = item;

            if (headerRow.querySelector(`.tile-eye-btn[data-for="${tbodyId}"]`)) return;

            const eyeBtn = document.createElement("button");
            eyeBtn.type = "button";
            eyeBtn.className = "tile-eye-btn";
            eyeBtn.dataset.for = tbodyId;
            eyeBtn.title = "Teljes képernyős nagyítás (ESC-kel is bezárható)";
            setTileButtonState(eyeBtn, "normal");

            eyeBtn.addEventListener("click", function (ev) {
                ev.stopPropagation();
                toggleFullscreen(container, table, eyeBtn);
            });

            headerRow.appendChild(eyeBtn);
        });
    }

    function createHistoryPanel() {
        const existing = el("truckHistoryPanel");
        const mainContainer = document.querySelector(".container") || document.body;

        const panel = existing || document.createElement("div");
        if (!existing) {
            panel.id = "truckHistoryPanel";
            panel.className = "site-container special-ramps-container";

            const theadCols = HISTORY_COLUMNS.map(function (c) {
                return `<th>${c}</th>`;
            }).join("");

            panel.innerHTML = `
                <div class="site-header-row">
                    <div style="display:flex;align-items:center;gap:10px;">
                        <h2>TruckHistory</h2>
                        <span class="history-count-badge" id="thCountBadge">0 bejegyzés</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                        <button type="button" class="danger-btn" id="thClearHistoryBtn" style="display:none;">
                            Lista ürítése
                        </button>
                        <button type="button" class="tile-eye-btn" id="thToggleEyeBtn" title="TruckHistory teljes képernyős nagyítása">
                            &#128065; <span>Nagyít</span>
                        </button>
                    </div>
                </div>
                <div class="history-scroll">
                    <table class="ramp-table">
                        <thead><tr>${theadCols}</tr></thead>
                        <tbody id="truckHistoryWideBody"></tbody>
                    </table>
                </div>
            `;

            const toggleBtn = panel.querySelector("#thToggleEyeBtn");
            const table = panel.querySelector(".ramp-table");
            if (toggleBtn) {
                toggleBtn.addEventListener("click", function (ev) {
                    ev.stopPropagation();
                    toggleFullscreen(panel, table, toggleBtn);
                });
            }

            const clearBtn = panel.querySelector("#thClearHistoryBtn");
            if (clearBtn) {
                clearBtn.addEventListener("click", function () {
                    if (!isAdmin) return;
                    if (!confirm("Biztosan törlöd a teljes TruckHistory listát?")) return;
                    const dbInstance = getDbInstance();
                    if (dbInstance) {
                        dbInstance.ref("history").remove().catch(function () {});
                    }
                });
            }
        }

        if (panel.parentElement !== mainContainer) {
            mainContainer.appendChild(panel);
        }

        applyAdminState(isAdmin);
        return panel;
    }

    function unwrapHistoryItem(rawItem, key) {
        const base = rawItem && typeof rawItem === "object" ? rawItem : {};
        const nested =
            (base.record && typeof base.record === "object" ? base.record : null) ||
            (base.data && typeof base.data === "object" ? base.data : null) ||
            (base.row && typeof base.row === "object" ? base.row : null) ||
            {};

        return Object.assign({ __key: key }, nested, base);
    }

    function splitDateTime(val) {
        const str = String(val || "").trim();
        if (!str) return { date: "", time: "" };
        const parts = str.split(/[T\s]+/);
        return {
            date: parts[0] || "",
            time: (parts[1] || "").slice(0, 8)
        };
    }

    function pickField(item, keys) {
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            const v = item[k];
            if (v !== undefined && v !== null && String(v).trim() !== "") {
                return String(v).trim();
            }
        }
        return "";
    }

    function getSortTimestamp(item) {
        const candidates = [
            item.timestamp,
            item.createdAt,
            item.updatedAt,
            item.leaveTimestamp,
            item.DateTime,
            item.dateTime,
            item.leaveTime,
            item.departureTime
        ];

        for (let i = 0; i < candidates.length; i += 1) {
            const c = candidates[i];
            if (c === undefined || c === null || c === "") continue;
            if (typeof c === "number" && Number.isFinite(c)) return c;
            const parsed = Date.parse(String(c).replace(/\./g, "-"));
            if (!Number.isNaN(parsed)) return parsed;
        }
        return 0;
    }

    function mapHistoryItemTo19Columns(item, fallbackRowId) {
        const dtSource = pickField(item, [
            "DateTime",
            "dateTime",
            "leaveTime",
            "departureTime",
            "arrivalTime"
        ]);
        const split = splitDateTime(dtSource);

        const dateVal = pickField(item, ["Date", "date"]) || split.date;
        const timeVal = pickField(item, ["Time", "time"]) || split.time;
        const rowIdVal = pickField(item, ["RowID", "rowId"]) || String(fallbackRowId);

        return [
            rowIdVal,
            pickField(item, ["RampCategory", "rampCategory", "category"]),
            pickField(item, ["RampID", "rampId", "id"]),
            pickField(item, ["Ramp", "ramp", "rampName"]),
            pickField(item, ["RampState", "rampState", "state"]),
            pickField(item, ["LocID", "locId"]),
            pickField(item, ["LocName", "locName", "location", "tarhely"]),
            pickField(item, ["RouteName", "routeName", "truck", "route", "kamion"]),
            pickField(item, ["RouteType", "routeType"]),
            pickField(item, ["TruckID", "truckId", "plate", "rendszam"]),
            pickField(item, ["Driver", "driver"]),
            pickField(item, ["BoxID", "boxId", "containerId", "KontenerID"]),
            pickField(item, ["PlombaID", "plombaId", "sealId"]),
            pickField(item, ["Flow", "flow", "operation", "muvelet"]),
            pickField(item, ["FlowState", "flowState", "event", "eventType", "action"]),
            pickField(item, ["GateTime", "gateTime", "slot", "idokapu"]),
            dateVal,
            timeVal,
            pickField(item, ["Comment", "comment"])
        ];
    }

    function renderHistoryRows(rawData) {
        const tbody = el("truckHistoryWideBody");
        const badge = el("thCountBadge");
        if (!tbody) return;

        tbody.innerHTML = "";

        if (!rawData || typeof rawData !== "object") {
            if (badge) badge.textContent = "0 bejegyzés";
            return;
        }

        const items = Object.keys(rawData).map(function (key) {
            return unwrapHistoryItem(rawData[key], key);
        });

        items.sort(function (a, b) {
            const tb = getSortTimestamp(b);
            const ta = getSortTimestamp(a);
            if (tb !== ta) return tb - ta;
            return String(b.__key).localeCompare(String(a.__key));
        });

        if (badge) badge.textContent = `${items.length} bejegyzés`;

        items.forEach(function (item, idx) {
            const tr = document.createElement("tr");
            const values = mapHistoryItemTo19Columns(item, idx + 1);

            values.forEach(function (val, colIdx) {
                const td = document.createElement("td");
                td.dataset.col = HISTORY_COLUMNS[colIdx];
                td.textContent = val;
                tr.appendChild(td);
            });

            tbody.appendChild(tr);
        });
    }

    function listenHistory() {
        const dbInstance = getDbInstance();
        if (!dbInstance) return;

        function startListening() {
            const ref = dbInstance.ref("history");
            ref.off("value");
            ref.on(
                "value",
                function (snap) {
                    renderHistoryRows(snap.val());
                },
                function (err) {
                    console.warn("TruckHistory olvasási hiba:", err);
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
                    renderHistoryRows(null);
                }
            });
        }
    }

    function safeSyncUi() {
        try {
            injectStyles();
            ensureBackdrop();
            setupCollapsibleTiles();
            createHistoryPanel();
            applyAdminState(isAdmin);
        } catch (err) {
            console.error("TruckHistoryTiles hiba:", err);
        }
    }

    function startObserver() {
        if (observerStarted || !document.body) return;
        observerStarted = true;

        const observer = new MutationObserver(function (mutations) {
            const shouldSync = mutations.some(function (m) {
                return Array.from(m.addedNodes || []).some(function (node) {
                    if (!(node instanceof HTMLElement)) return false;
                    return (
                        !node.classList.contains("tile-eye-btn") &&
                        node.id !== "truckHistoryPanel" &&
                        node.id !== "tileFullscreenBackdrop"
                    );
                });
            });
            if (shouldSync) safeSyncUi();
        });

        observer.observe(document.body, { childList: true, subtree: true });
    }

    document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") closeAllFullscreenTiles();
    });

    function init() {
        applyAdminState(false);
        safeSyncUi();
        startObserver();
        initAdminCheck();
        listenHistory();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    window.addEventListener("load", function () {
        safeSyncUi();
        setTimeout(safeSyncUi, 500);
    });
})();
