(function (global) {
    "use strict";

    const CONFIG = {
        btnId: "openChatBtn",
        panelId: "openChatPanel",
        src: "chat.html",
        cssUrl: "open_chat.css"
    };

    function ensureCss(href) {
        if (document.querySelector('link[data-open-chat-css="' + href + '"]')) return;
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.openChatCss = href;
        document.head.appendChild(link);
    }

    function buildPanel() {
        const panel = document.createElement("div");
        panel.id = CONFIG.panelId;
        panel.className = "oc-panel hidden";
        panel.innerHTML =
            '<div class="oc-head" id="openChatHead">' +
                '<span class="oc-title" id="openChatTitle">TruckFlow Chat</span>' +
                '<div class="oc-controls">' +
                    '<button type="button" class="oc-btn oc-min" id="openChatMinBtn" title="Tálcára">&#8211;</button>' +
                    '<button type="button" class="oc-btn oc-max" id="openChatMaxBtn" title="Nagyítás">&#9633;</button>' +
                    '<button type="button" class="oc-btn oc-close" id="openChatCloseBtn" title="Bezárás">×</button>' +
                "</div>" +
            "</div>" +
            '<iframe class="oc-frame" src="' + CONFIG.src + '" title="TruckFlow Chat"></iframe>';
        document.body.appendChild(panel);

        bindControls(panel);
        bindDrag(panel, document.getElementById("openChatHead"));
        return panel;
    }

    function getPanel() {
        return document.getElementById(CONFIG.panelId) || buildPanel();
    }

    function setState(panel, state) {
        panel.classList.remove("oc-min", "oc-max");
        if (state === "min") panel.classList.add("oc-min");
        if (state === "max") panel.classList.add("oc-max");
        if (state === "max" || state === "min") {
            // A pozíciót a CSS osztály veszi át
            panel.style.left = "";
            panel.style.top = "";
            panel.style.right = "";
            panel.style.bottom = "";
        }
        const maxBtn = document.getElementById("openChatMaxBtn");
        if (maxBtn) maxBtn.innerHTML = state === "max" ? "&#10064;" : "&#9633;";
        const minBtn = document.getElementById("openChatMinBtn");
        if (minBtn) minBtn.style.display = state === "min" ? "none" : "";
    }

    function openPanel() {
        const panel = getPanel();
        panel.classList.remove("hidden");
    }

    function closePanel() {
        const panel = document.getElementById(CONFIG.panelId);
        if (panel) panel.classList.add("hidden");
    }

    function togglePanel() {
        const panel = getPanel();
        if (panel.classList.contains("hidden")) {
            panel.classList.remove("hidden");
        } else {
            closePanel();
        }
    }

    function bindControls(panel) {
        document.getElementById("openChatCloseBtn").addEventListener("click", function (ev) {
            ev.stopPropagation();
            closePanel();
        });

        document.getElementById("openChatMinBtn").addEventListener("click", function (ev) {
            ev.stopPropagation();
            setState(panel, "min");
        });

        document.getElementById("openChatMaxBtn").addEventListener("click", function (ev) {
            ev.stopPropagation();
            setState(panel, panel.classList.contains("oc-max") ? "normal" : "max");
        });

        // Tálcára kicsinyítve a címsorra kattintva áll vissza
        document.getElementById("openChatTitle").addEventListener("click", function () {
            if (panel.classList.contains("oc-min")) setState(panel, "normal");
        });
    }

    function bindDrag(panel, handle) {
        let dragging = false;
        let startX = 0, startY = 0, origX = 0, origY = 0;

        handle.addEventListener("mousedown", function (ev) {
            if (ev.target.closest("button")) return;
            if (panel.classList.contains("oc-max")) return;
            dragging = true;
            const rect = panel.getBoundingClientRect();
            startX = ev.clientX;
            startY = ev.clientY;
            origX = rect.left;
            origY = rect.top;
            panel.style.right = "auto";
            panel.style.bottom = "auto";
            ev.preventDefault();
        });

        document.addEventListener("mousemove", function (ev) {
            if (!dragging) return;
            const maxX = global.innerWidth - panel.offsetWidth;
            const maxY = global.innerHeight - panel.offsetHeight;
            const x = Math.min(Math.max(0, origX + ev.clientX - startX), maxX);
            const y = Math.min(Math.max(0, origY + ev.clientY - startY), maxY);
            panel.style.left = x + "px";
            panel.style.top = y + "px";
        });

        document.addEventListener("mouseup", function () { dragging = false; });
    }

    function bindButton() {
        const btn = document.getElementById(CONFIG.btnId);
        if (!btn || btn.dataset.openChatBound === "1") return;
        btn.dataset.openChatBound = "1";
        btn.addEventListener("click", function (ev) {
            ev.preventDefault();
            togglePanel();
        });
    }

    function boot() {
        if (!document.body) return;
        ensureCss(CONFIG.cssUrl);
        bindButton();
    }

    global.TruckFlowOpenChat = {
        open: openPanel,
        close: closePanel,
        toggle: togglePanel,
        minimize: function () { setState(getPanel(), "min"); },
        maximize: function () { setState(getPanel(), "max"); },
        restore: function () { setState(getPanel(), "normal"); }
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
})(window);