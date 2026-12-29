(function (global) {
    "use strict";

    const CONFIG = {
        layoutFile: "WH_LayOut.png",
        androidFile: "android.jpg",
        flowFile: "flow.jpg",
        lightboxId: "tfLayoutLightbox",
        styleId: "tfLayoutViewerStyles"
    };

    const state = {
        bound: false
    };

    function resolveRootAssetUrl(fileName) {
        try {
            const base = document.baseURI || global.location.href;
            const rootUrl = new URL("./", base);
            return new URL(fileName, rootUrl).href;
        } catch (_) {
            return "./" + fileName;
        }
    }

    function injectStyles() {
        if (document.getElementById(CONFIG.styleId)) return;

        const style = document.createElement("style");
        style.id = CONFIG.styleId;
        style.textContent = [
            ".tf-layout-lightbox{position:fixed;inset:0;z-index:9900;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(2,8,20,.88);backdrop-filter:blur(3px);}",
            ".tf-layout-lightbox.is-open{display:flex;}",
            ".tf-layout-lightbox-box{position:relative;max-width:min(94vw,1320px);max-height:92vh;display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px;border-radius:12px;background:linear-gradient(180deg,#102340 0%,#081326 100%);border:1.5px solid rgba(125,211,252,.65);box-shadow:0 24px 60px rgba(0,0,0,.85);}",
            ".tf-layout-lightbox-img{max-width:100%;max-height:80vh;object-fit:contain;border-radius:8px;background:#050d1a;}",
            ".tf-layout-lightbox-bar{width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;color:#f1f5f9;font-size:14px;font-weight:800;}",
            ".tf-layout-lightbox-close{width:34px;height:30px;border:none;border-radius:6px;background:#dc2626;color:#fff;font-size:15px;font-weight:900;cursor:pointer;}",
            ".tf-layout-lightbox-close:hover{filter:brightness(1.12);box-shadow:0 0 12px rgba(248,113,113,.85);}"
        ].join("");
        document.head.appendChild(style);
    }

    function logAction(comment) {
        if (global.TruckFlowEventLog && typeof global.TruckFlowEventLog.log === "function") {
            try {
                global.TruckFlowEventLog.log({ Comment: comment }, "layout_viewer.js");
            } catch (_) {}
        }
    }

    function ensureLightbox() {
        let lb = document.getElementById(CONFIG.lightboxId);
        if (lb) return lb;

        lb = document.createElement("div");
        lb.id = CONFIG.lightboxId;
        lb.className = "tf-layout-lightbox";
        lb.setAttribute("role", "dialog");
        lb.setAttribute("aria-modal", "true");
        lb.hidden = true;

        lb.innerHTML =
            '<div class="tf-layout-lightbox-box">' +
                '<div class="tf-layout-lightbox-bar">' +
                    '<span id="tfLayoutLightboxTitle">Képnézet</span>' +
                    '<button type="button" class="tf-layout-lightbox-close" id="tfLayoutLightboxClose" aria-label="Bezárás">X</button>' +
                "</div>" +
                '<img id="tfLayoutLightboxImg" class="tf-layout-lightbox-img" alt="">' +
            "</div>";

        lb.addEventListener("click", function (ev) {
            if (ev.target === lb || ev.target.closest("#tfLayoutLightboxClose")) {
                closeLightbox();
            }
        });

        document.body.appendChild(lb);
        return lb;
    }

    function openImage(fileName, title) {
        injectStyles();
        const lb = ensureLightbox();
        const img = document.getElementById("tfLayoutLightboxImg");
        const titleEl = document.getElementById("tfLayoutLightboxTitle");
        const resolvedSrc = resolveRootAssetUrl(fileName);

        if (img) {
            img.onerror = function () {
                titleEl.textContent = title + " (nem található az index.html mellett)";
            };
            img.onload = function () {
                titleEl.textContent = title;
            };
            img.src = resolvedSrc;
            img.alt = title;
        }
        if (titleEl) {
            titleEl.textContent = title;
        }
        lb.hidden = false;
        lb.classList.add("is-open");
        logAction("Kép megnyitva: " + title);
    }

    function closeLightbox() {
        const lb = document.getElementById(CONFIG.lightboxId);
        if (!lb) return;
        lb.classList.remove("is-open");
        lb.hidden = true;
    }

    function isLayoutButton(el) {
        if (!el) return false;
        if (el.matches("#layoutBtn, #layOutBtn, [data-action='layout'], [data-view='layout']")) {
            return true;
        }
        const txt = String(el.innerText || el.textContent || "").trim().toLowerCase();
        return txt === "layout";
    }

    function isHeaderAndroidTrigger(el) {
        if (!el) return false;
        const img = el.matches("img") ? el : el.querySelector("img");
        if (!img) return false;

        const src = String(img.getAttribute("src") || "").toLowerCase();
        const alt = String(img.getAttribute("alt") || "").toLowerCase();
        const idOrClass = String((el.id || "") + " " + (el.className || "")).toLowerCase();

        if (src.includes("android.jpg") || alt.includes("android") || idOrClass.includes("android")) {
            return true;
        }

        const rect = el.getBoundingClientRect();
        const header = el.closest("header, .topbar, .navbar, .header, nav") || (rect.top < 90 ? document.body : null);
        if (!header) return false;

        const headerRect = header.getBoundingClientRect();
        const nearRightEdge = rect.right >= headerRect.right - 80 || rect.left >= global.innerWidth - 110;
        const inTopBand = rect.top >= 0 && rect.top < 110 && rect.height <= 90;
        return nearRightEdge && inTopBand;
    }

    function isFlowTrigger(el) {
        if (!el) return false;
        const img = el.matches("img") ? el : el.querySelector("img");
        const src = img ? String(img.getAttribute("src") || "").toLowerCase() : "";
        const alt = img ? String(img.getAttribute("alt") || "").toLowerCase() : "";
        const idOrClass = String((el.id || "") + " " + (el.className || "")).toLowerCase();

        if (
            el.closest(".flow-img-container") ||
            src.includes("flow.jpg") ||
            alt.includes("flow") ||
            idOrClass.includes("flow-icon") ||
            idOrClass.includes("flowicon")
        ) {
            return true;
        }
        return false;
    }

    function bindEvents() {
        if (state.bound || !document.body) return;
        state.bound = true;

        document.addEventListener("click", function (ev) {
            const target = ev.target instanceof Element ? ev.target : null;
            if (!target) return;

            if (target.closest("#" + CONFIG.lightboxId)) return;

            const btn = target.closest("button, [role='button'], a");
            if (btn && isLayoutButton(btn)) {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === "function") {
                    ev.stopImmediatePropagation();
                }
                openImage(CONFIG.layoutFile, "WH_LayOut.png");
                return;
            }

            const androidEl = target.closest("button, [role='button'], a, img, div, span");
            if (androidEl && isHeaderAndroidTrigger(androidEl)) {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === "function") {
                    ev.stopImmediatePropagation();
                }
                openImage(CONFIG.androidFile, "android.jpg");
                return;
            }

            const flowEl = target.closest(".flow-img-container, button, [role='button'], a, img, div, span");
            if (flowEl && isFlowTrigger(flowEl)) {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof ev.stopImmediatePropagation === "function") {
                    ev.stopImmediatePropagation();
                }
                openImage(CONFIG.flowFile, "flow.jpg");
            }
        }, true);

        document.addEventListener("keydown", function (ev) {
            if (ev.key === "Escape") {
                closeLightbox();
            }
        });
    }

    function boot() {
        if (!document.body) return;
        injectStyles();
        ensureLightbox();
        bindEvents();
    }

    global.TruckFlowLayoutViewer = {
        showLayout: function () { openImage(CONFIG.layoutFile, "WH_LayOut.png"); },
        showAndroid: function () { openImage(CONFIG.androidFile, "android.jpg"); },
        showFlow: function () { openImage(CONFIG.flowFile, "flow.jpg"); },
        close: closeLightbox
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);
