(function (global) {
    "use strict";

    const CONFIG = {
        mountId: "appRoot",
        slotId: "fastbuttonSlot",
        afterId: "menuSlot",
        cssUrl: "fastbutton.css"
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-fastbutton-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.fastbuttonCss = href;
        document.head.appendChild(link);
    }

    function getButtonsContainer() {
        return document.getElementById("fastButtonItems");
    }

    function addButton(options) {
        const container = getButtonsContainer();
        if (!container || !options) return null;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tf-fast-btn" + (options.className ? " " + options.className : "");
        if (options.id) btn.id = options.id;
        btn.textContent = options.label || "";
        if (typeof options.onClick === "function") {
            btn.addEventListener("click", options.onClick);
        }
        container.appendChild(btn);
        return btn;
    }

    function mountFastButtons(options) {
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
            '<div class="tf-fast-bar" id="fastButtonBar" aria-label="Gyorsgombok">' +
                '<div class="tf-fast-buttons" id="fastButtonItems"></div>' +
                '<button type="button" id="fastButtonViewBtn" class="tf-fast-view-btn tf-view-btn" data-view-toggle data-expand-target="#fastButtonBar" aria-expanded="false">' +
                    '<span aria-hidden="true">&#128065;</span>' +
                    '<span class="tf-view-btn-label">View</span>' +
                "</button>" +
            "</div>";

        return host;
    }

    global.TruckFlowFastButtons = {
        mount: mountFastButtons,
        addButton: addButton,
        clear: function () {
            const box = getButtonsContainer();
            if (box) box.innerHTML = "";
        },
        getContainer: getButtonsContainer
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            mountFastButtons();
        });
    } else {
        mountFastButtons();
    }
})(window);
