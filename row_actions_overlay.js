(function (global) {
    "use strict";

    let syncing = false;

    function normalizeHeader(el) {
        return String(el ? (el.textContent || "") : "")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase();
    }

    function isActionHeader(th) {
        if (!th) return false;
        const txt = normalizeHeader(th);
        const col = String(th.dataset.col || th.getAttribute("data-col") || "").trim().toUpperCase();
        const key = String(th.dataset.key || th.getAttribute("data-key") || "").trim().toUpperCase();
        return (
            txt === "MŰVELET" ||
            txt === "MUVELET" ||
            txt === "ACTION" ||
            txt === "ACTIONS" ||
            col === "MŰVELET" ||
            col === "MUVELET" ||
            key === "MŰVELET" ||
            key === "MUVELET"
        );
    }

    function removeColumnAtIndex(table, idx) {
        table.querySelectorAll("tr").forEach(function (tr) {
            const cells = tr.children;
            if (idx >= 0 && idx < cells.length) {
                cells[idx].remove();
            }
        });
    }

    function stripActionColumn(table) {
        if (!table) return;

        // 1. Fejléc alapú eltávolítás (visszafelé, hogy az indexek ne csússzanak el)
        const theadRows = table.querySelectorAll("thead tr");
        theadRows.forEach(function (tr) {
            const ths = Array.from(tr.children);
            for (let i = ths.length - 1; i >= 0; i--) {
                if (isActionHeader(ths[i])) {
                    removeColumnAtIndex(table, i);
                }
            }
        });

        // 2. Ha nincs thead, de az első sorban MŰVELET van
        const firstRow = table.querySelector("tr");
        if (firstRow && !table.querySelector("thead")) {
            const cells = Array.from(firstRow.children);
            for (let i = cells.length - 1; i >= 0; i--) {
                if (isActionHeader(cells[i])) {
                    removeColumnAtIndex(table, i);
                }
            }
        }

        // 3. Ha maradt külön data-col / data-key cella bárhol
        table.querySelectorAll(
            'th[data-col="MŰVELET"], td[data-col="MŰVELET"], th[data-col="MUVELET"], td[data-col="MUVELET"]'
        ).forEach(function (el) {
            el.remove();
        });
    }

    function ensureRowOverlay(tr) {
        if (!tr || tr.querySelector(".tf-row-actions")) return;

        const box = document.createElement("div");
        box.className = "tf-row-actions";
        box.innerHTML =
            '<button type="button" class="tf-btn-confirm" title="Mentés">✓</button>' +
            '<button type="button" class="tf-btn-delete" title="Törlés">🗑</button>';

        box.querySelector(".tf-btn-confirm").addEventListener("click", function (ev) {
            ev.stopPropagation();
            tr.dispatchEvent(new CustomEvent("tf:row-confirm", { bubbles: true }));
            tr.classList.remove("is-editing", "is-adding");
        });

        box.querySelector(".tf-btn-delete").addEventListener("click", function (ev) {
            ev.stopPropagation();
            tr.dispatchEvent(new CustomEvent("tf:row-delete", { bubbles: true }));
            tr.remove();
        });

        tr.appendChild(box);
    }

    function syncTables() {
        if (syncing) return;
        syncing = true;
        try {
            document.querySelectorAll("table").forEach(function (table) {
                stripActionColumn(table);
                table.querySelectorAll("tbody tr").forEach(function (tr) {
                    if (tr.classList.contains("is-editing") || tr.classList.contains("is-adding")) {
                        ensureRowOverlay(tr);
                    }
                });
            });
        } finally {
            syncing = false;
        }
    }

    global.TruckFlowRowActions = {
        markRowAdding: function (tr) {
            if (!tr) return;
            tr.classList.add("is-adding");
            ensureRowOverlay(tr);
            syncTables();
        },
        markRowEditing: function (tr) {
            if (!tr) return;
            tr.classList.add("is-editing");
            ensureRowOverlay(tr);
            syncTables();
        },
        sync: syncTables
    };

    const observer = new MutationObserver(function () {
        queueMicrotask(syncTables);
    });

    function boot() {
        syncTables();
        if (document.body) {
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
