(function (global) {
    "use strict";

    const CONFIG = {
        mountId: "appRoot",
        slotId: "truckHistorySlot",
        afterId: "rampsSlot",
        cssUrl: "truck_history.css",
        defaultCount: 0
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-truck-history-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.truckHistoryCss = href;
        document.head.appendChild(link);
    }

    function setCount(count) {
        const badge = document.getElementById("truckHistoryCount");
        if (!badge) return;
        const n = Number.isFinite(Number(count)) ? Number(count) : 0;
        badge.textContent = n + " bejegyzés";
    }

    function mountTruckHistory(options) {
        const opts = Object.assign({}, CONFIG, options || {});
        ensureCss(opts.cssUrl);

        const mount = document.getElementById(opts.mountId);
        if (!mount) return null;

        let host = document.getElementById(opts.slotId);
        if (!host) {
            host = document.createElement("div");
            host.id = opts.slotId;

            const anchor = opts.afterId ? document.getElementById(opts.afterId) : null;
            if (anchor && anchor.parentNode === mount) {
                anchor.insertAdjacentElement("afterend", host);
            } else {
                mount.appendChild(host);
            }
        }

        host.innerHTML =
            '<div class="tf-history-card" id="truckHistoryCard" data-view-card>' +
                '<div class="tf-history-head">' +
                    '<div class="tf-history-title-wrap">' +
                        '<h2 class="tf-history-title">TruckHistory</h2>' +
                        '<span class="tf-history-badge" id="truckHistoryCount">' + opts.defaultCount + " bejegyzés</span>" +
                    "</div>" +
                    '<div class="tf-history-actions">' +
                        '<button type="button" class="tf-history-clear-btn" id="clearHistoryBtn">_ClearHistoryList</button>' +
                        '<button type="button" id="truckHistoryViewBtn" class="tf-history-view-btn tf-view-btn" data-view-toggle data-expand-target="#truckHistoryCard" aria-expanded="false">' +
                            '<span aria-hidden="true">&#128065;</span>' +
                            '<span class="tf-view-btn-label">View</span>' +
                        "</button>" +
                    "</div>" +
                "</div>" +
                '<div class="tf-history-body" id="truckHistoryBody"></div>' +
            "</div>";

        return host;
    }

    global.TruckFlowTruckHistory = {
        mount: mountTruckHistory,
        setCount: setCount,
        getBody: function () { return document.getElementById("truckHistoryBody"); },
        getCard: function () { return document.getElementById("truckHistoryCard"); }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            mountTruckHistory();
        });
    } else {
        mountTruckHistory();
    }
})(window);
