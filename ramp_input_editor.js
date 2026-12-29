(function (global) {
    "use strict";

    const CONFIG = {
        cssUrl: "ramp_input_editor.css",
        modalId: "rampInputEditorBackdrop",
        dropdownId: "rampMoveDropdown"
    };

    const READONLY_FIELDS = ["RowID", "RampCategory", "RampID", "Ramp", "RampState"];

    const EDITABLE_FIELDS = [
        "LocID", "LocName", "RouteName", "RouteType",
        "TruckID", "TruckType", "Driver", "BoxID",
        "PlombaID", "Flow", "FlowState", "GateTime",
        "Date", "Time"
    ];

    const DATA_FIELDS = [
        "LocID", "LocName", "RouteName", "RouteType",
        "TruckID", "TruckType", "Driver", "BoxID",
        "PlombaID", "Flow", "GateTime", "Date", "Time", "Comment"
    ];

    const RAMP_TBODY_IDS = ["specialRampTable", "xRampTable", "dRampTable"];

    const state = {
        currentRowId: null,
        historyRows: [],
        decorating: false,
        moveMatches: [],
        moveActiveIndex: -1
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-ramp-input-editor-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.rampInputEditorCss = href;
        document.head.appendChild(link);
    }

    function hasRampData(row) {
        if (!row) return false;
        return DATA_FIELDS.some(function (k) {
            return String(row[k] ?? "").trim() !== "";
        });
    }

    function getRows() {
        return Array.isArray(global.TruckFlowMainDatabaseRows)
            ? global.TruckFlowMainDatabaseRows
            : [];
    }

    function normalizeId(val) {
        return String(val ?? "").replace(/^#/, "").trim();
    }

    function findRowById(rowId) {
        const target = normalizeId(rowId);
        if (!target) return null;
        return getRows().find(function (r) {
            return normalizeId(r.RowID) === target;
        }) || null;
    }

    function findRowByRampId(rampId) {
        const target = String(rampId ?? "").trim().toLowerCase();
        if (!target) return null;
        return getRows().find(function (r) {
            return String(r.RampID ?? "").trim().toLowerCase() === target ||
                String(r.Ramp ?? "").trim().toLowerCase() === target;
        }) || null;
    }

    function resolveRowId(tr) {
        if (!tr) return "";
        if (tr.dataset.rowId) return normalizeId(tr.dataset.rowId);

        const cells = tr.cells;
        if (!cells || !cells.length) return "";
        for (let i = 0; i < cells.length; i++) {
            const raw = String(cells[i].textContent || "").trim();
            if (/^#?\d+$/.test(raw)) {
                return normalizeId(raw);
            }
        }
        return normalizeId(cells[0].textContent);
    }

    function findRowIdColumnIndex(table) {
        if (!table) return 0;
        const ths = Array.from(table.querySelectorAll("thead tr th"));
        const idx = ths.findIndex(function (th) {
            return String(th.textContent || "").trim().toUpperCase() === "ROWID";
        });
        return idx >= 0 ? idx : 0;
    }

    function markRowIdColumn(table, rowIndex) {
        if (!table || rowIndex < 0) return;

        const th = table.querySelectorAll("thead tr th")[rowIndex];
        if (th) th.classList.add("tf-rowid-col");

        table.querySelectorAll("tbody tr").forEach(function (tr) {
            const cell = tr.cells && tr.cells[rowIndex];
            if (cell) cell.classList.add("tf-rowid-cell");
        });
    }

    function buildModalMarkup() {
        const readonlyHtml = READONLY_FIELDS.map(function (f) {
            return (
                '<div class="tf-editor-field">' +
                    '<label for="ed_' + f + '">' + f + "</label>" +
                    '<input type="text" id="ed_' + f + '" data-field="' + f + '" readonly>' +
                "</div>"
            );
        }).join("");

        const editableHtml = EDITABLE_FIELDS.map(function (f) {
            return (
                '<div class="tf-editor-field">' +
                    '<label for="ed_' + f + '">' + f + "</label>" +
                    '<input type="text" id="ed_' + f + '" data-field="' + f + '">' +
                "</div>"
            );
        }).join("");

        return (
            '<div class="tf-editor-backdrop" id="' + CONFIG.modalId + '" role="dialog" aria-modal="true" aria-labelledby="rampEditorTitle" hidden>' +
                '<div class="tf-editor-modal">' +
                    '<div class="tf-editor-header">' +
                        '<h2 class="tf-editor-title" id="rampEditorTitle">Rámpa szerkesztése</h2>' +
                        '<button type="button" class="tf-editor-close" id="rampEditorCloseBtn" aria-label="Bezárás">X</button>' +
                    "</div>" +
                    '<div class="tf-editor-alert" id="rampEditorAlert" role="alert"></div>' +
                    '<div class="tf-editor-body">' +
                        '<div class="tf-editor-grid">' +
                            readonlyHtml +
                            editableHtml +
                            '<div class="tf-editor-field tf-editor-field--full">' +
                                '<label for="ed_Comment">Comment</label>' +
                                '<input type="text" id="ed_Comment" data-field="Comment">' +
                            "</div>" +
                        "</div>" +
                        '<div class="tf-editor-move-wrap">' +
                            '<div class="tf-editor-move-row">' +
                                '<label for="ed_MoveTarget">Move cél (RampID):</label>' +
                                '<input type="text" id="ed_MoveTarget" autocomplete="off" placeholder="Gépelj vagy válassz (pl. X05, #105, D01)...">' +
                            "</div>" +
                        "</div>" +
                    "</div>" +
                    '<div class="tf-editor-footer">' +
                        '<button type="button" class="tf-editor-btn tf-editor-btn--cancel" id="rampEditorCancelBtn">Cancel</button>' +
                        '<button type="button" class="tf-editor-btn tf-editor-btn--move" id="rampEditorMoveBtn">Move</button>' +
                        '<button type="button" class="tf-editor-btn tf-editor-btn--add" id="rampEditorAddBtn">Add</button>' +
                    "</div>" +
                "</div>" +
            "</div>"
        );
    }

    function ensureMoveDropdown() {
        let dd = document.getElementById(CONFIG.dropdownId);
        if (dd) return dd;
        dd = document.createElement("div");
        dd.id = CONFIG.dropdownId;
        dd.className = "tf-move-dropdown";
        dd.setAttribute("role", "listbox");
        document.body.appendChild(dd);
        return dd;
    }

    function positionMoveDropdown() {
        const input = document.getElementById("ed_MoveTarget");
        const dd = document.getElementById(CONFIG.dropdownId);
        if (!input || !dd || !dd.classList.contains("is-open")) return;

        const rect = input.getBoundingClientRect();
        dd.style.left = rect.left + "px";
        dd.style.width = rect.width + "px";

        const spaceBelow = window.innerHeight - rect.bottom;
        const ddHeight = Math.min(dd.scrollHeight || 220, 230);
        if (spaceBelow < ddHeight + 8 && rect.top > ddHeight + 8) {
            dd.style.top = Math.max(8, rect.top - ddHeight - 4) + "px";
        } else {
            dd.style.top = (rect.bottom + 4) + "px";
        }
    }

    function closeMoveDropdown() {
        const dd = document.getElementById(CONFIG.dropdownId);
        if (!dd) return;
        dd.classList.remove("is-open");
        dd.innerHTML = "";
        state.moveMatches = [];
        state.moveActiveIndex = -1;
    }

    function selectMoveRow(row) {
        const input = document.getElementById("ed_MoveTarget");
        if (input && row) {
            input.value = String(row.RampID || row.Ramp || "");
        }
        closeMoveDropdown();
    }

    function renderMoveDropdown() {
        const input = document.getElementById("ed_MoveTarget");
        if (!input) return;

        const q = String(input.value || "").trim().toLowerCase();
        const rows = getRows().filter(function (r) {
            return normalizeId(r.RowID) !== normalizeId(state.currentRowId);
        });

        const matches = rows.filter(function (r) {
            if (!q) return true;
            const ramp = String(r.Ramp || "").toLowerCase();
            const rampId = String(r.RampID || "").toLowerCase();
            const cat = String(r.RampCategory || "").toLowerCase();
            return ramp.indexOf(q) !== -1 || rampId.indexOf(q) !== -1 || cat.indexOf(q) !== -1;
        }).slice(0, 40);

        state.moveMatches = matches;
        state.moveActiveIndex = matches.length ? 0 : -1;

        const dd = ensureMoveDropdown();
        if (!matches.length) {
            dd.innerHTML = '<div class="tf-move-empty">Nincs találat</div>';
            dd.classList.add("is-open");
            positionMoveDropdown();
            return;
        }

        const frag = document.createDocumentFragment();
        matches.forEach(function (r, idx) {
            const occupied = hasRampData(r);
            const item = document.createElement("div");
            item.className = "tf-move-option" +
                (idx === state.moveActiveIndex ? " is-active" : "") +
                (occupied ? " is-occupied" : "");
            item.setAttribute("role", "option");

            const label = document.createElement("span");
            label.textContent = String(r.Ramp || "") + " (" + String(r.RampID || "") + ")";

            const meta = document.createElement("span");
            meta.className = "tf-move-option-meta";
            meta.textContent = occupied ? "Foglalt" : (r.RampState || "Free");

            item.appendChild(label);
            item.appendChild(meta);

            item.addEventListener("mousedown", function (ev) {
                ev.preventDefault();
                selectMoveRow(r);
            });

            frag.appendChild(item);
        });

        dd.replaceChildren(frag);
        dd.classList.add("is-open");
        positionMoveDropdown();
    }

    function updateMoveActiveOption() {
        const dd = document.getElementById(CONFIG.dropdownId);
        if (!dd) return;
        const items = dd.querySelectorAll(".tf-move-option");
        items.forEach(function (el, idx) {
            el.classList.toggle("is-active", idx === state.moveActiveIndex);
        });
        if (state.moveActiveIndex >= 0 && items[state.moveActiveIndex]) {
            items[state.moveActiveIndex].scrollIntoView({ block: "nearest" });
        }
    }

    function ensureModal() {
        ensureCss(CONFIG.cssUrl);
        let backdrop = document.getElementById(CONFIG.modalId);
        if (backdrop) return backdrop;

        const wrap = document.createElement("div");
        wrap.innerHTML = buildModalMarkup();
        backdrop = wrap.firstElementChild;
        document.body.appendChild(backdrop);

        bindModalEvents(backdrop);
        return backdrop;
    }

    function showAlert(message, type) {
        const alertEl = document.getElementById("rampEditorAlert");
        if (!alertEl) return;
        alertEl.textContent = message;
        alertEl.classList.remove("is-info");
        if (type === "info") alertEl.classList.add("is-info");
        alertEl.classList.add("is-visible");
    }

    function clearAlert() {
        const alertEl = document.getElementById("rampEditorAlert");
        if (!alertEl) return;
        alertEl.textContent = "";
        alertEl.classList.remove("is-visible", "is-info");
    }

    function openModal(rowId) {
        const row = findRowById(rowId);
        if (!row) return;

        const backdrop = ensureModal();
        state.currentRowId = normalizeId(row.RowID);
        clearAlert();

        const titleEl = document.getElementById("rampEditorTitle");
        if (titleEl) {
            titleEl.textContent = "Rámpa szerkesztése (" + row.Ramp + " | RampID: " + row.RampID + ")";
        }

        backdrop.querySelectorAll("[data-field]").forEach(function (input) {
            const key = input.getAttribute("data-field");
            input.value = String(row[key] ?? "");
        });

        const moveInput = document.getElementById("ed_MoveTarget");
        if (moveInput) moveInput.value = "";
        closeMoveDropdown();

        if (hasRampData(row)) {
            showAlert("FIGYELEM: Ezen a rámpán (" + row.Ramp + ") már van adat! Ellenőrizd, mielőtt felülírod.", "warn");
        }

        backdrop.hidden = false;
        backdrop.classList.add("is-open");
    }

    function closeModal() {
        closeMoveDropdown();
        const backdrop = document.getElementById(CONFIG.modalId);
        if (!backdrop) return;
        backdrop.classList.remove("is-open");
        backdrop.hidden = true;
        state.currentRowId = null;
        clearAlert();
    }

    function pushToHistory(rowSnapshot, actionText, overrideFlowState) {
        const entry = Object.assign({}, rowSnapshot);
        if (overrideFlowState !== undefined) {
            entry.FlowState = overrideFlowState;
        }
        if (!entry.Comment) {
            entry.Comment = actionText;
        } else if (actionText) {
            entry.Comment = actionText + " | " + entry.Comment;
        }
        state.historyRows.unshift(entry);
        renderHistoryTable();
    }

    function renderHistoryTable() {
        const tbody = document.getElementById("historyTableBody");
        if (!tbody) return;

        const cols = typeof global.TruckFlowGetColumns === "function"
            ? global.TruckFlowGetColumns("historyTableBody")
            : [
                "RowID", "RampCategory", "RampID", "Ramp", "RampState",
                "LocID", "LocName", "RouteName", "RouteType", "TruckID",
                "TruckType", "Driver", "BoxID", "PlombaID", "Flow",
                "FlowState", "GateTime", "Date", "Time", "Comment"
            ];

        const frag = document.createDocumentFragment();
        state.historyRows.forEach(function (row) {
            const tr = document.createElement("tr");
            cols.forEach(function (col) {
                const td = document.createElement("td");
                td.textContent = String(row[col] ?? "");
                tr.appendChild(td);
            });
            frag.appendChild(tr);
        });
        tbody.replaceChildren(frag);

        if (global.TruckFlowTruckHistory && typeof global.TruckFlowTruckHistory.setCount === "function") {
            global.TruckFlowTruckHistory.setCount(state.historyRows.length);
        }
    }

    function clearRampRow(rowId, setFlowStateReady) {
        const row = findRowById(rowId);
        if (!row) return;

        const snapshot = Object.assign({}, row);
        DATA_FIELDS.forEach(function (k) { row[k] = ""; });
        row.RampState = "Free";
        row.FlowState = setFlowStateReady ? "Ready!" : "";

        pushToHistory(
            snapshot,
            setFlowStateReady ? "Pipa (Ready!)" : "Kuka (Deleted)",
            setFlowStateReady ? "Ready!" : snapshot.FlowState
        );

        refreshAllTables();
    }

    function createActionIcons(rowId) {
        const wrap = document.createElement("span");
        wrap.className = "tf-row-actions tf-row-actions--inline";

        const trashBtn = document.createElement("button");
        trashBtn.type = "button";
        trashBtn.className = "tf-row-icon-btn tf-row-icon-btn--trash";
        trashBtn.title = "Adatok törlése";
        trashBtn.textContent = "🗑";
        trashBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            clearRampRow(rowId, false);
        });

        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = "tf-row-icon-btn tf-row-icon-btn--ok";
        okBtn.title = "Törlés + FlowState: Ready!";
        okBtn.textContent = "✓";
        okBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            clearRampRow(rowId, true);
        });

        wrap.appendChild(trashBtn);
        wrap.appendChild(okBtn);
        return wrap;
    }

    function decorateRampRows() {
        if (state.decorating) return;
        state.decorating = true;

        try {
            RAMP_TBODY_IDS.forEach(function (tbodyId) {
                const tbody = document.getElementById(tbodyId);
                if (!tbody) return;

                const table = tbody.closest("table");
                const oldTh = table && table.querySelector("thead tr .tf-action-th");
                if (oldTh) oldTh.remove();

                const rowIdColIdx = findRowIdColumnIndex(table);
                markRowIdColumn(table, rowIdColIdx);

                tbody.querySelectorAll("tr").forEach(function (tr) {
                    const oldTd = tr.querySelector(".tf-row-action-cell");
                    if (oldTd) oldTd.remove();
                    const oldOverlay = tr.querySelector(".tf-row-actions-overlay");
                    if (oldOverlay) oldOverlay.remove();

                    const rowId = resolveRowId(tr);
                    const row = findRowById(rowId);
                    const hasData = hasRampData(row);
                    tr.dataset.hasRampData = hasData ? "1" : "0";

                    const rowIdCell = tr.cells && tr.cells[rowIdColIdx];
                    if (!rowIdCell) return;

                    rowIdCell.classList.add("tf-rowid-cell");
                    const existing = rowIdCell.querySelector(".tf-row-actions--inline");
                    if (!hasData) {
                        rowIdCell.classList.remove("tf-has-inline-actions");
                        if (existing) existing.remove();
                        return;
                    }

                    rowIdCell.classList.add("tf-has-inline-actions");
                    if (!existing) {
                        rowIdCell.prepend(createActionIcons(rowId));
                    }
                });
            });
        } finally {
            state.decorating = false;
        }
    }

    function refreshAllTables() {
        if (global.TruckFlowMainRamp && typeof global.TruckFlowMainRamp.render === "function") {
            global.TruckFlowMainRamp.render();
        }
        decorateRampRows();
        requestAnimationFrame(decorateRampRows);
    }

    function handleAdd() {
        const row = findRowById(state.currentRowId);
        if (!row) return;

        const backdrop = document.getElementById(CONFIG.modalId);
        backdrop.querySelectorAll("[data-field]").forEach(function (input) {
            const key = input.getAttribute("data-field");
            if (READONLY_FIELDS.indexOf(key) === -1) {
                row[key] = input.value.trim();
            }
        });
        row.RampState = "Occupied";

        pushToHistory(row, "Add");
        refreshAllTables();
        closeModal();
    }

    function handleMove() {
        const sourceRow = findRowById(state.currentRowId);
        if (!sourceRow) return;

        const moveInput = document.getElementById("ed_MoveTarget");
        const targetCode = moveInput ? moveInput.value.trim() : "";
        if (!targetCode) {
            showAlert("Add meg a cél RampID-t vagy rámpakódot a Move művelethez!", "warn");
            return;
        }

        const targetRow = findRowByRampId(targetCode);
        if (!targetRow) {
            showAlert("Nem található ilyen cél rámpa: " + targetCode, "warn");
            return;
        }
        if (normalizeId(targetRow.RowID) === normalizeId(sourceRow.RowID)) {
            showAlert("A cél rámpa nem egyezhet a forrás rámpával!", "warn");
            return;
        }
        if (hasRampData(targetRow)) {
            showAlert("A cél rámpán (" + targetRow.Ramp + ") már van adat, nem írható felül!", "warn");
            return;
        }

        const snapshot = Object.assign({}, sourceRow);
        DATA_FIELDS.concat(["FlowState"]).forEach(function (k) {
            targetRow[k] = sourceRow[k];
            sourceRow[k] = "";
        });
        targetRow.RampState = "Occupied";
        sourceRow.RampState = "Free";

        pushToHistory(snapshot, "Move -> " + targetRow.Ramp);
        refreshAllTables();
        closeModal();
    }

    function bindModalEvents(backdrop) {
        document.getElementById("rampEditorCloseBtn").addEventListener("click", closeModal);
        document.getElementById("rampEditorCancelBtn").addEventListener("click", closeModal);
        document.getElementById("rampEditorAddBtn").addEventListener("click", handleAdd);
        document.getElementById("rampEditorMoveBtn").addEventListener("click", handleMove);

        const moveInput = document.getElementById("ed_MoveTarget");
        if (moveInput) {
            moveInput.addEventListener("focus", renderMoveDropdown);
            moveInput.addEventListener("click", renderMoveDropdown);
            moveInput.addEventListener("input", renderMoveDropdown);
            moveInput.addEventListener("keydown", function (ev) {
                const dd = document.getElementById(CONFIG.dropdownId);
                const isOpen = dd && dd.classList.contains("is-open");
                if (ev.key === "ArrowDown") {
                    ev.preventDefault();
                    if (!isOpen) {
                        renderMoveDropdown();
                    } else if (state.moveMatches.length) {
                        state.moveActiveIndex = (state.moveActiveIndex + 1) % state.moveMatches.length;
                        updateMoveActiveOption();
                    }
                } else if (ev.key === "ArrowUp" && isOpen && state.moveMatches.length) {
                    ev.preventDefault();
                    state.moveActiveIndex = (state.moveActiveIndex - 1 + state.moveMatches.length) % state.moveMatches.length;
                    updateMoveActiveOption();
                } else if (ev.key === "Enter" && isOpen && state.moveActiveIndex >= 0) {
                    ev.preventDefault();
                    selectMoveRow(state.moveMatches[state.moveActiveIndex]);
                } else if (ev.key === "Escape" && isOpen) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    closeMoveDropdown();
                }
            });
        }

        const editorBody = backdrop.querySelector(".tf-editor-body");
        if (editorBody) {
            editorBody.addEventListener("scroll", positionMoveDropdown);
        }

        window.addEventListener("resize", positionMoveDropdown);

        backdrop.addEventListener("click", function (ev) {
            if (ev.target === backdrop) {
                closeModal();
            } else if (!ev.target.closest(".tf-editor-move-wrap") && !ev.target.closest("#" + CONFIG.dropdownId)) {
                closeMoveDropdown();
            }
        });

        document.addEventListener("keydown", function (ev) {
            if (ev.key === "Escape" && backdrop.classList.contains("is-open")) {
                const dd = document.getElementById(CONFIG.dropdownId);
                if (dd && dd.classList.contains("is-open")) {
                    closeMoveDropdown();
                } else {
                    closeModal();
                }
            }
        });
    }

    function bindRowClicks() {
        if (document.body.dataset.tfEditorBound === "1") return;
        document.body.dataset.tfEditorBound = "1";

        document.addEventListener("click", function (ev) {
            if (ev.target.closest(".tf-row-icon-btn")) return;
            const tr = ev.target.closest("tbody tr");
            if (!tr) return;
            const tbody = tr.closest("tbody");
            if (!tbody) return;
            const isRampTbody =
                RAMP_TBODY_IDS.indexOf(tbody.id) !== -1 ||
                Boolean(tr.dataset.rowId && tr.closest(".tf-ramp-tile"));
            if (!isRampTbody) return;
            const rowId = resolveRowId(tr);
            if (rowId) openModal(rowId);
        });

        document.addEventListener("click", function (ev) {
            if (ev.target && ev.target.closest("#clearHistoryBtn")) {
                state.historyRows = [];
                renderHistoryTable();
            }
        });
    }

    function watchTables() {
        if (!document.body || document.body.dataset.tfEditorObserved === "1") return;
        document.body.dataset.tfEditorObserved = "1";

        const observer = new MutationObserver(function () {
            if (state.decorating) return;
            decorateRampRows();
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    function boot() {
        ensureCss(CONFIG.cssUrl);
        bindRowClicks();
        decorateRampRows();
        watchTables();
    }

    global.TruckFlowRampEditor = {
        open: openModal,
        close: closeModal,
        clearRow: clearRampRow,
        refresh: decorateRampRows,
        getHistory: function () { return state.historyRows.slice(); }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
