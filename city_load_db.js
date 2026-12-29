(function (global) {
    "use strict";

    var CONFIG = {
        fileInputId: "cityDbFileInput",
        targetFileName: "city_car_fix_DTBS.txt",
        allBtnId: "cityFixCarSetAllBtn"
    };

    // A fájl oszlopai -> modell mezők
    var FIELD_MAP = {
        routename: "RouteName",
        routetype: "RouteType",
        truckid: "TruckID",
        trucktype: "TruckType",
        flow: "Flow",
        comment: "Comment"
    };

    var DATA_FIELDS = [
        "LocID", "LocName", "RouteName", "RouteType", "TruckID", "TruckType",
        "Driver", "BoxID", "PlombaID", "Flow", "FlowState", "GateTime",
        "Date", "Time", "Comment"
    ];

    function notify(message, type) {
        var s = global.TruckFlowStatus;
        if (!s) return;
        var fn = {
            ok: s.ok,
            warn: s.warn,
            error: s.err,
            err: s.err,
            info: s.info
        }[type] || s.info;
        if (typeof fn === "function") fn(message);
    }

    function pad2(n) { return n < 10 ? "0" + n : String(n); }

    function getCurrentDateStr() {
        var now = new Date();
        return now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
    }

    function getCurrentTimeStr() {
        var now = new Date();
        return pad2(now.getHours()) + ":" + pad2(now.getMinutes()) + ":" + pad2(now.getSeconds());
    }

    function normalizeKey(val) { return String(val || "").trim().toUpperCase(); }
    function normalizeHeader(val) { return String(val || "").replace(/^\uFEFF/, "").trim().toLowerCase(); }

    function detectDelimiter(headerLine) {
        var semi = (headerLine.match(/;/g) || []).length;
        var tab = (headerLine.match(/\t/g) || []).length;
        var comma = (headerLine.match(/,/g) || []).length;
        if (semi >= tab && semi >= comma && semi > 0) return ";";
        if (tab >= comma && tab > 0) return "\t";
        return ",";
    }

    function parseDelimitedText(rawText) {
        var text = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        var lines = text.split("\n").filter(function (l) { return l.trim() !== ""; });
        if (!lines.length) return [];

        var delimiter = detectDelimiter(lines[0]);
        var headers = lines[0].split(delimiter).map(function (h) { return h.replace(/^\uFEFF/, "").trim(); });
        var normHeaders = headers.map(normalizeHeader);

        var rows = [];
        for (var i = 1; i < lines.length; i++) {
            var cells = lines[i].split(delimiter);
            var row = {};
            var hasAny = false;
            for (var c = 0; c < headers.length; c++) {
                var key = normHeaders[c] || ("col_" + c);
                var val = cells[c] !== undefined ? String(cells[c]).trim() : "";
                if (val !== "") hasAny = true;
                row[key] = val;
            }
            if (hasAny) rows.push(row);
        }
        return rows;
    }

    function getModelRows() {
        return Array.isArray(global.TruckFlowMainDatabaseRows) ? global.TruckFlowMainDatabaseRows : [];
    }

    function renderRamps() {
        if (global.TruckFlowMainRamp && typeof global.TruckFlowMainRamp.render === "function") {
            global.TruckFlowMainRamp.render();
        }
    }

    // Az adatot a modellbe írja, majd a táblákat a modellből rendereli újra.
    // A fájlban nem szereplő rámpák üresre kerülnek (a korábbi "ALL" viselkedés szerint).
    function applyRowsToModel(parsedRows) {
        var dateStr = getCurrentDateStr();
        var timeStr = getCurrentTimeStr();

        var recordByRamp = {};
        parsedRows.forEach(function (r) {
            var k = normalizeKey(r.ramp);
            if (k) recordByRamp[k] = r;
        });

        var matchedRamps = {};
        var matchedCount = 0;

        getModelRows().forEach(function (row) {
            var key = normalizeKey(row.Ramp);
            var rec = recordByRamp[key];

            DATA_FIELDS.forEach(function (f) { row[f] = ""; });

            if (!rec) {
                row.RampState = "Free";
                return;
            }

            matchedCount++;
            matchedRamps[key] = true;

            Object.keys(FIELD_MAP).forEach(function (col) {
                row[FIELD_MAP[col]] = rec[col] || "";
            });
            row.RampState = "Occupied";
            row.Date = dateStr;
            row.Time = timeStr;
        });

        renderRamps();

        var missing = Object.keys(recordByRamp).filter(function (k) { return !matchedRamps[k]; });

        try {
            global.dispatchEvent(new CustomEvent("truckflow:city-db-loaded", {
                detail: { matchedCount: matchedCount, totalFileRows: parsedRows.length, missingRamps: missing, date: dateStr, time: timeStr }
            }));
        } catch (err) {}

        if (matchedCount === 0) notify("Egyetlen rámpa sem egyezett a " + CONFIG.targetFileName + " fájlból.", "error");
        else if (missing.length > 0) notify("CITY DB [ALL] betöltve (" + matchedCount + " rámpa). Hiányzó: " + missing.join(", "), "warn");
        else notify("CITY DB [ALL] betöltve (" + matchedCount + " rámpa frissítve).", "ok");

        return { matched: matchedCount, totalFileRows: parsedRows.length, missing: missing };
    }

    function handleFile(file) {
        if (!file) return;
        if (file.name !== CONFIG.targetFileName) {
            notify("Figyelem: nem a " + CONFIG.targetFileName + " fájl lett kiválasztva (" + file.name + ").", "warn");
        }
        var reader = new FileReader();
        reader.onload = function (ev) {
            var rows = parseDelimitedText(ev && ev.target ? ev.target.result : "");
            if (!rows.length) {
                notify("A " + file.name + " fájl üres vagy érvénytelen.", "error");
                return;
            }
            applyRowsToModel(rows);
        };
        reader.onerror = function () { notify("Hiba a " + file.name + " fájl olvasása közben.", "error"); };
        reader.readAsText(file, "UTF-8");
    }

    function ensureFileInput() {
        var input = document.getElementById(CONFIG.fileInputId);
        if (!input) {
            input = document.createElement("input");
            input.type = "file";
            input.id = CONFIG.fileInputId;
            input.accept = ".txt,.csv,text/plain";
            input.style.display = "none";
            document.body.appendChild(input);
        }
        if (input.dataset.cityBound !== "1") {
            input.dataset.cityBound = "1";
            input.addEventListener("change", function (ev) {
                var file = ev.target && ev.target.files && ev.target.files[0];
                if (file) { handleFile(file); ev.target.value = ""; }
            });
        }
        return input;
    }

    function openPicker() { ensureFileInput().click(); }

    function boot() {
        if (!document.body) return;
        ensureFileInput();
        // Event delegation: a gomb akkor is működik, ha a menü újrarenderelődik.
        document.addEventListener("click", function (ev) {
            var btn = ev.target && ev.target.closest ? ev.target.closest("#" + CONFIG.allBtnId) : null;
            if (!btn) return;
            ev.preventDefault();
            openPicker();
        });
    }

    global.CityLoadDB = {
        pickFile: openPicker,
        loadFile: handleFile,
        loadText: function (text) { return applyRowsToModel(parseDelimitedText(text)); },
        // Nincs külön DOM-visszaírás: a táblák a modellből jönnek, így elég újrarenderelni.
        reapply: renderRamps,
        rebind: function () {}
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
})(window);