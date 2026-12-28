(function () {
    "use strict";

    const COLUMNS = [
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

    const DATA_FIELDS = [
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

    const TABLE_IDS = ["specialRampTable", "xRampTable", "dRampTable"];
    const FIREBASE_RAMPS_PATH = "mainDatabase/rampsByRampId";
    const FIREBASE_HISTORY_PATH = "history";

    let modalEl = null;
    let activeRampId = "";
    let isRestoringFromFirebase = false;

    function el(id) {
        return document.getElementById(id);
    }

    function normalizeRampId(val) {
        return String(val || "").trim().toLowerCase();
    }

    function toFirebaseKey(rampId) {
        return encodeURIComponent(String(rampId || "").trim().toLowerCase()).replace(/\./g, "%2E");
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

    function getCurrentUser() {
        if (typeof firebase === "undefined" || typeof firebase.auth !== "function") return null;
        return firebase.auth().currentUser || null;
    }

    function showToast(message) {
        let toast = el("rampExitToast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "rampExitToast";
            toast.style.cssText =
                "position:fixed;right:20px;bottom:20px;z-index:10050;" +
                "background:#0f766e;color:#fff;padding:12px 18px;border-radius:8px;" +
                "font-weight:800;font-size:15px;box-shadow:0 12px 30px rgba(0,0,0,0.45);" +
                "opacity:0;transform:translateY(10px);transition:all 0.2s ease;pointer-events:none;";
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.style.opacity = "1";
        toast.style.transform = "translateY(0)";

        clearTimeout(toast._hideTimer);
        toast._hideTimer = setTimeout(function () {
            toast.style.opacity = "0";
            toast.style.transform = "translateY(10px)";
        }, 2600);
    }

    function getHeaderIndexMap(table) {
        const map = {};
        const ths = Array.from(table.querySelectorAll("thead th"));
        ths.forEach((th, idx) => {
            if (th.dataset.trashCol === "1") return;
            const name = th.textContent.trim().toLowerCase();
            const match = COLUMNS.find((c) => c.toLowerCase() === name);
            if (match) map[match] = idx;
        });
        return map;
    }

    function getRowRampId(tr, colMap) {
        const idx = colMap.RampID;
        const fromCell = idx !== undefined && tr.cells[idx] ? tr.cells[idx].textContent.trim() : "";
        return fromCell || (tr.dataset.rampid || "").trim();
    }

    function findRowByRampId(rampId) {
        const target = normalizeRampId(rampId);
        if (!target) return null;

        for (const tbodyId of TABLE_IDS) {
            const tbody = el(tbodyId);
            const table = tbody && tbody.closest("table");
            if (!tbody || !table) continue;

            const colMap = getHeaderIndexMap(table);
            if (colMap.RampID === undefined) continue;

            for (const tr of tbody.querySelectorAll("tr")) {
                const rowRampId = normalizeRampId(getRowRampId(tr, colMap));
                if (rowRampId === target) {
                    return { tr, table, colMap };
                }
            }
        }
        return null;
    }

    function getAllRamps() {
        const list = [];
        for (const tbodyId of TABLE_IDS) {
            const tbody = el(tbodyId);
            const table = tbody && tbody.closest("table");
            if (!tbody || !table) continue;

            const colMap = getHeaderIndexMap(table);
            for (const tr of tbody.querySelectorAll("tr")) {
                const rampId = getRowRampId(tr, colMap);
                const rampName = colMap.Ramp !== undefined ? (tr.cells[colMap.Ramp]?.textContent || "").trim() : "";
                if (rampId) list.push({ rampId, rampName });
            }
        }
        return list;
    }

    function readRowRecord(tr, colMap) {
        const rec = {};
        COLUMNS.forEach((col) => {
            const idx = colMap[col];
            rec[col] = idx !== undefined && tr.cells[idx] ? tr.cells[idx].textContent.trim() : "";
        });
        rec.RampID = getRowRampId(tr, colMap);
        return rec;
    }

    function rowHasAssignedData(tr, colMap) {
        return DATA_FIELDS.some((col) => {
            const idx = colMap[col];
            if (idx === undefined) return false;
            const td = tr.cells[idx];
            if (!td || td.dataset.trashCell === "1") return false;
            return String(td.textContent || "").trim() !== "";
        });
    }

    function recordRampLog(record, actionType, comment, jsFunction) {
        if (!window.TruckFlowLog || typeof window.TruckFlowLog.record !== "function") return;
        const r = record || {};
        window.TruckFlowLog.record({
            isRampMove: true,
            RowID: r.RowID || "",
            RampCategory: r.RampCategory || "",
            RampID: r.RampID || "",
            Ramp: r.Ramp || r.RampID || "",
            RampState: r.RampState || "",
            LocID: r.LocID || "",
            LocName: r.LocName || "",
            RouteName: r.RouteName || "",
            RouteType: r.RouteType || "",
            TruckID: r.TruckID || "",
            Driver: r.Driver || "",
            BoxID: r.BoxID || "",
            PlombaID: r.PlombaID || "",
            Flow: r.Flow || "",
            FlowState: r.FlowState || "",
            GateTime: r.GateTime || "",
            Date: r.Date || "",
            Time: r.Time || "",
            Comment: comment || "",
            JsFile: "ramp_editor.js",
            JsFunction: jsFunction || "writeRowByRampId",
            ActionType: actionType || "iras"
        });
    }

    async function appendTruckHistory(record, comment) {
        const dbInstance = getDbInstance();
        if (!dbInstance) return;

        const now = new Date();
        const pad = (n) => String(n).padStart(2, "0");
        const dateStr = record.Date || `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
        const timeStr = record.Time || `${pad(now.getHours())}:${pad(now.getMinutes())}`;
        const user = getCurrentUser();

        const historyEntry = {
            ...record,
            RampState: "Free",
            Date: dateStr,
            Time: timeStr,
            Comment: comment || "Autó kész!",
            eventType: "auto_kesz",
            timestamp: Date.now(),
            createdAt: now.toISOString(),
            createdBy: user ? (user.email || user.uid) : "local"
        };

        try {
            await dbInstance.ref(FIREBASE_HISTORY_PATH).push(historyEntry);
        } catch (err) {
            console.warn("TruckHistory mentési hiba:", err);
        }
    }

    function syncRampByRampIdToFirebase(rampId, recordOrNull) {
        const cleanId = String(rampId || "").trim();
        if (!cleanId) return;

        const dbInstance = getDbInstance();
        const user = getCurrentUser();
        if (!dbInstance || !user) return;

        const ref = dbInstance.ref(`${FIREBASE_RAMPS_PATH}/${toFirebaseKey(cleanId)}`);
        if (recordOrNull === null) {
            ref.remove().catch(() => {});
        } else {
            ref.set({
                ...recordOrNull,
                RampID: cleanId,
                updatedBy: user.email || user.uid,
                updatedAt: new Date().toISOString()
            }).catch(() => {});
        }
    }

    function writeRowByRampId(rampId, record, options = {}) {
        const cleanId = String(rampId || "").trim();
        const found = findRowByRampId(cleanId);
        if (!found) return false;

        const { tr, colMap } = found;
        tr.dataset.rampid = cleanId;

        COLUMNS.forEach((col) => {
            if (col === "RampID") {
                if (colMap.RampID !== undefined && tr.cells[colMap.RampID]) {
                    tr.cells[colMap.RampID].textContent = cleanId;
                }
                return;
            }
            const idx = colMap[col];
            if (idx !== undefined && tr.cells[idx] && record[col] !== undefined) {
                tr.cells[idx].textContent = record[col];
            }
        });

        if (options.setOccupiedIfHasData && colMap.RampState !== undefined && tr.cells[colMap.RampState]) {
            const hasData = DATA_FIELDS.some((k) => String(record[k] || "").trim() !== "");
            const curState = tr.cells[colMap.RampState].textContent.trim().toLowerCase();
            if (hasData && (!curState || curState === "free")) {
                tr.cells[colMap.RampState].textContent = "Occupied";
            }
        }

        ensureActionHeadersAndTrashIcons();

        if (!options.skipFirebase) {
            const updatedRecord = readRowRecord(tr, colMap);
            syncRampByRampIdToFirebase(cleanId, updatedRecord);
        }
        return true;
    }

    function clearRowByRampId(rampId, options = {}) {
        const cleanId = String(rampId || "").trim();
        const found = findRowByRampId(cleanId);
        if (!found) return false;

        const { tr, colMap } = found;
        const beforeSnapshot = readRowRecord(tr, colMap);

        if (!options.skipLog) {
            recordRampLog(
                beforeSnapshot,
                options.actionType || "torles",
                options.logComment || "Rámpa ürítés (torles)",
                options.jsFunction || "clearRowByRampId"
            );
        }

        DATA_FIELDS.forEach((col) => {
            const idx = colMap[col];
            if (idx !== undefined && tr.cells[idx]) {
                tr.cells[idx].textContent = "";
            }
        });

        if (colMap.RampState !== undefined && tr.cells[colMap.RampState]) {
            tr.cells[colMap.RampState].textContent = "Free";
        }

        ensureActionHeadersAndTrashIcons();

        if (!options.skipFirebase) {
            syncRampByRampIdToFirebase(cleanId, null);
        }
        return true;
    }

    async function finishRampTruck(rampId) {
        const cleanId = String(rampId || "").trim();
        const found = findRowByRampId(cleanId);
        if (!found) return;

        const { tr, colMap } = found;
        const snapshot = readRowRecord(tr, colMap);

        // 1) Üzenet + előbb TruckHistory és EventLog rögzítés
        showToast("Autó kész!");
        await appendTruckHistory(snapshot, "Autó kész!");
        recordRampLog(snapshot, "kiallas", "Autó kész!", "finishRampTruck");

        // 2) Utána rámpa ürítése + RampState = Free + gombok eltűnése
        clearRowByRampId(cleanId, { skipLog: true });
    }

    function ensureActionHeadersAndTrashIcons() {
        for (const tbodyId of TABLE_IDS) {
            const tbody = el(tbodyId);
            const table = tbody && tbody.closest("table");
            if (!tbody || !table) continue;

            const theadRow = table.querySelector("thead tr");
            if (theadRow) {
                let th = theadRow.querySelector("th[data-trash-col='1']");
                if (!th) {
                    th = document.createElement("th");
                    th.dataset.trashCol = "1";
                    th.textContent = "";
                    th.style.width = "68px";
                }
                if (theadRow.firstElementChild !== th) theadRow.prepend(th);
            }

            const colMap = getHeaderIndexMap(table);

            for (const tr of tbody.querySelectorAll("tr")) {
                let actionTd = tr.querySelector("td[data-trash-cell='1']");
                if (!actionTd) {
                    actionTd = document.createElement("td");
                    actionTd.dataset.trashCell = "1";
                    actionTd.style.textAlign = "center";
                    actionTd.style.width = "68px";
                    actionTd.style.whiteSpace = "nowrap";
                }
                if (tr.firstElementChild !== actionTd) tr.prepend(actionTd);

                const rowRampId = getRowRampId(tr, colMap);
                tr.dataset.rampid = rowRampId;

                actionTd.innerHTML = "";
                if (rowRampId && rowHasAssignedData(tr, colMap)) {
                    const wrap = document.createElement("div");
                    wrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;";

                    const trashBtn = document.createElement("button");
                    trashBtn.type = "button";
                    trashBtn.title = `Adatok törlése (${rowRampId})`;
                    trashBtn.innerHTML = "&#128465;";
                    trashBtn.style.cssText =
                        "background:#dc2626;color:#fff;border:none;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:13px;line-height:1;";
                    trashBtn.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        clearRowByRampId(rowRampId);
                    });

                    const exitBtn = document.createElement("button");
                    exitBtn.type = "button";
                    exitBtn.title = `Autó kész! (${rowRampId})`;
                    exitBtn.innerHTML = "&#8599;";
                    exitBtn.style.cssText =
                        "background:#0f766e;color:#fff;border:none;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:13px;line-height:1;font-weight:700;";
                    exitBtn.addEventListener("click", function (ev) {
                        ev.stopPropagation();
                        finishRampTruck(rowRampId);
                    });

                    wrap.appendChild(trashBtn);
                    wrap.appendChild(exitBtn);
                    actionTd.appendChild(wrap);
                }
            }
        }
    }

    function injectStyles() {
        if (el("rampRowEditorStyles")) return;
        const style = document.createElement("style");
        style.id = "rampRowEditorStyles";
        style.textContent = `
            #rampRowEditorModal {
                position: fixed; inset: 0; background: rgba(0,0,0,0.6);
                display: none; align-items: center; justify-content: center; z-index: 9999;
            }
            #rampRowEditorModal.open { display: flex; }
            .rre-box {
                width: 780px; max-width: 95vw; max-height: 90vh; overflow: auto;
                background: #0f172a; color: #f8fafc; border-radius: 8px;
                box-shadow: 0 20px 50px rgba(0,0,0,0.45); border: 1px solid #334155;
            }
            .rre-header {
                display: flex; justify-content: space-between; align-items: center;
                padding: 12px 16px; background: #0f766e; color: #fff; font-weight: 700;
            }
            .rre-body { padding: 14px 16px; }
            .rre-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
            .rre-field label { display: block; font-size: 12px; color: #cbd5e1; margin-bottom: 4px; }
            .rre-field input {
                width: 100%; box-sizing: border-box; padding: 7px 9px; border-radius: 4px;
                border: 1px solid #475569; background: #ffffff; color: #0f172a; font-weight: 600;
            }
            .rre-field input[readonly] { background: #e2e8f0; color: #334155; }
            .rre-move-row {
                margin-top: 14px; display: flex; gap: 10px; align-items: center;
                background: #1e293b; padding: 10px; border-radius: 6px;
            }
            .rre-move-row select {
                flex: 1; padding: 7px 9px; border-radius: 4px;
                background: #ffffff; color: #0f172a; font-weight: 600;
            }
            .rre-footer { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
            .rre-btn { padding: 8px 16px; border: none; border-radius: 5px; font-weight: 700; cursor: pointer; }
            .rre-btn-add { background: #16a34a; color: #fff; }
            .rre-btn-move { background: #2563eb; color: #fff; }
            .rre-btn-cancel { background: #475569; color: #fff; }
            .rre-close { background: #dc2626; color: #fff; border: none; border-radius: 4px; padding: 4px 10px; cursor: pointer; font-weight: 700; }
        `;
        document.head.appendChild(style);
    }

    function createModal() {
        if (el("rampRowEditorModal")) return el("rampRowEditorModal");

        const wrap = document.createElement("div");
        wrap.id = "rampRowEditorModal";

        const fieldsHtml = COLUMNS.map((col) => {
            const readonly = col === "RampID" ? "readonly" : "";
            return `
                <div class="rre-field">
                    <label for="rre_${col}">${col}</label>
                    <input type="text" id="rre_${col}" ${readonly}>
                </div>
            `;
        }).join("");

        wrap.innerHTML = `
            <div class="rre-box">
                <div class="rre-header">
                    <span id="rreTitle">Rámpa szerkesztése</span>
                    <button type="button" class="rre-close" id="rreCloseBtn">X</button>
                </div>
                <div class="rre-body">
                    <div class="rre-grid">${fieldsHtml}</div>
                    <div class="rre-move-row">
                        <label for="rreMoveTarget" style="font-size:12px;font-weight:700;white-space:nowrap;">Move cél (RampID):</label>
                        <select id="rreMoveTarget"></select>
                    </div>
                    <div class="rre-footer">
                        <button type="button" class="rre-btn rre-btn-cancel" id="rreCancelBtn">Mégse</button>
                        <button type="button" class="rre-btn rre-btn-move" id="rreMoveBtn">Move</button>
                        <button type="button" class="rre-btn rre-btn-add" id="rreAddBtn">Add</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(wrap);

        el("rreCloseBtn").addEventListener("click", closeModal);
        el("rreCancelBtn").addEventListener("click", closeModal);
        wrap.addEventListener("click", (e) => {
            if (e.target === wrap) closeModal();
        });

        el("rreAddBtn").addEventListener("click", function () {
            if (!activeRampId) return;
            const payload = { RampID: activeRampId };
            COLUMNS.forEach((col) => {
                if (col === "RampID") return;
                payload[col] = el(`rre_${col}`)?.value.trim() || "";
            });
            writeRowByRampId(activeRampId, payload, { setOccupiedIfHasData: true });
            const found = findRowByRampId(activeRampId);
            const currentRec = found ? readRowRecord(found.tr, found.colMap) : payload;
            recordRampLog(currentRec, "iras", "Manuális rámpamentés (Add)", "rreAddBtn");
            closeModal();
        });

        el("rreMoveBtn").addEventListener("click", function () {
            const targetRampId = el("rreMoveTarget")?.value || "";
            if (!activeRampId || !targetRampId) return;
            if (normalizeRampId(activeRampId) === normalizeRampId(targetRampId)) return;

            const source = findRowByRampId(activeRampId);
            if (!source) return;

            const sourceRecord = readRowRecord(source.tr, source.colMap);
            const movedRecord = { ...sourceRecord, RampID: targetRampId };

            DATA_FIELDS.forEach((col) => {
                const val = el(`rre_${col}`)?.value.trim();
                if (val !== undefined) movedRecord[col] = val;
            });

            writeRowByRampId(targetRampId, movedRecord, { setOccupiedIfHasData: true });
            recordRampLog(movedRecord, "iras", `Move: ${activeRampId} -> ${targetRampId}`, "rreMoveBtn");
            clearRowByRampId(activeRampId, { skipLog: true, logComment: "Move forrás ürítés" });
            closeModal();
        });

        return wrap;
    }

    function openEditorForRampId(rampId) {
        const found = findRowByRampId(rampId);
        if (!found) return;

        activeRampId = getRowRampId(found.tr, found.colMap);
        const record = readRowRecord(found.tr, found.colMap);

        COLUMNS.forEach((col) => {
            const input = el(`rre_${col}`);
            if (input) input.value = col === "RampID" ? activeRampId : (record[col] || "");
        });

        const select = el("rreMoveTarget");
        if (select) {
            select.innerHTML = `<option value="">-- Válassz cél RampID-t --</option>`;
            getAllRamps().forEach((r) => {
                if (normalizeRampId(r.rampId) === normalizeRampId(activeRampId)) return;
                const opt = document.createElement("option");
                opt.value = r.rampId;
                opt.textContent = `${r.rampId} - ${r.rampName || ""}`;
                select.appendChild(opt);
            });
        }

        el("rreTitle").textContent = `Rámpa szerkesztése (${record.Ramp || activeRampId} | RampID: ${activeRampId})`;
        modalEl.classList.add("open");
    }

    function closeModal() {
        if (modalEl) modalEl.classList.remove("open");
        activeRampId = "";
    }

    function bindRowClicks() {
        for (const tbodyId of TABLE_IDS) {
            const tbody = el(tbodyId);
            if (!tbody || tbody.dataset.rreBound === "1") continue;
            tbody.dataset.rreBound = "1";

            tbody.addEventListener("click", function (ev) {
                if (ev.target.closest("button")) return;
                const tr = ev.target.closest("tr");
                const table = tbody.closest("table");
                if (!tr || !table) return;

                const colMap = getHeaderIndexMap(table);
                const rampId = getRowRampId(tr, colMap);
                if (rampId) openEditorForRampId(rampId);
            });
        }
    }

    function listenFirebaseRampsByRampId() {
        const dbInstance = getDbInstance();
        if (!dbInstance || typeof firebase === "undefined" || !firebase.auth) return;

        firebase.auth().onAuthStateChanged((user) => {
            if (!user) return;

            const ref = dbInstance.ref(FIREBASE_RAMPS_PATH);
            ref.off("value");
            ref.on(
                "value",
                (snap) => {
                    const data = snap.val() || {};
                    isRestoringFromFirebase = true;
                    try {
                        Object.values(data).forEach((rec) => {
                            if (!rec || !rec.RampID) return;
                            writeRowByRampId(rec.RampID, rec, { skipFirebase: true });
                        });
                        ensureActionHeadersAndTrashIcons();
                    } finally {
                        isRestoringFromFirebase = false;
                    }
                },
                () => {}
            );
        });
    }

    window.RampRowEditor = {
        refreshTrashIcons: ensureActionHeadersAndTrashIcons
    };

    function init() {
        injectStyles();
        modalEl = createModal();
        bindRowClicks();
        ensureActionHeadersAndTrashIcons();
        listenFirebaseRampsByRampId();

        const observer = new MutationObserver(function () {
            if (isRestoringFromFirebase) return;
            bindRowClicks();
            ensureActionHeadersAndTrashIcons();
        });

        TABLE_IDS.forEach((id) => {
            const tbody = el(id);
            if (tbody) observer.observe(tbody, { childList: true, subtree: false });
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
