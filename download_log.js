(function (global) {
    "use strict";

    const CONFIG = {
        eventTbodyId: "logTableBody",
        historyTbodyId: "historyTableBody",
        eventBtnId: "exportEventLogBtn",
        historyBtnId: "exportTruckHistoryBtn",
        eventPrefix: "Event_Log_",
        historyPrefix: "TruckHistory_Log_",
        styleId: "tfLogExportStyles"
    };

    function pad2(n) {
        return String(n).padStart(2, "0");
    }

    function getTimestamp() {
        const d = new Date();
        return (
            d.getFullYear() + "-" +
            pad2(d.getMonth() + 1) + "-" +
            pad2(d.getDate()) + "_" +
            pad2(d.getHours()) + "-" +
            pad2(d.getMinutes()) + "-" +
            pad2(d.getSeconds())
        );
    }

    function csvEscape(val) {
        const str = String(val ?? "").replace(/\r?\n/g, " ");
        if (/[;"\n]/.test(str)) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    function extractTableData(tbodyId) {
        const tbody = document.getElementById(tbodyId);
        if (!tbody) return { headers: [], rows: [], exists: false };

        const table = tbody.closest("table");
        let headers = [];

        if (table) {
            const ths = Array.from(table.querySelectorAll("thead th"));
            headers = ths.map(function (th, idx) {
                const txt = String(th.dataset.colName || th.textContent || "").trim();
                return txt || "Col_" + (idx + 1);
            });
        }

        const trs = Array.from(tbody.querySelectorAll("tr"));
        const rows = trs
            .filter(function (tr) {
                return tr.dataset.emptyRow !== "1";
            })
            .map(function (tr) {
                const tds = Array.from(tr.querySelectorAll("td"));
                return tds.map(function (td) {
                    return String(td.textContent || "").trim();
                });
            })
            .filter(function (cells) {
                return cells.some(function (c) { return c !== ""; });
            });

        if (!headers.length && rows.length) {
            headers = rows[0].map(function (_, idx) { return "Col_" + (idx + 1); });
        }

        return { headers: headers, rows: rows, exists: true };
    }

    function downloadCsv(fileName, headers, rows) {
        const lines = [];
        if (headers.length) {
            lines.push(headers.map(csvEscape).join(";"));
        }
        rows.forEach(function (r) {
            lines.push(r.map(csvEscape).join(";"));
        });

        const bom = "\uFEFF";
        const blob = new Blob([bom + lines.join("\r\n")], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();

        setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    function exportTable(tbodyId, prefix) {
        const data = extractTableData(tbodyId);
        if (!data.exists || !data.rows.length) {
            return false;
        }

        const fileName = prefix + getTimestamp() + ".csv";
        downloadCsv(fileName, data.headers, data.rows);
        return true;
    }

    function exportEventLog() {
        return exportTable(CONFIG.eventTbodyId, CONFIG.eventPrefix);
    }

    function exportTruckHistory() {
        return exportTable(CONFIG.historyTbodyId, CONFIG.historyPrefix);
    }

    function removeLegacyLogTxtButton() {
        const candidates = document.querySelectorAll("button, a, [role='button'], input[type='button']");
        candidates.forEach(function (el) {
            if (el.id === CONFIG.eventBtnId || el.id === CONFIG.historyBtnId) return;
            const txt = String(el.innerText || el.textContent || "").trim().toLowerCase();
            if (txt === "log.txt letöltés" || txt === "log.txt letoltes") {
                el.remove();
            }
        });
    }

    function injectStyles() {
        if (document.getElementById(CONFIG.styleId)) return;
        const style = document.createElement("style");
        style.id = CONFIG.styleId;
        style.textContent = [
            ".tf-export-btn{padding:6px 12px;border-radius:7px;border:1px solid rgba(255,255,255,.22);font-size:12.5px;font-weight:800;color:#fff;cursor:pointer;white-space:nowrap;transition:transform .12s ease,box-shadow .14s ease,filter .14s ease;}",
            ".tf-export-btn:hover{transform:translateY(-1px);filter:brightness(1.1);}",
            ".tf-export-btn--event{background:linear-gradient(180deg,#0284c7 0%,#0369a1 100%);box-shadow:0 2px 8px rgba(2,132,199,.4);}",
            ".tf-export-btn--history{background:linear-gradient(180deg,#d97706 0%,#b45309 100%);box-shadow:0 2px 8px rgba(217,119,6,.42);}"
        ].join("");
        document.head.appendChild(style);
    }

    function findSectionHeaderControls(tbodyId, fallbackBtnIds) {
        const tbody = document.getElementById(tbodyId);
        if (tbody) {
            let container = tbody.parentElement;
            for (let i = 0; i < 6 && container; i++) {
                const headerRow = Array.from(container.children).find(function (child) {
                    if (child.contains(tbody)) return false;
                    return Boolean(child.querySelector("button, [role='button']"));
                });
                if (headerRow) {
                    const btnGroup = headerRow.querySelector("button").parentElement || headerRow;
                    return { parent: btnGroup, beforeNode: headerRow.querySelector("button") };
                }
                container = container.parentElement;
            }
        }

        for (let j = 0; j < fallbackBtnIds.length; j++) {
            const refBtn = document.getElementById(fallbackBtnIds[j]);
            if (refBtn && refBtn.parentElement) {
                return { parent: refBtn.parentElement, beforeNode: refBtn };
            }
        }
        return null;
    }

    function createButton(id, text, extraClass, onClick) {
        let btn = document.getElementById(id);
        if (!btn) {
            btn = document.createElement("button");
            btn.type = "button";
            btn.id = id;
        }
        btn.textContent = text;
        btn.className = "tf-export-btn " + extraClass;
        if (!btn.dataset.tfExportBound) {
            btn.dataset.tfExportBound = "1";
            btn.addEventListener("click", function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                onClick();
            });
        }
        return btn;
    }

    function placeButton(btn, target) {
        if (!btn || !target || !target.parent) return;
        if (btn.parentElement === target.parent) return;
        if (target.beforeNode && target.beforeNode.parentElement === target.parent) {
            target.parent.insertBefore(btn, target.beforeNode);
        } else {
            target.parent.appendChild(btn);
        }
    }

    function syncButtons() {
        injectStyles();
        removeLegacyLogTxtButton();

        const oldBar = document.getElementById("tfLogExportBar");
        if (oldBar) oldBar.remove();

        const historyBtn = createButton(
            CONFIG.historyBtnId,
            "_TruckHistory DownLoad",
            "tf-export-btn--history",
            exportTruckHistory
        );
        const eventBtn = createButton(
            CONFIG.eventBtnId,
            "_EventLog DownLoad",
            "tf-export-btn--event",
            exportEventLog
        );

        const historyTarget = findSectionHeaderControls(CONFIG.historyTbodyId, [
            "clearHistoryBtn",
            "clearTruckHistoryBtn"
        ]);
        const eventTarget = findSectionHeaderControls(CONFIG.eventTbodyId, [
            "clearEventLogBtn",
            "clearLogBtn"
        ]);

        placeButton(historyBtn, historyTarget);
        placeButton(eventBtn, eventTarget);
    }

    function boot() {
        syncButtons();
        if (!document.body) return;

        let scheduled = false;
        const obs = new MutationObserver(function () {
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(function () {
                scheduled = false;
                syncButtons();
            });
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }

    global.TruckFlowExportEventLog = exportEventLog;
    global.TruckFlowExportTruckHistory = exportTruckHistory;

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
