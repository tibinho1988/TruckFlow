(function (global) {
    "use strict";

    const STORAGE_KEY = "TruckFlowEventLogRows_v1";
    const USER_STORAGE_KEY = "TruckFlowEventLogUser_v1";
    const MAX_ROWS = 500;
    const RAMP_TBODY_IDS = ["specialRampTable", "xRampTable", "dRampTable"];

    const DEFAULT_COLS = [
        "EventID", "User", "RowID", "RampCategory", "RampID", "Ramp", "RampState",
        "LocID", "LocName", "RouteName", "RouteType", "TruckID", "TruckType",
        "Driver", "BoxID", "PlombaID", "Flow", "FlowState", "GateTime",
        "Date", "Time", "Comment", "HtmlFile", "JsFile"
    ];

    const RAMP_FIELDS = [
        "RowID", "RampCategory", "RampID", "Ramp", "RampState",
        "LocID", "LocName", "RouteName", "RouteType", "TruckID", "TruckType",
        "Driver", "BoxID", "PlombaID", "Flow", "FlowState", "GateTime",
        "Date", "Time", "Comment"
    ];

    const state = {
        rows: [],
        nextId: 1,
        bound: false,
        lastClickSig: "",
        lastClickTs: 0,
        lastModalRowId: null,
        cachedUser: ""
    };

    function detectUser() {
        if (typeof global.TruckFlowCurrentUser === "string" && global.TruckFlowCurrentUser.trim()) {
            return global.TruckFlowCurrentUser.trim();
        }

        try {
            const saved = String(global.localStorage.getItem(USER_STORAGE_KEY) || "").trim();
            if (saved) return saved;
        } catch (_) {}

        try {
            if (global.firebase && typeof global.firebase.auth === "function") {
                const authUser = global.firebase.auth().currentUser;
                if (authUser && (authUser.email || authUser.displayName)) {
                    return String(authUser.email || authUser.displayName).trim();
                }
            }
        } catch (_) {}

        try {
            const href = decodeURIComponent(global.location.href || "");
            const match = href.match(/\/Users\/([^/\\]+)\//i);
            if (match && match[1]) {
                return match[1].trim();
            }
        } catch (_) {}

        return state.cachedUser || "unknown";
    }

    function setUser(username) {
        const clean = String(username || "").trim();
        state.cachedUser = clean;
        try {
            if (clean) {
                global.localStorage.setItem(USER_STORAGE_KEY, clean);
            } else {
                global.localStorage.removeItem(USER_STORAGE_KEY);
            }
        } catch (_) {}
    }

    function getHtmlFileName() {
        try {
            const p = decodeURIComponent(global.location.pathname || "");
            const name = p.split("/").pop().split("\\").pop();
            return name || "index.html";
        } catch (_) {
            return "index.html";
        }
    }

    function detectJsFileName(fallback) {
        if (fallback) return fallback;
        try {
            const stack = String((new Error()).stack || "");
            const matches = stack.match(/([a-zA-Z0-9_\-]+\.js)(?::\d+:\d+)?/g) || [];
            for (let i = 0; i < matches.length; i++) {
                const file = matches[i].split(":")[0];
                if (file && file !== "event_log_recorder.js" && !file.includes("firebase")) {
                    return file;
                }
            }
        } catch (_) {}
        return "event_log_recorder.js";
    }

    function pad2(n) {
        return String(n).padStart(2, "0");
    }

    function formatDate(d) {
        return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    }

    function formatTime(d) {
        return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
    }

    function loadPersisted() {
        try {
            const raw = global.localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.rows)) state.rows = parsed.rows.slice(0, MAX_ROWS);
            if (typeof parsed.nextId === "number" && parsed.nextId > 0) state.nextId = parsed.nextId;
        } catch (_) {}
    }

    function persist() {
        try {
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                rows: state.rows.slice(0, MAX_ROWS),
                nextId: state.nextId
            }));
        } catch (_) {}
    }

    function getColumns() {
        if (typeof global.TruckFlowGetColumns === "function") {
            const cols = global.TruckFlowGetColumns("logTableBody");
            if (Array.isArray(cols) && cols.length > 0) return cols;
        }
        return DEFAULT_COLS.slice();
    }

    function getDbRowById(rowId) {
        const db = Array.isArray(global.TruckFlowMainDatabaseRows)
            ? global.TruckFlowMainDatabaseRows
            : [];
        const target = String(rowId ?? "").trim();
        if (!target) return null;
        return db.find(function (r) { return String(r.RowID ?? "").trim() === target; }) || null;
    }

    function extractRampPayloadFromTr(tr) {
        if (!tr) return {};
        const rowId = tr.dataset.rowId || (tr.cells[0] && tr.cells[0].textContent.trim()) || "";
        const dbRow = getDbRowById(rowId);
        const out = {};

        RAMP_FIELDS.forEach(function (k) {
            if (dbRow && dbRow[k] !== undefined) {
                out[k] = String(dbRow[k] ?? "");
            } else {
                const td = tr.querySelector('[data-col-name="' + k + '"]');
                out[k] = td ? String(td.textContent || "").trim() : "";
            }
        });

        if (!out.RowID) out.RowID = rowId;
        if (!out.RampCategory) out.RampCategory = tr.dataset.rampCategory || "";
        if (!out.RampID) out.RampID = tr.dataset.rampId || "";
        return out;
    }

    function extractModalPayload() {
        const backdrop = document.getElementById("rampInputEditorBackdrop");
        if (!backdrop) return {};
        const out = {};
        backdrop.querySelectorAll("[data-field]").forEach(function (inp) {
            const k = inp.getAttribute("data-field");
            if (RAMP_FIELDS.indexOf(k) !== -1) out[k] = String(inp.value || "").trim();
        });
        const moveTarget = document.getElementById("ed_MoveTarget");
        if (moveTarget && moveTarget.value.trim()) {
            out._moveTarget = moveTarget.value.trim();
        }
        return out;
    }

    function render() {
        const tbody = document.getElementById("logTableBody");
        if (!tbody) return;

        const cols = getColumns();
        const frag = document.createDocumentFragment();

        state.rows.forEach(function (row) {
            const tr = document.createElement("tr");
            cols.forEach(function (col) {
                const td = document.createElement("td");
                td.textContent = String(row[col] ?? "");
                td.dataset.colName = col;
                tr.appendChild(td);
            });
            frag.appendChild(tr);
        });

        tbody.replaceChildren(frag);
    }

    function record(payload, jsFileHint) {
        const now = new Date();
        const src = payload && typeof payload === "object" ? payload : {};
        const user = String(src.User || detectUser());
        state.cachedUser = user;

        const entry = {
            EventID: String(state.nextId++),
            User: user,
            RowID: String(src.RowID ?? ""),
            RampCategory: String(src.RampCategory ?? ""),
            RampID: String(src.RampID ?? ""),
            Ramp: String(src.Ramp ?? ""),
            RampState: String(src.RampState ?? ""),
            LocID: String(src.LocID ?? ""),
            LocName: String(src.LocName ?? ""),
            RouteName: String(src.RouteName ?? ""),
            RouteType: String(src.RouteType ?? ""),
            TruckID: String(src.TruckID ?? ""),
            TruckType: String(src.TruckType ?? ""),
            Driver: String(src.Driver ?? ""),
            BoxID: String(src.BoxID ?? ""),
            PlombaID: String(src.PlombaID ?? ""),
            Flow: String(src.Flow ?? ""),
            FlowState: String(src.FlowState ?? ""),
            GateTime: String(src.GateTime ?? ""),
            Date: String(src.Date || formatDate(now)),
            Time: String(src.Time || formatTime(now)),
            Comment: String(src.Comment ?? ""),
            HtmlFile: String(src.HtmlFile || getHtmlFileName()),
            JsFile: String(src.JsFile || detectJsFileName(jsFileHint))
        };

        state.rows.unshift(entry);
        if (state.rows.length > MAX_ROWS) state.rows.length = MAX_ROWS;
        persist();
        render();
        return entry;
    }

    function isDuplicateClick(sig) {
        const now = Date.now();
        if (sig === state.lastClickSig && now - state.lastClickTs < 120) return true;
        state.lastClickSig = sig;
        state.lastClickTs = now;
        return false;
    }

    function describeElement(el) {
        if (!el) return "";
        const txt = String(el.innerText || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
        return el.id ? (el.tagName.toLowerCase() + "#" + el.id + (txt ? " (" + txt + ")" : "")) : (txt || el.tagName.toLowerCase());
    }

    function bindGlobalListeners() {
        if (state.bound || !document.body) return;
        state.bound = true;

        document.addEventListener("click", function (ev) {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;
            if (target.closest("#logTableBody, #rampMoveDropdown")) return;

            const iconBtn = target.closest(".tf-row-icon-btn");
            if (iconBtn) {
                const tr = iconBtn.closest("tr");
                const payload = extractRampPayloadFromTr(tr);
                const isOk = iconBtn.classList.contains("tf-row-icon-btn--ok");
                payload.Comment = isOk ? "Pipa (Ready!)" : "Kuka (Törölve)";
                if (isOk) payload.FlowState = "Ready!";
                payload.RampState = "Free";
                const sig = "icon:" + payload.RowID + ":" + payload.Comment;
                if (!isDuplicateClick(sig)) record(payload, "ramp_input_editor.js");
                return;
            }

            const editorBtn = target.closest("#rampEditorAddBtn, #rampEditorMoveBtn, #rampEditorCancelBtn, #rampEditorCloseBtn");
            if (editorBtn) {
                const payload = extractModalPayload();
                if (editorBtn.id === "rampEditorAddBtn") {
                    payload.RampState = "Occupied";
                    payload.Comment = payload.Comment ? "Add | " + payload.Comment : "Add";
                } else if (editorBtn.id === "rampEditorMoveBtn") {
                    payload.Comment = "Move -> " + (payload._moveTarget || "");
                } else {
                    payload.Comment = editorBtn.id === "rampEditorCloseBtn" ? "Modál bezárva (X)" : "Modál mégse";
                }
                delete payload._moveTarget;
                const sig = "editor:" + editorBtn.id + ":" + payload.RowID;
                if (!isDuplicateClick(sig)) record(payload, "ramp_input_editor.js");
                return;
            }

            const control = target.closest("button, [role='button'], a, summary, input[type='checkbox'], input[type='radio'], select");
            if (control) {
                const sig = "ctrl:" + describeElement(control);
                if (!isDuplicateClick(sig)) {
                    record({ Comment: "Kattintás: " + describeElement(control) }, "view_control.js");
                }
                return;
            }

            const tr = target.closest("tbody tr");
            if (tr) {
                const tbody = tr.closest("tbody");
                const isRamp = tbody && RAMP_TBODY_IDS.indexOf(tbody.id) !== -1;
                const payload = isRamp ? extractRampPayloadFromTr(tr) : {};
                payload.Comment = isRamp ? "Rámpasor kiválasztva" : "Sor kattintás: " + describeElement(tr);
                const sig = "tr:" + (payload.RowID || describeElement(tr));
                if (!isDuplicateClick(sig)) {
                    record(payload, isRamp ? "main_ramp.js" : "event_log_recorder.js");
                }
            }
        }, true);

        document.addEventListener("change", function (ev) {
            const el = ev.target instanceof Element ? ev.target : null;
            if (!el || el.closest("#logTableBody")) return;
            const field = el.getAttribute("data-field") || el.id || el.name || el.tagName.toLowerCase();
            const val = el.type === "checkbox" ? String(el.checked) : String(el.value || "").slice(0, 80);
            record({ Comment: "Módosítás [" + field + "]: " + val }, "event_log_recorder.js");
        }, true);

        document.addEventListener("submit", function (ev) {
            const form = ev.target instanceof Element ? ev.target : null;
            record({ Comment: "Űrlap beküldve: " + describeElement(form) }, "event_log_recorder.js");
        }, true);

        const modalObserver = new MutationObserver(function () {
            const backdrop = document.getElementById("rampInputEditorBackdrop");
            if (!backdrop) return;
            const isOpen = backdrop.classList.contains("is-open") && !backdrop.hidden;
            const rowInp = backdrop.querySelector('[data-field="RowID"]');
            const rowId = rowInp ? rowInp.value : null;
            if (isOpen && rowId && rowId !== state.lastModalRowId) {
                state.lastModalRowId = rowId;
                const payload = extractModalPayload();
                payload.Comment = "Szerkesztő megnyitva";
                record(payload, "ramp_input_editor.js");
            } else if (!isOpen) {
                state.lastModalRowId = null;
            }
        });
        modalObserver.observe(document.body, { attributes: true, subtree: true, attributeFilter: ["class", "hidden"] });

        document.addEventListener("truckflow:schema-ready", render);
        global.addEventListener("hashchange", function () {
            record({ Comment: "Hash váltás: " + global.location.hash }, "event_log_recorder.js");
        });
        global.addEventListener("popstate", function () {
            record({ Comment: "Navigáció (popstate)" }, "event_log_recorder.js");
        });
        global.addEventListener("beforeunload", function () {
            record({ Comment: "Oldal elhagyása / frissítés" }, "event_log_recorder.js");
        });
    }

    function clearLog() {
        state.rows = [];
        state.nextId = 1;
        persist();
        render();
    }

    function boot() {
        loadPersisted();
        state.cachedUser = detectUser();
        bindGlobalListeners();
        render();
        record({ Comment: "Oldal betöltve" }, "event_log_recorder.js");
    }

    global.TruckFlowEventLog = {
        log: record,
        render: render,
        clear: clearLog,
        setUser: setUser,
        getUser: detectUser,
        getRows: function () { return state.rows.slice(); }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
