/* ============================================================
   TRUCK IMPORT DATA
   TXT ADATBÁZIS + AUTOMATIKUS MEZŐKITÖLTÉS + MENTÉS
   Firebase Realtime Database + Helyi adatbázis
   ============================================================ */

(function () {
    "use strict";

    const DB_PATH = "truckImportData";
    const ADMIN_EMAILS = [
        "tibinho1988@gmail.com",
        "tibor.kovacs@raben-group.com"
    ];

    const FIELD_IDS = {
        ImportName: "truckDataImportName",
        Driver: "truckDataDriver",
        TruckID: "truckDataTruckID",
        KontenerID: "truckDataKontenerID",
        PlombaID: "truckDataPlombaID",
        Flow: "truckDataFlow"
    };

    const RAMP_TABLE_IDS = ["specialRampTable", "xRampTable", "dRampTable"];

    let codesDatabase = {};
    let databaseAvailable = false;
    let isAdmin = false;
    let currentUser = null;
    let generatedId = null;
    let lastProcessedCode = "";
    let dbRef = null;
    let isLocalMode = false;
    let processingCode = "";
    let isListening = false;

    function el(id) {
        return document.getElementById(id);
    }

    function setStatus(message, isError) {
        const status = el("truckDatabaseStatus");
        if (!status) return;

        status.textContent = message;
        status.style.color = isError ? "#dc2626" : "#15803d";
    }

    function normalizeRampLookup(raw) {
        return String(raw || "")
            .trim()
            .replace(/^#+/, "")
            .trim()
            .toLowerCase();
    }

    function sanitizeFirebaseKey(raw) {
        const cleaned = String(raw || "")
            .trim()
            .replace(/^#+/, "")
            .replace(/[.#$[\]/]/g, "_")
            .trim();
        return cleaned || "unknown_ramp";
    }

    function closeTruckDataModal() {
        const modal = el("truckDataModal");
        if (!modal) return;
        modal.style.display = "none";
        modal.classList.add("hidden");
    }

    function getDatabaseInstance() {
        if (typeof db !== "undefined" && db && typeof db.ref === "function") {
            return db;
        }
        if (window.db && typeof window.db.ref === "function") {
            return window.db;
        }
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

    function hasAuthSession() {
        if (isLocalMode) return true;
        if (typeof firebase === "undefined" || typeof firebase.auth !== "function") {
            return false;
        }
        return Boolean(firebase.auth().currentUser);
    }

    function updateControls() {
        const codeInput = el("truckDataCode");
        const uploadButton = el("uploadTruckDatabaseBtn");

        if (codeInput) {
            codeInput.disabled = !databaseAvailable;
            codeInput.placeholder = databaseAvailable
                ? "Írd be a kódot..."
                : "Először töltsd fel az adatbázist...";
        }

        if (uploadButton) {
            uploadButton.disabled = !isAdmin;
            uploadButton.style.display = isAdmin ? "" : "none";
        }
    }

    function formatDateTime(date) {
        const pad = value => String(value).padStart(2, "0");

        return (
            date.getFullYear() + "." +
            pad(date.getMonth() + 1) + "." +
            pad(date.getDate()) + " " +
            pad(date.getHours()) + ":" +
            pad(date.getMinutes())
        );
    }

    function formatFirebaseError(error) {
        if (!error) return "Ismeretlen adatbázis hiba!";
        const code = String(error.code || "").toUpperCase();
        if (code.includes("PERMISSION_DENIED")) {
            return "PERMISSION_DENIED: Nincs jogosultság a truckImportData ághoz.";
        }
        return error.message || "Adatbázis hiba!";
    }

    function ensureRampPreviewElement(rampInput) {
        if (!rampInput) return null;
        let preview = el("truckDataRampNamePreview");
        if (preview) return preview;

        preview = document.createElement("span");
        preview.id = "truckDataRampNamePreview";
        preview.style.cssText =
            "display:inline-block;margin-top:6px;padding:3px 10px;border-radius:6px;" +
            "font-size:16px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;" +
            "background:rgba(15,23,42,0.85);border:1px solid rgba(94,234,212,0.45);";

        if (rampInput.parentElement) {
            rampInput.parentElement.appendChild(preview);
        }
        return preview;
    }

    function findRampMatchInTables(rawRampId) {
        const target = normalizeRampLookup(rawRampId);
        if (!target) return null;

        for (let t = 0; t < RAMP_TABLE_IDS.length; t += 1) {
            const tbody = el(RAMP_TABLE_IDS[t]);
            if (!tbody) continue;
            const table = tbody.closest("table");
            if (!table) continue;

            const headers = Array.from(table.querySelectorAll("thead th")).map(th =>
                th.textContent.trim().toLowerCase()
            );
            const idxRampId = headers.indexOf("rampid");
            const idxRamp = headers.indexOf("ramp");

            const rows = Array.from(tbody.querySelectorAll("tr"));
            for (let r = 0; r < rows.length; r += 1) {
                const tr = rows[r];
                const tds = tr.querySelectorAll("td");
                const cellRampId = idxRampId !== -1 && tds[idxRampId]
                    ? normalizeRampLookup(tds[idxRampId].textContent)
                    : "";
                const cellRamp = idxRamp !== -1 && tds[idxRamp]
                    ? normalizeRampLookup(tds[idxRamp].textContent)
                    : "";

                if (cellRampId === target || cellRamp === target) {
                    const displayName = (idxRamp !== -1 && tds[idxRamp]
                        ? tds[idxRamp].textContent
                        : tds[idxRampId] ? tds[idxRampId].textContent : ""
                    ).trim();
                    const canonicalId = (idxRampId !== -1 && tds[idxRampId]
                        ? tds[idxRampId].textContent
                        : displayName
                    ).trim();
                    return { tr, tds, headers, displayName, canonicalId };
                }
            }
        }
        return null;
    }

    function updateRampNamePreview() {
        const rampInput = el("truckDataRampID") || el("importRampIdInput");
        if (!rampInput) return;

        const preview = ensureRampPreviewElement(rampInput);
        if (!preview) return;

        const cleaned = normalizeRampLookup(rampInput.value);
        if (!cleaned) {
            preview.textContent = "";
            preview.style.display = "none";
            return;
        }

        preview.style.display = "inline-block";
        const match = findRampMatchInTables(cleaned);
        if (match) {
            const label = (match.displayName || match.canonicalId).toUpperCase();
            preview.textContent = "RÁMPA: " + label;
            preview.style.color = "#5eead4";
            preview.style.borderColor = "rgba(94,234,212,0.75)";
            preview.style.textShadow = "0 0 10px rgba(45,212,191,0.9), 0 0 22px rgba(20,184,166,0.55)";
            preview.style.boxShadow = "0 0 14px rgba(20,184,166,0.35)";
        } else {
            preview.textContent = "RÁMPA: " + cleaned.toUpperCase() + " (NINCS TALÁLAT)";
            preview.style.color = "#fde047";
            preview.style.borderColor = "rgba(250,204,21,0.75)";
            preview.style.textShadow = "0 0 10px rgba(250,204,21,0.85), 0 0 20px rgba(245,158,11,0.5)";
            preview.style.boxShadow = "0 0 14px rgba(245,158,11,0.3)";
        }
    }

    function parseTxt(content) {
        const lines = content
            .replace(/^\uFEFF/, "")
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line.length > 0);

        if (lines.length < 2) {
            throw new Error("A TXT fájl nem tartalmaz adatokat!");
        }

        const expectedHeader = [
            "Code",
            "ImportName",
            "Driver",
            "TruckID",
            "KontenerID",
            "PlombaID",
            "Flow"
        ];

        const delimiter = lines[0].includes(";") ? ";" : "\t";
        const header = lines[0]
            .split(delimiter)
            .map(value => value.replace(/^\uFEFF/, "").trim());

        if (
            header.length !== expectedHeader.length ||
            !expectedHeader.every((name, index) =>
                header[index].toLowerCase() === name.toLowerCase()
            )
        ) {
            throw new Error("Hibás fejléc! A megfelelő sorrend: " + expectedHeader.join(";"));
        }

        const result = {};
        for (let i = 1; i < lines.length; i++) {
            const columns = lines[i].split(delimiter);
            if (columns.length !== expectedHeader.length) {
                throw new Error("Hibás oszlopszám a(z) " + (i + 1) + ". sorban!");
            }
            const code = columns[0].trim();
            if (!code) continue;

            result[code] = {
                ImportName: columns[1].trim(),
                Driver: columns[2].trim(),
                TruckID: columns[3].trim(),
                KontenerID: columns[4].trim(),
                PlombaID: columns[5].trim(),
                Flow: columns[6].trim()
            };
        }

        if (Object.keys(result).length === 0) {
            throw new Error("Nem található érvényes kód a fájlban!");
        }

        return result;
    }

    function stopListeningForDatabase() {
        if (dbRef && isListening) {
            dbRef.child("codes").off("value");
        }
        isListening = false;
    }

    function listenForDatabase() {
        if (!dbRef || !hasAuthSession()) return;

        stopListeningForDatabase();
        isListening = true;

        dbRef.child("codes").on(
            "value",
            function (snapshot) {
                codesDatabase = snapshot.val() || {};
                databaseAvailable = Object.keys(codesDatabase).length > 0;
                updateControls();

                if (databaseAvailable) {
                    setStatus("Adatbázis betöltve: " + Object.keys(codesDatabase).length + " kód.", false);
                } else {
                    setStatus("Nincs feltöltött adatbázis!", true);
                }
            },
            function (error) {
                isListening = false;
                databaseAvailable = false;
                updateControls();
                setStatus(formatFirebaseError(error), true);
            }
        );
    }

    async function generateNextId() {
        if (!dbRef || !hasAuthSession()) return Date.now();

        const counterRef = dbRef.child("nextId");
        if (!isLocalMode && typeof counterRef.transaction === "function") {
            const result = await counterRef.transaction(current => (Number(current) || 0) + 1);
            if (!result.committed) throw new Error("Az ID generálása nem sikerült!");
            return result.snapshot.val();
        }

        const snapshot = await counterRef.once("value");
        const nextId = (Number(snapshot.val()) || 0) + 1;
        await counterRef.set(nextId);
        return nextId;
    }

    async function processCode() {
        const input = el("truckDataCode");
        if (!input || !databaseAvailable) return;

        const code = input.value.trim();
        if (!code) {
            lastProcessedCode = "";
            processingCode = "";
            generatedId = null;
            return;
        }

        if (code === lastProcessedCode || code === processingCode) return;

        const record = codesDatabase[code];
        if (!record) {
            lastProcessedCode = code;
            generatedId = null;
            setStatus("Ismeretlen kód: " + code, true);
            return;
        }

        processingCode = code;
        try {
            const newId = await generateNextId();
            if (input.value.trim() !== code) return;

            generatedId = newId;
            lastProcessedCode = code;

            const idInput = el("truckDataID");
            if (idInput) idInput.value = generatedId;

            Object.keys(FIELD_IDS).forEach(function (key) {
                const value = record[key];
                if (value === undefined || value === null) return;
                const cleanedValue = String(value).trim();
                if (!cleanedValue) return;
                const field = el(FIELD_IDS[key]);
                if (field) field.value = cleanedValue;
            });

            const dateInput = el("truckDataDateTime");
            if (dateInput) dateInput.value = formatDateTime(new Date());

            setStatus("Kód sikeresen betöltve: " + code, false);
        } catch (error) {
            generatedId = null;
            setStatus(formatFirebaseError(error), true);
        } finally {
            if (processingCode === code) processingCode = "";
        }
    }

    async function uploadDatabase(file) {
        if (!isAdmin) throw new Error("Nincs jogosultságod az adatbázis feltöltéséhez!");
        if (!dbRef || !hasAuthSession()) throw new Error("Nincs aktív adatbázis-kapcsolat vagy bejelentkezés!");
        if (!file) return;
        if (!file.name.toLowerCase().endsWith(".txt")) throw new Error("Csak TXT fájl tölthető fel!");

        const content = await file.text();
        const parsedData = parseTxt(content);
        await dbRef.child("codes").set(parsedData);
        setStatus("Sikeres feltöltés: " + Object.keys(parsedData).length + " kód.", false);
    }

    function applyToRampTables(payload) {
        const targetRampId = normalizeRampLookup(payload.RampID);
        if (!targetRampId) return { matched: false, rampName: "" };

        let matched = false;
        let resolvedRampName = "";
        const dtParts = (payload.DateTime || "").split(/\s+/);

        RAMP_TABLE_IDS.forEach(function (tbodyId) {
            const tbody = el(tbodyId);
            if (!tbody) return;
            const table = tbody.closest("table");
            if (!table) return;

            const headers = Array.from(table.querySelectorAll("thead th")).map(th =>
                th.textContent.trim().toLowerCase()
            );
            const idxRampId = headers.indexOf("rampid");
            const idxRamp = headers.indexOf("ramp");
            if (idxRampId === -1 && idxRamp === -1) return;

            const updates = {
                rampstate: "Occupied",
                locname: payload.ImportName,
                routename: payload.ImportName,
                truckid: payload.TruckID,
                driver: payload.Driver,
                boxid: payload.KontenerID,
                plombaid: payload.PlombaID,
                flow: payload.Flow,
                date: dtParts[0] || "",
                time: dtParts[1] || "",
                comment: payload.ID ? "ImportID: " + payload.ID : ""
            };

            tbody.querySelectorAll("tr").forEach(function (tr) {
                const tds = tr.querySelectorAll("td");
                const cellRampId = idxRampId !== -1 && tds[idxRampId]
                    ? normalizeRampLookup(tds[idxRampId].textContent)
                    : "";
                const cellRamp = idxRamp !== -1 && tds[idxRamp]
                    ? normalizeRampLookup(tds[idxRamp].textContent)
                    : "";

                if (cellRampId !== targetRampId && cellRamp !== targetRampId) return;

                Object.keys(updates).forEach(function (colName) {
                    const colIdx = headers.indexOf(colName);
                    if (colIdx !== -1 && tds[colIdx] && updates[colName] !== "") {
                        tds[colIdx].textContent = updates[colName];
                    }
                });

                const rowRampKey = (idxRampId !== -1 && tds[idxRampId]
                    ? tds[idxRampId].textContent
                    : payload.RampID
                ).trim();
                const rowRampName = (idxRamp !== -1 && tds[idxRamp]
                    ? tds[idxRamp].textContent
                    : rowRampKey
                ).trim();

                if (!resolvedRampName) resolvedRampName = rowRampName || rowRampKey;
                matched = true;
            });
        });

        return { matched, rampName: resolvedRampName };
    }

    async function saveTruckImportData() {
        const rampInput = el("truckDataRampID") || el("importRampIdInput");
        const rawRampInput = (rampInput?.value || "").trim();
        const cleanRampId = sanitizeFirebaseKey(rawRampInput);

        const payload = {
            Code: (el("truckDataCode")?.value || "").trim(),
            ID: (el("truckDataID")?.value || "").trim(),
            RampID: cleanRampId,
            ImportName: (el("truckDataImportName")?.value || "").trim(),
            Driver: (el("truckDataDriver")?.value || "").trim(),
            TruckID: (el("truckDataTruckID")?.value || "").trim(),
            KontenerID: (el("truckDataKontenerID")?.value || "").trim(),
            PlombaID: (el("truckDataPlombaID")?.value || "").trim(),
            Flow: (el("truckDataFlow")?.value || "").trim(),
            DateTime: (el("truckDataDateTime")?.value || "").trim() || formatDateTime(new Date())
        };

        if (!payload.RampID) {
            setStatus("Add meg a RampID-t a mentéshez!", true);
            return;
        }

        const applyResult = applyToRampTables(payload);
        const tableUpdated = applyResult.matched;
        const rampDisplayName = (applyResult.rampName || payload.RampID).toUpperCase();

        const dbInstance = getDatabaseInstance();
        const dtParts = payload.DateTime.split(/\s+/);
        const actorEmail = currentUser && currentUser.email ? currentUser.email : "local";

        if (dbInstance && hasAuthSession()) {
            const writes = [
                dbRef.child("entries").child(payload.RampID).set({
                    ...payload,
                    RampName: rampDisplayName,
                    updatedBy: actorEmail,
                    updatedAt: new Date().toISOString()
                }),
                dbInstance.ref("mainDatabase/rampsByRampId").child(payload.RampID).update({
                    RampID: payload.RampID,
                    Ramp: rampDisplayName,
                    RampState: "Occupied",
                    LocName: payload.ImportName,
                    RouteName: payload.ImportName,
                    TruckID: payload.TruckID,
                    Driver: payload.Driver,
                    BoxID: payload.KontenerID,
                    PlombaID: payload.PlombaID,
                    Flow: payload.Flow,
                    Date: dtParts[0] || "",
                    Time: dtParts[1] || "",
                    Comment: payload.ID ? "ImportID: " + payload.ID : "",
                    updatedBy: actorEmail,
                    updatedAt: new Date().toISOString()
                })
            ];

            await Promise.all(writes);
        }

        if (window.TruckFlowLog && typeof window.TruckFlowLog.record === "function") {
            window.TruckFlowLog.record({
                isRampMove: true,
                RowID: payload.ID,
                RampID: payload.RampID,
                Ramp: rampDisplayName,
                RampState: "Occupied",
                LocName: payload.ImportName,
                RouteName: payload.ImportName,
                TruckID: payload.TruckID,
                Driver: payload.Driver,
                BoxID: payload.KontenerID,
                PlombaID: payload.PlombaID,
                Flow: payload.Flow,
                Date: dtParts[0] || "",
                Time: dtParts[1] || "",
                Comment: payload.Code ? "Code: " + payload.Code : "Truck_ImportData mentés",
                JsFile: "12_truck_import_data.js",
                JsFunction: "saveTruckImportData",
                ActionType: "bevitel"
            });
        }

        if (window.RampRowEditor && typeof window.RampRowEditor.refreshTrashIcons === "function") {
            window.RampRowEditor.refreshTrashIcons();
        }

        setStatus(
            tableUpdated
                ? "Mentve és rámpára írva: " + rampDisplayName
                : "Mentve a DB-be (a táblázatban nincs ilyen RampID sor: " + payload.RampID + ").",
            false
        );

        closeTruckDataModal();
    }

    function setupEvents() {
        const openBtn = el("openTruckDataBtn");
        const closeBtn = el("closeTruckDataBtn");
        const modal = el("truckDataModal");

        const uploadBtn = el("uploadTruckDatabaseBtn");
        const fileInput = el("truckDatabaseFile");
        const codeInput = el("truckDataCode");
        const rampInput = el("truckDataRampID") || el("importRampIdInput");
        const saveBtn = el("saveTruckDataBtn");

        if (openBtn && modal && openBtn.dataset.tidOpenBound !== "1") {
            openBtn.dataset.tidOpenBound = "1";
            openBtn.addEventListener("click", function (event) {
                event.preventDefault();
                modal.classList.remove("hidden");
                modal.style.display = "flex";
                modal.style.zIndex = "9999";

                const dt = el("truckDataDateTime");
                if (dt && !dt.value) dt.value = formatDateTime(new Date());
                updateRampNamePreview();
            });
        }

        if (closeBtn && modal && closeBtn.dataset.tidCloseBound !== "1") {
            closeBtn.dataset.tidCloseBound = "1";
            closeBtn.addEventListener("click", closeTruckDataModal);
        }

        if (modal && modal.dataset.tidBackdropBound !== "1") {
            modal.dataset.tidBackdropBound = "1";
            modal.addEventListener("click", function (event) {
                if (event.target === modal) event.stopPropagation();
            });
        }

        if (uploadBtn && fileInput && uploadBtn.dataset.tidUploadBound !== "1") {
            uploadBtn.dataset.tidUploadBound = "1";
            uploadBtn.addEventListener("click", function () {
                if (!isAdmin) return;
                fileInput.click();
            });

            fileInput.addEventListener("change", async function () {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return;

                try {
                    uploadBtn.disabled = true;
                    setStatus("Feltöltés folyamatban...", false);
                    await uploadDatabase(file);
                } catch (error) {
                    setStatus(formatFirebaseError(error), true);
                } finally {
                    fileInput.value = "";
                    updateControls();
                }
            });
        }

        if (codeInput && codeInput.dataset.tidCodeBound !== "1") {
            codeInput.dataset.tidCodeBound = "1";
            codeInput.addEventListener("input", function () {
                generatedId = null;
                lastProcessedCode = "";
                processCode();
            });
        }

        if (rampInput && rampInput.dataset.tidRampBound !== "1") {
            rampInput.dataset.tidRampBound = "1";
            rampInput.addEventListener("input", updateRampNamePreview);
            ensureRampPreviewElement(rampInput);
        }

        if (saveBtn && saveBtn.dataset.tidSaveBound !== "1") {
            saveBtn.dataset.tidSaveBound = "1";
            saveBtn.addEventListener("click", async function () {
                try {
                    saveBtn.disabled = true;
                    await saveTruckImportData();
                } catch (error) {
                    setStatus(formatFirebaseError(error), true);
                } finally {
                    saveBtn.disabled = false;
                }
            });
        }
    }

    function initializeAuthAndDatabase() {
        const dbInstance = getDatabaseInstance();
        if (!dbInstance) {
            setStatus("Adatbázis kapcsolat nem érhető el!", true);
            updateControls();
            return;
        }

        dbRef = dbInstance.ref(DB_PATH);

        if (isLocalMode) {
            isAdmin = true;
            updateControls();
            listenForDatabase();
            return;
        }

        if (typeof firebase === "undefined" || typeof firebase.auth !== "function") {
            setStatus("Firebase Authentication nem érhető el!", true);
            updateControls();
            return;
        }

        firebase.auth().onAuthStateChanged(function (user) {
            currentUser = user || null;
            const email = (user && user.email ? user.email : "").toLowerCase();
            isAdmin = Boolean(user && ADMIN_EMAILS.includes(email));
            updateControls();

            if (user) {
                listenForDatabase();
            } else {
                stopListeningForDatabase();
                codesDatabase = {};
                databaseAvailable = false;
                updateControls();
                setStatus("Jelentkezz be a Truck_ImportData használatához.", true);
            }
        });
    }

    function initialize() {
        isLocalMode = window.location.protocol === "file:";
        databaseAvailable = false;
        updateControls();
        setupEvents();
        initializeAuthAndDatabase();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }
})();
