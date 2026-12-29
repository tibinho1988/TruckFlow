(function (global) {
    "use strict";

    const CONFIG = {
        cssUrl: "ramp_table_schema.css"
    };

    const ALIASES = {
        specialramptable: "specialRampTable",
        otherramps: "specialRampTable",
        otherrampsbody: "specialRampTable",
        xramptable: "xRampTable",
        "x-site": "xRampTable",
        xsitebody: "xRampTable",
        dramptable: "dRampTable",
        "d-site": "dRampTable",
        dsitebody: "dRampTable",
        historytablebody: "historyTableBody",
        truckhistorybody: "historyTableBody",
        truckhistorycardbody: "historyTableBody",
        history: "historyTableBody",
        logtablebody: "logTableBody",
        eventlogbody: "logTableBody",
        eventlog: "logTableBody"
    };

    const TARGETS = [
        { hostId: "otherRampsBody", tbodyId: "specialRampTable", schemaKey: "specialRampTable" },
        { hostId: "xSiteBody", tbodyId: "xRampTable", schemaKey: "xRampTable" },
        { hostId: "dSiteBody", tbodyId: "dRampTable", schemaKey: "dRampTable" },
        { hostId: "truckHistoryBody", tbodyId: "historyTableBody", schemaKey: "historyTableBody" },
        { hostId: "eventLogBody", tbodyId: "logTableBody", schemaKey: "logTableBody" }
    ];

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-ramp-schema-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.rampSchemaCss = href;
        document.head.appendChild(link);
    }

    function resolveKey(tableKey) {
        const defs = global.TruckFlowTableDefs || {};
        const raw = String(tableKey || "").trim();
        if (defs[raw]) return raw;
        return ALIASES[raw.toLowerCase()] || raw;
    }

    function getColumns(tableKey) {
        const defs = global.TruckFlowTableDefs || {};
        const list = defs[resolveKey(tableKey)];
        if (!Array.isArray(list)) return [];
        return list
            .filter(function (c) { return c && c.view !== false && c.colName; })
            .slice()
            .sort(function (a, b) { return (a.sortId ?? 9999) - (b.sortId ?? 9999); })
            .map(function (c) { return c.colName; });
    }

    function getColumnMap(tableKey) {
        const cols = getColumns(tableKey);
        const map = {};
        cols.forEach(function (name, idx) {
            map[name.toLowerCase()] = idx;
        });
        return map;
    }

    function ensureTableStructure(hostId, tbodyId) {
        let tbody = document.getElementById(tbodyId);
        if (tbody) return tbody;

        const host = document.getElementById(hostId);
        if (!host) return null;

        let wrap = host.querySelector(".tf-schema-table-wrap");
        if (!wrap) {
            wrap = document.createElement("div");
            wrap.className = "tf-schema-table-wrap";
            host.appendChild(wrap);
        }

        let table = wrap.querySelector("table.tf-schema-table");
        if (!table) {
            table = document.createElement("table");
            table.className = "tf-schema-table";
            table.dataset.schemaKey = tbodyId;
            wrap.appendChild(table);
        }

        let thead = table.querySelector("thead");
        if (!thead) {
            thead = document.createElement("thead");
            table.appendChild(thead);
        }

        tbody = document.createElement("tbody");
        tbody.id = tbodyId;
        table.appendChild(tbody);
        return tbody;
    }

    function renderHeadersForTbody(tbodyId, schemaKey, hostId) {
        const tbody = ensureTableStructure(hostId || tbodyId, tbodyId);
        const table = tbody ? tbody.closest("table") : null;
        if (!table) return;

        let thead = table.querySelector("thead");
        if (!thead) {
            thead = document.createElement("thead");
            table.prepend(thead);
        }

        const cols = getColumns(schemaKey || tbodyId);
        const tr = document.createElement("tr");
        cols.forEach(function (colName, idx) {
            const th = document.createElement("th");
            th.textContent = colName;
            th.dataset.colName = colName;
            th.dataset.colIndex = String(idx);
            tr.appendChild(th);
        });
        thead.replaceChildren(tr);
    }

    let applyScheduled = false;

    function applyAll() {
        ensureCss(CONFIG.cssUrl);

        TARGETS.forEach(function (t) {
            renderHeadersForTbody(t.tbodyId, t.schemaKey, t.hostId);
        });

        global.TruckFlowSchemaLoaded = true;
        document.dispatchEvent(new CustomEvent("truckflow:schema-ready"));
    }

    function scheduleApply() {
        if (applyScheduled) return;
        applyScheduled = true;
        requestAnimationFrame(function () {
            applyScheduled = false;
            applyAll();
        });
    }

function missingSlot() {
    return TARGETS.some(function (t) {
        return !document.getElementById(t.tbodyId) && document.getElementById(t.hostId);
    });
}

function watchSlots() {
    if (!document.body || document.body.dataset.tfSchemaObserved === "1") return;
    document.body.dataset.tfSchemaObserved = "1";

    const observer = new MutationObserver(function () {
        // Csak akkor alkalmazzuk újra a sémát, ha hiányzik egy tbody.
        // Így a saját DOM-módosításaink nem indítanak újabb kört.
        if (missingSlot()) scheduleApply();
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

    global.TruckFlowGetColumns = getColumns;
    global.TruckFlowGetColumnMap = getColumnMap;
    global.TruckFlowRenderTableHeaders = renderHeadersForTbody;
    global.TruckFlowReloadSchema = applyAll;

    function boot() {
        applyAll();
        watchSlots();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
