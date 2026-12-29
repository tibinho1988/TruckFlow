(function (global) {
    "use strict";

    const CONFIG = {
        mountId: "appRoot",
        slotId: "eventLogSlot",
        afterId: "truckHistorySlot",
        cssUrl: "event_log.css",
        defaultCount: 0,
        adminEmail: "tibinho1988@gmail.com"
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-event-log-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.eventLogCss = href;
        document.head.appendChild(link);
    }

    function isAdminSession() {
        const auth = global.TruckFlowFirebase && global.TruckFlowFirebase.auth;
        const user = auth && auth.currentUser;
        return !!user && String(user.email || "").toLowerCase() === CONFIG.adminEmail.toLowerCase();
    }

    function setCount(count) {
        const badge = document.getElementById("eventLogCount");
        if (!badge) return;
        const n = Number.isFinite(Number(count)) ? Number(count) : 0;
        badge.textContent = n + " bejegyzés";
    }

    function removeEventLog() {
        const host = document.getElementById(CONFIG.slotId);
        if (host) host.remove();
    }

    function mountEventLog(options) {
        // Csak az admin kap táblát
        if (!isAdminSession()) {
            removeEventLog();
            return null;
        }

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
            '<div class="tf-eventlog-card" id="eventLogCard" data-view-card>' +
                '<div class="tf-eventlog-head">' +
                    '<div class="tf-eventlog-title-wrap">' +
                        '<h2 class="tf-eventlog-title">EventLog</h2>' +
                        '<span class="tf-eventlog-badge" id="eventLogCount">' + opts.defaultCount + " bejegyzés</span>" +
                    "</div>" +
                    '<div class="tf-eventlog-actions">' +
                        '<button type="button" class="tf-eventlog-clear-btn" id="clearEventLogBtn">_ClearEventLogHistory</button>' +
                        '<button type="button" id="eventLogViewBtn" class="tf-eventlog-view-btn tf-view-btn" data-view-toggle data-expand-target="#eventLogCard" aria-expanded="false">' +
                            '<span aria-hidden="true">&#128065;</span>' +
                            '<span class="tf-view-btn-label">View</span>' +
                        "</button>" +
                    "</div>" +
                "</div>" +
                '<div class="tf-eventlog-body" id="eventLogBody"></div>' +
            "</div>";

        return host;
    }

    global.TruckFlowEventLog = {
        mount: mountEventLog,
        remove: removeEventLog,
        setCount: setCount,
        getBody: function () { return document.getElementById("eventLogBody"); },
        getCard: function () { return document.getElementById("eventLogCard"); }
    };

    document.addEventListener("truckflow:admin-ready", function () {
        mountEventLog();
    });

    document.addEventListener("truckflow:admin-lost", removeEventLog);

    function boot() {
        if (isAdminSession()) mountEventLog();
        else removeEventLog();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);