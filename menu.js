(function (global) {
    "use strict";

    const CONFIG = {
        mountId: "appRoot",
        slotId: "menuSlot",
        afterId: "statusSlot",
        cssUrl: "menu.css"
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-menu-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.menuCss = href;
        document.head.appendChild(link);
    }

    function getItemsContainer() {
        return document.getElementById("menuItems");
    }

    function mountMenu(options) {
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
            '<div class="tf-menu-bar" id="menuBar" role="navigation" aria-label="Menü">' +
                '<div class="tf-menu-items" id="menuItems">' +
                    '<button type="button" class="tf-menu-btn tf-menu-btn--purple" id="cityFixCarSetBtn">City Fix Car Set</button>' +
                    '<button type="button" class="tf-menu-btn tf-menu-btn--blue" id="cityFixCarSetAllBtn">City Car Fix Set [ALL]</button>' +
                    '<button type="button" class="tf-menu-btn tf-menu-btn--teal" id="openTruckDataBtn">Truck_ImportData</button>' +
                "</div>" +
                '<button type="button" id="menuViewBtn" class="tf-menu-view-btn tf-view-btn" data-view-toggle data-expand-target="#menuBar" aria-expanded="false">' +
                    '<span aria-hidden="true">&#128065;</span>' +
                    '<span class="tf-view-btn-label">View</span>' +
                "</button>" +
            "</div>";

        return host;
    }

    global.TruckFlowMenu = {
        mount: mountMenu,
        clear: function () {
            const box = getItemsContainer();
            if (box) box.innerHTML = "";
        },
        getContainer: getItemsContainer
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            mountMenu();
        });
    } else {
        mountMenu();
    }
})(window);
