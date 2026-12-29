(function (global) {
    "use strict";

    const CONFIG = {
        mountId: "appRoot",
        slotId: "statusSlot",
        cssUrl: "status.css",
        defaultText: "Aktív séma: beépített táblakulcsok (OtherRamps, X-Site, D-Site, EventLog, TruckHistory)."
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-status-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.statusCss = href;
        document.head.appendChild(link);
    }

    function renderMarkup(host, text) {
        host.innerHTML =
            '<div class="status-banner is-info" id="statusBanner" role="status" aria-live="polite">' +
                '<label id="statusMessageLabel" class="status-message-label">' +
                    escapeHtml(text) +
                "</label>" +
                '<button type="button" id="statusViewBtn" class="status-view-btn tf-view-btn" data-view-toggle data-expand-target="#statusBanner" aria-expanded="false">' +
                    '<span class="status-eye" aria-hidden="true">&#128065;</span>' +
                    '<span class="tf-view-btn-label">View</span>' +
                "</button>" +
            "</div>";
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function setMessage(text, level) {
        const banner = document.getElementById("statusBanner");
        const label = document.getElementById("statusMessageLabel");
        if (!label) return;

        label.textContent = String(text ?? "");
        if (banner) {
            banner.classList.remove("is-info", "is-ok", "is-warn", "is-err");
            banner.classList.add("is-" + (level || "info"));
        }
    }

    function bindEvents() {
        const banner = document.getElementById("statusBanner");
        const btn = document.getElementById("statusViewBtn");
        if (!banner || !btn || btn.dataset.bound === "1") return;

        btn.dataset.bound = "1";
        btn.addEventListener("click", function () {
            const expanded = banner.classList.toggle("is-expanded");
            btn.classList.toggle("is-active", expanded);
            btn.setAttribute("aria-expanded", String(expanded));
        });
    }

    function mountStatus(options) {
        const opts = Object.assign({}, CONFIG, options || {});
        ensureCss(opts.cssUrl);

        const mount = document.getElementById(opts.mountId);
        if (!mount) {
            console.warn("[TruckFlowStatus] Nincs mount konténer:", opts.mountId);
            return null;
        }

        let host = document.getElementById(opts.slotId);
        if (!host) {
            host = document.createElement("div");
            host.id = opts.slotId;
            mount.prepend(host);
        }

        renderMarkup(host, opts.defaultText);
        bindEvents();
        return host;
    }

    global.TruckFlowStatus = {
        mount: mountStatus,
        set: setMessage,
        info: function (t) { setMessage(t, "info"); },
        ok: function (t) { setMessage(t, "ok"); },
        warn: function (t) { setMessage(t, "warn"); },
        err: function (t) { setMessage(t, "err"); }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            mountStatus();
        });
    } else {
        mountStatus();
    }
})(window);
