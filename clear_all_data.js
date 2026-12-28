/* ============================================================
   CLEAR ALL DATA - PASSWORD PROTECTED + ADMIN CHECK + KEEP CHAT
   ============================================================ */

(function () {
    "use strict";

    const ADMIN_EMAILS = [
        "tibinho1988@gmail.com",
        "tibor.kovacs@raben-group.com"
    ];

    // Módosítsd a saját törlési jelszavadra (a kliensoldali kód mindig látható a forrásban;
    // éles védelemhez Firebase Rules / Cloud Function is ajánlott).
    const CLEAR_ALL_PASSWORD = "a";

    // Ezeket SOHA nem töröljük (Chat védelem)
    const PROTECTED_CHAT_PATHS = [
        "chat",
        "chats",
        "messages",
        "chatMessages",
        "chatRooms"
    ];

    // Ezeket töröljük a ClearAllData során
    const TARGET_DB_PATHS = [
        "history",
        "logs",
        "eventLog",
        "mainDatabase/rampsByRampId",
        "ramps",
        "truckImportData"
    ];

    const isLocalMode = window.location.protocol === "file:";
    let modalEl = null;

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

    function getCurrentUserEmail() {
        if (
            typeof firebase !== "undefined" &&
            firebase.apps &&
            firebase.apps.length &&
            typeof firebase.auth === "function"
        ) {
            const user = firebase.auth().currentUser;
            return user && user.email ? String(user.email).toLowerCase() : "";
        }
        return "";
    }

    function isCurrentUserAdmin() {
        if (isLocalMode) return true;
        const email = getCurrentUserEmail();
        return Boolean(email && ADMIN_EMAILS.includes(email));
    }

    function isProtectedChatPath(path) {
        const clean = String(path || "").replace(/^\/+|\/+$/g, "").toLowerCase();
        return PROTECTED_CHAT_PATHS.some(function (p) {
            return clean === p.toLowerCase() || clean.startsWith(p.toLowerCase() + "/");
        });
    }

    function ensurePasswordModal() {
        if (modalEl) return modalEl;

        const style = document.createElement("style");
        style.id = "clearAllDataModalStyles";
        style.textContent = `
            #clearAllPasswordOverlay {
                position: fixed;
                inset: 0;
                background: rgba(2, 6, 23, 0.8);
                z-index: 10050;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 16px;
            }
            #clearAllPasswordOverlay.open {
                display: flex;
            }
            #clearAllPasswordCard {
                width: 100%;
                max-width: 440px;
                background: #0f172a;
                color: #f8fafc;
                border: 1px solid #334155;
                border-radius: 10px;
                padding: 20px;
                box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
                font-family: inherit;
            }
            #clearAllPasswordCard h3 {
                margin: 0 0 8px 0;
                font-size: 18px;
                color: #f87171;
            }
            #clearAllPasswordCard p {
                margin: 0 0 12px 0;
                font-size: 13px;
                color: #cbd5e1;
                line-height: 1.45;
            }
            #clearAllPasswordInput {
                width: 100%;
                box-sizing: border-box;
                padding: 10px 12px;
                border-radius: 6px;
                border: 1px solid #475569;
                background: #1e293b;
                color: #ffffff;
                font-size: 14px;
                margin-bottom: 10px;
            }
            .cad-checkbox-row {
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 13px;
                color: #fca5a5;
                margin-bottom: 10px;
                cursor: pointer;
                user-select: none;
            }
            #clearAllPasswordError {
                min-height: 18px;
                font-size: 12px;
                color: #fca5a5;
                margin-bottom: 10px;
            }
            .cad-actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
            }
            .cad-btn-cancel {
                background: #334155;
                color: #f8fafc;
                border: none;
                border-radius: 6px;
                padding: 8px 14px;
                cursor: pointer;
                font-weight: 600;
            }
            .cad-btn-confirm {
                background: #dc2626;
                color: #ffffff;
                border: none;
                border-radius: 6px;
                padding: 8px 14px;
                cursor: pointer;
                font-weight: 700;
            }
        `;
        document.head.appendChild(style);

        modalEl = document.createElement("div");
        modalEl.id = "clearAllPasswordOverlay";
        modalEl.innerHTML = `
            <div id="clearAllPasswordCard" role="dialog" aria-modal="true" aria-labelledby="cadTitle">
                <h3 id="cadTitle">ClearAllData – Jelszó és megerősítés</h3>
                <p>
                    Ez törli a <strong>history</strong>, napló és rámpa adatokat.
                    A <strong>Chat</strong> adatok érintetlenül maradnak.
                </p>
                <input type="password" id="clearAllPasswordInput" autocomplete="current-password" placeholder="Add meg a törlési jelszót">
                <label class="cad-checkbox-row" for="clearAllConfirmCheckbox">
                    <input type="checkbox" id="clearAllConfirmCheckbox">
                    <span>Biztosan törölni akarom a history és rámpa adatokat (Chat marad).</span>
                </label>
                <div id="clearAllPasswordError"></div>
                <div class="cad-actions">
                    <button type="button" class="cad-btn-cancel" id="cadCancelBtn">Mégse</button>
                    <button type="button" class="cad-btn-confirm" id="cadConfirmBtn">Törlés indítása</button>
                </div>
            </div>
        `;
        document.body.appendChild(modalEl);

        el("cadCancelBtn").addEventListener("click", closePasswordModal);
        modalEl.addEventListener("click", function (ev) {
            if (ev.target === modalEl) closePasswordModal();
        });

        el("cadConfirmBtn").addEventListener("click", submitPassword);
        el("clearAllPasswordInput").addEventListener("keydown", function (ev) {
            if (ev.key === "Enter") submitPassword();
            if (ev.key === "Escape") closePasswordModal();
        });

        return modalEl;
    }

    function openPasswordModal() {
        if (!isCurrentUserAdmin()) {
            alert("Nincs admin jogosultságod a ClearAllData művelethez.");
            return;
        }

        const overlay = ensurePasswordModal();
        const input = el("clearAllPasswordInput");
        const checkbox = el("clearAllConfirmCheckbox");
        const err = el("clearAllPasswordError");
        if (err) err.textContent = "";
        if (checkbox) checkbox.checked = false;
        if (input) {
            input.value = "";
            overlay.classList.add("open");
            setTimeout(function () {
                input.focus();
            }, 20);
        }
    }

    function closePasswordModal() {
        if (modalEl) modalEl.classList.remove("open");
    }

    function clearLocalRampTables() {
        ["specialRampTable", "xRampTable", "dRampTable", "truckHistoryWideBody", "truckLogWideBody", "historyTableBody", "logTableBody"]
            .forEach(function (id) {
                const body = el(id);
                if (body) body.innerHTML = "";
            });
    }

    async function executeClearAllData() {
        const dbInstance = getDbInstance();
        const tasks = [];

        TARGET_DB_PATHS.forEach(function (path) {
            if (isProtectedChatPath(path)) return;
            if (dbInstance) {
                tasks.push(
                    dbInstance.ref(path).remove().catch(function (err) {
                        console.warn("ClearAllData hiba (" + path + "):", err);
                    })
                );
            }
        });

        await Promise.all(tasks);
        clearLocalRampTables();

        if (window.TruckFlowLog && typeof window.TruckFlowLog.reset === "function") {
            window.TruckFlowLog.reset();
        }

        const badge = el("thCountBadge");
        if (badge) badge.textContent = "0 bejegyzés";

        const logBadge = el("tlCountBadge");
        if (logBadge) logBadge.textContent = "0 bejegyzés";

        alert("A ClearAllData lefutott (a Chat adatok megmaradtak).");
    }

    function submitPassword() {
        const input = el("clearAllPasswordInput");
        const checkbox = el("clearAllConfirmCheckbox");
        const err = el("clearAllPasswordError");
        const entered = input ? input.value : "";

        if (!isCurrentUserAdmin()) {
            if (err) err.textContent = "Csak admin fiókkal engedélyezett.";
            return;
        }

        if (!entered || entered !== CLEAR_ALL_PASSWORD) {
            if (err) err.textContent = "Hibás jelszó.";
            return;
        }

        if (!checkbox || !checkbox.checked) {
            if (err) err.textContent = "Pipáld be, hogy biztosan törölni akarod az adatokat.";
            return;
        }

        closePasswordModal();

        if (!confirm("Biztosan törölni akarod a history, napló és rámpa adatokat? (A Chat adatok megmaradnak)")) {
            return;
        }

        executeClearAllData();
    }

    function bindClearAllButton() {
        const btn = el("clearAllDataBtn");
        if (!btn || btn.dataset.cadBound === "1") return;
        btn.dataset.cadBound = "1";

        btn.addEventListener(
            "click",
            function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === "function") {
                    ev.stopImmediatePropagation();
                }
                openPasswordModal();
            },
            true
        );
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bindClearAllButton);
    } else {
        bindClearAllButton();
    }
})();
