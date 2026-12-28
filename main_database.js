(function () {
    "use strict";

    const REQUIRED_FILE_NAME = "main_dtbs.txt";

    // A txt fájl és a táblázatok 19 oszlopa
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

    const REQUIRED_HEADER_COLUMNS = ["RowID", "RampCategory", "RampID", "Ramp", "RampState"];

    const SITE_RANGE = 40; // X01-X40 és D01-D40

    let fileInputEl = null;

    function setStartupStatus(message, isError = false) {
        const statusEl = document.getElementById("startupStatus");
        if (statusEl) {
            statusEl.textContent = message;
            statusEl.style.color = isError ? "#d93025" : "#188038";
        }
    }

    function showMainDbError(detail = "") {
        const msg = "Error MainDataBase!";
        setStartupStatus(detail ? `${msg} (${detail})` : msg, true);
        alert(detail ? `${msg}\n${detail}` : msg);
    }

    function stripBom(str) {
        return str.replace(/^\uFEFF/, "");
    }

    function detectDelimiter(headerLine) {
        if (headerLine.includes(";")) return ";";
        if (headerLine.includes("\t")) return "\t";
        return ";";
    }

    function pad2(num) {
        return String(num).padStart(2, "0");
    }

    function createEmptyRecord(overrides) {
        const rec = {};
        RAMP_COLUMNS.forEach((col) => {
            rec[col] = "";
        });
        return Object.assign(rec, overrides);
    }

    function parseMainDatabaseTxt(text) {
        const cleanText = stripBom(text);
        const lines = cleanText
            .replace(/\r\n/g, "\n")
            .replace(/\r/g, "\n")
            .split("\n")
            .map((l) => l.trim())
            .filter((l) => l.length > 0);

        if (lines.length < 2) {
            return { ok: false, reason: "Üres fájl vagy hiányzó adatsor" };
        }

        const delimiter = detectDelimiter(lines[0]);
        const headers = lines[0].split(delimiter).map((h) => stripBom(h).trim());

        const headerMap = {};
        headers.forEach((h, idx) => {
            headerMap[h.toLowerCase()] = idx;
        });

        const missingCols = REQUIRED_HEADER_COLUMNS.filter(
            (col) => !(col.toLowerCase() in headerMap)
        );

        if (missingCols.length > 0) {
            return {
                ok: false,
                reason: `Hiányzó oszlop: ${missingCols.join(", ")}`
            };
        }

        const rows = [];
        for (let i = 1; i < lines.length; i++) {
            const cells = lines[i].split(delimiter).map((c) => c.trim());
            const record = {};

            RAMP_COLUMNS.forEach((col) => {
                const idx = headerMap[col.toLowerCase()];
                record[col] = idx !== undefined && idx < cells.length ? cells[idx] : "";
            });

            rows.push(record);
        }

        return { ok: true, rows };
    }

    function getTargetTbodyId(rampCategory) {
        const cat = (rampCategory || "").trim().toLowerCase();
        if (cat === "xdsite" || cat.includes("xd") || cat.includes("special") || cat.includes("külön")) {
            return "specialRampTable";
        }
        if (cat === "xsite" || cat.startsWith("x")) {
            return "xRampTable";
        }
        if (cat === "dsite" || cat.startsWith("d")) {
            return "dRampTable";
        }
        return "specialRampTable";
    }

    function buildRowElement(record) {
        const tr = document.createElement("tr");
        tr.dataset.rowid = record.RowID || "";
        tr.dataset.rampid = record.RampID || "";

        RAMP_COLUMNS.forEach((col) => {
            const td = document.createElement("td");
            td.textContent = record[col] ?? "";
            tr.appendChild(td);
        });
        return tr;
    }

    function renderTbody(tbodyId, records) {
        const tbody = document.getElementById(tbodyId);
        if (!tbody) return;

        tbody.innerHTML = "";
        records.forEach((rec) => {
            tbody.appendChild(buildRowElement(rec));
        });
    }

    // X01-X40 és D01-D40 feltöltése a txt adataival, hiányzóknál alapértelmezett Free sorral
    function buildFullSiteList(existingRows, prefix, categoryName, idOffset, startRowId) {
        const byRampName = new Map();
        existingRows.forEach((rec) => {
            if (rec.Ramp) {
                byRampName.set(rec.Ramp.trim().toUpperCase(), rec);
            }
        });

        const result = [];
        for (let i = 1; i <= SITE_RANGE; i++) {
            const rampName = `${prefix}${pad2(i)}`;
            const existing = byRampName.get(rampName.toUpperCase());

            if (existing) {
                result.push(existing);
            } else {
                result.push(
                    createEmptyRecord({
                        RowID: String(startRowId + i - 1),
                        RampCategory: categoryName,
                        RampID: `#${idOffset + i}`,
                        Ramp: rampName,
                        RampState: "Free"
                    })
                );
            }
        }
        return result;
    }

    function updateRampSelectDropdowns(allRows) {
        const selectIds = [
            { id: "modalRampSelect", placeholder: "-- Válassz --" },
            { id: "modalMoveRampSelect", placeholder: "-- Válaszd ki a cél rámpát --" }
        ];

        selectIds.forEach(({ id, placeholder }) => {
            const select = document.getElementById(id);
            if (!select) return;

            const currentValue = select.value;
            select.innerHTML = "";

            const defaultOpt = document.createElement("option");
            defaultOpt.value = "";
            defaultOpt.textContent = placeholder;
            select.appendChild(defaultOpt);

            allRows.forEach((rec) => {
                if (!rec.Ramp && !rec.RampID) return;
                const opt = document.createElement("option");
                opt.value = rec.RampID || rec.Ramp;
                opt.textContent = rec.Ramp ? `${rec.Ramp} (${rec.RampID || "-"})` : rec.RampID;
                select.appendChild(opt);
            });

            if (currentValue) {
                select.value = currentValue;
            }
        });
    }

    function applyRowsToTables(rows) {
        const specialRows = [];
        const xTxtRows = [];
        const dTxtRows = [];

        rows.forEach((rec) => {
            const targetId = getTargetTbodyId(rec.RampCategory);
            if (targetId === "specialRampTable") {
                specialRows.push(rec);
            } else if (targetId === "xRampTable") {
                xTxtRows.push(rec);
            } else if (targetId === "dRampTable") {
                dTxtRows.push(rec);
            }
        });

        // X: 1-40 (#101-#140), D: 1-40 (#201-#240)
        const xFullRows = buildFullSiteList(xTxtRows, "X", "Xsite", 100, specialRows.length + 1);
        const dFullRows = buildFullSiteList(dTxtRows, "D", "Dsite", 200, specialRows.length + SITE_RANGE + 1);

        renderTbody("specialRampTable", specialRows);
        renderTbody("xRampTable", xFullRows);
        renderTbody("dRampTable", dFullRows);

        const allRows = [...specialRows, ...xFullRows, ...dFullRows];
        updateRampSelectDropdowns(allRows);
        syncToFirebaseIfAvailable(allRows);

        return allRows.length;
    }

    function syncToFirebaseIfAvailable(allRows) {
        if (!allRows.length) return;

        const db =
            window.db ||
            (typeof firebase !== "undefined" && firebase.apps && firebase.apps.length
                ? firebase.database()
                : null);

        if (!db || typeof db.ref !== "function") return;

        const payload = {};
        allRows.forEach((rec) => {
            const fbKey = (rec.RowID || rec.RampID || "").replace(/[.#$[\]/]/g, "_");
            if (!fbKey) return;
            payload[`ramps/${fbKey}`] = {
                ...rec,
                updatedAt: new Date().toISOString()
            };
        });

        db.ref().update(payload).catch((err) => {
            console.warn("Firebase szinkronizálási hiba:", err);
        });
    }

    function createHiddenFileInput() {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".txt,text/plain";
        input.id = "mainDatabaseFileInput";
        input.style.display = "none";

        input.addEventListener("change", function () {
            const file = input.files && input.files[0];
            input.value = "";

            if (!file) {
                showMainDbError("Nincs fájl kiválasztva");
                return;
            }

            if (file.name.trim().toLowerCase() !== REQUIRED_FILE_NAME) {
                showMainDbError(`Csak ${REQUIRED_FILE_NAME} tölthető fel`);
                return;
            }

            const reader = new FileReader();
            reader.onload = function (ev) {
                const content = typeof ev.target.result === "string" ? ev.target.result : "";
                const parsed = parseMainDatabaseTxt(content);

                if (!parsed.ok) {
                    showMainDbError(parsed.reason);
                    return;
                }

                const totalCount = applyRowsToTables(parsed.rows);
                if (totalCount === 0) {
                    showMainDbError("Egyetlen rámpa sem lett frissítve");
                    return;
                }

                setStartupStatus(`Main_DTBS.txt betöltve (${totalCount} rámpa)`);
            };

            reader.onerror = function () {
                showMainDbError("Fájlolvasási hiba");
            };

            reader.readAsText(file, "UTF-8");
        });

        document.body.appendChild(input);
        return input;
    }

    function initStartupMainDatabase() {
        const startupBtn = document.getElementById("startupBtn");
        if (!startupBtn) return;

        fileInputEl = document.getElementById("mainDatabaseFileInput") || createHiddenFileInput();

        startupBtn.addEventListener("click", function () {
            setStartupStatus("Várakozás a Main_DTBS.txt fájlra...");
            fileInputEl.click();
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initStartupMainDatabase);
    } else {
        initStartupMainDatabase();
    }
})();
