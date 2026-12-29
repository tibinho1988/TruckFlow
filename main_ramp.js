(function (global) {
    "use strict";

    const RAMP_TARGETS = [
        {
            tbodyId: "specialRampTable",
            schemaKey: "specialRampTable",
            categories: ["xdsite", "other"]
        },
        {
            tbodyId: "xRampTable",
            schemaKey: "xRampTable",
            categories: ["xsite"]
        },
        {
            tbodyId: "dRampTable",
            schemaKey: "dRampTable",
            categories: ["dsite"]
        }
    ];

    let scheduled = false;

    function normalizeCategory(row) {
        return String((row && row.RampCategory) || "").trim().toLowerCase();
    }

    function getRowsForCategories(categories) {
        const rows = Array.isArray(global.TruckFlowMainDatabaseRows)
            ? global.TruckFlowMainDatabaseRows
            : [];
        const allowed = new Set(categories.map(function (c) { return c.toLowerCase(); }));
        return rows.filter(function (row) {
            return allowed.has(normalizeCategory(row));
        });
    }

    function getColumns(schemaKey) {
        if (typeof global.TruckFlowGetColumns === "function") {
            const cols = global.TruckFlowGetColumns(schemaKey);
            if (Array.isArray(cols) && cols.length > 0) return cols;
        }
        return [
            "RowID", "RampCategory", "RampID", "Ramp", "RampState",
            "LocID", "LocName", "RouteName", "RouteType", "TruckID",
            "TruckType", "Driver", "BoxID", "PlombaID", "Flow",
            "FlowState", "GateTime", "Date", "Time", "Comment"
        ];
    }

    function renderRampTbody(target) {
        const tbody = document.getElementById(target.tbodyId);
        if (!tbody) return;

        const cols = getColumns(target.schemaKey);
        const rows = getRowsForCategories(target.categories);
        const fragment = document.createDocumentFragment();

        rows.forEach(function (row) {
            const tr = document.createElement("tr");
            tr.dataset.rowId = String(row.RowID ?? "");
            tr.dataset.rampId = String(row.RampID ?? "");
            tr.dataset.rampCategory = String(row.RampCategory ?? "");

            cols.forEach(function (colName) {
                const td = document.createElement("td");
                const val = row[colName] ?? "";
                td.textContent = String(val);
                td.dataset.colName = colName;
                if (colName === "RampState") {
                    const st = String(val).trim().toLowerCase();
                    if (st) td.classList.add("is-state-" + st);
                }
                tr.appendChild(td);
            });

            fragment.appendChild(tr);
        });

        tbody.replaceChildren(fragment);
    }

    function renderAllRamps() {
        RAMP_TARGETS.forEach(renderRampTbody);
    }

    function scheduleRender() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(function () {
            scheduled = false;
            renderAllRamps();
        });
    }

    function watchRampTbodies() {
        if (!document.body || document.body.dataset.tfMainRampObserved === "1") return;
        document.body.dataset.tfMainRampObserved = "1";

        const observer = new MutationObserver(function (mutations) {
            for (let i = 0; i < mutations.length; i++) {
                const m = mutations[i];
                if (m.type === "childList" && m.addedNodes.length > 0) {
                    const hasRampNode = Array.from(m.addedNodes).some(function (n) {
                        if (!(n instanceof HTMLElement)) return false;
                        return (
                            n.id === "specialRampTable" ||
                            n.id === "xRampTable" ||
                            n.id === "dRampTable" ||
                            Boolean(n.querySelector && n.querySelector("#specialRampTable, #xRampTable, #dRampTable"))
                        );
                    });
                    if (hasRampNode) {
                        scheduleRender();
                        break;
                    }
                }
            }
        });

        observer.observe(document.body, { childList: true, subtree: true });
    }

    global.TruckFlowMainRamp = {
        render: renderAllRamps,
        getRows: function (key) {
            const k = String(key || "").toLowerCase();
            if (k === "other" || k === "specialramptable" || k === "xdsite") {
                return getRowsForCategories(["xdsite", "other"]);
            }
            if (k === "xsite" || k === "xramptable") {
                return getRowsForCategories(["xsite"]);
            }
            if (k === "dsite" || k === "dramptable") {
                return getRowsForCategories(["dsite"]);
            }
            return [];
        }
    };

    function boot() {
        renderAllRamps();
        watchRampTbodies();
    }

    document.addEventListener("truckflow:schema-ready", renderAllRamps);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
