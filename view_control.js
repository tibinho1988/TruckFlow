(function (global) {
    "use strict";

    const CONFIG = {
        cssUrl: "view_control.css",
        viewText: "View",
        backText: "Back",
        expandedClass: "tf-view-expanded",
        bodyLockClass: "tf-view-lock",
        minWrapHeight: 160,
        bottomMargin: 16
    };

    const state = {
        activeTarget: null,
        activeBtn: null,
        placeholder: null,
        savedWrapStyles: []
    };

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-view-control-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.viewControlCss = href;
        document.head.appendChild(link);
    }

    function setButtonLabel(btn, text) {
        let labelEl = btn.querySelector("[data-view-label], .tf-view-btn-label");

        if (!labelEl) {
            const spans = Array.from(btn.querySelectorAll("span")).filter(
                (s) => !s.hasAttribute("aria-hidden")
            );
            if (spans.length > 0) {
                labelEl = spans[spans.length - 1];
                labelEl.classList.add("tf-view-btn-label");
            } else {
                labelEl = document.createElement("span");
                labelEl.className = "tf-view-btn-label";
                btn.appendChild(labelEl);
            }
        }

        Array.from(btn.childNodes).forEach((node) => {
            if (node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0) {
                node.remove();
            }
        });

        labelEl.textContent = text;
    }

    function isViewButton(el) {
        if (!el || !(el instanceof HTMLElement)) return false;
        const tag = el.tagName;
        const isBtn = tag === "BUTTON" || el.getAttribute("role") === "button";
        if (!isBtn) return false;

        if (el.hasAttribute("data-view-toggle")) return true;
        if (el.classList.contains("status-view-btn") || el.classList.contains("tf-view-btn")) return true;

        const raw = (el.textContent || "").replace(/\s+/g, " ").trim();
        return raw === CONFIG.viewText || raw === CONFIG.backText;
    }

    function resolveTargetDiv(btn) {
        const selector = btn.getAttribute("data-expand-target") || btn.getAttribute("data-view-target");
        if (selector) {
            const explicit = document.querySelector(selector);
            if (explicit) return explicit;
        }

        const knownCard = btn.closest(
            ".status-banner, .site-container, .extra-menu-bar, .quick-actions-bar, [data-view-card]"
        );
        if (knownCard) return knownCard;

        let cur = btn.parentElement;
        while (cur && cur !== document.body) {
            if (cur.tagName === "DIV") return cur;
            cur = cur.parentElement;
        }
        return null;
    }

    function getTableWraps(target) {
        if (!target) return [];
        const wraps = Array.from(target.querySelectorAll(".tf-schema-table-wrap"));
        if (wraps.length > 0) return wraps;
        return Array.from(target.querySelectorAll("table"))
            .map((tbl) => tbl.parentElement)
            .filter((el, idx, arr) => el && el !== target && arr.indexOf(el) === idx);
    }

    function applyExpandedTableHeights(target) {
        if (!target) return;
        const wraps = getTableWraps(target);
        if (!wraps.length) return;

        const targetRect = target.getBoundingClientRect();
        const viewportBottom = global.innerHeight - CONFIG.bottomMargin;

        wraps.forEach((wrap, index) => {
            const wrapRect = wrap.getBoundingClientRect();
            const nextEl = wrap.nextElementSibling;
            const barHeight = nextEl && nextEl.classList.contains("tf-table-height-bar")
                ? nextEl.getBoundingClientRect().height + 10
                : 0;

            const remainingWraps = wraps.length - index;
            const availableForAll = Math.max(
                CONFIG.minWrapHeight,
                viewportBottom - Math.max(wrapRect.top, targetRect.top) - barHeight
            );
            const perWrapHeight = remainingWraps > 1
                ? Math.max(CONFIG.minWrapHeight, Math.floor(availableForAll / remainingWraps) - 12)
                : availableForAll;

            wrap.style.maxHeight = Math.round(perWrapHeight) + "px";
            wrap.style.overflowY = "auto";
        });
    }

    function restoreTableHeights() {
        state.savedWrapStyles.forEach((entry) => {
            const wrap = entry.el;
            if (!wrap || !wrap.isConnected) return;
            wrap.style.maxHeight = entry.maxHeight;
            wrap.style.overflowY = entry.overflowY;
        });
        state.savedWrapStyles = [];
    }

    function reapplyCityLoadIfAvailable() {
        if (global.CityLoadDB && typeof global.CityLoadDB.reapply === "function") {
            global.CityLoadDB.reapply();
        }
    }

    function collapseActive() {
        const target = state.activeTarget;
        const btn = state.activeBtn;
        const placeholder = state.placeholder;

        restoreTableHeights();

        if (target) {
            target.classList.remove(CONFIG.expandedClass, "is-expanded");
            target.removeAttribute("data-tf-expanded");
            if (placeholder && placeholder.parentNode) {
                placeholder.parentNode.replaceChild(target, placeholder);
            }
        }

        if (btn) {
            btn.classList.remove("is-active");
            btn.setAttribute("aria-expanded", "false");
            setButtonLabel(btn, CONFIG.viewText);
        }

        document.body.classList.remove(CONFIG.bodyLockClass);

        state.activeTarget = null;
        state.activeBtn = null;
        state.placeholder = null;

        if (global.TruckFlowRampEditor && typeof global.TruckFlowRampEditor.refresh === "function") {
            global.TruckFlowRampEditor.refresh();
        }
        reapplyCityLoadIfAvailable();
    }

    function expandTarget(target, btn) {
        if (state.activeTarget && state.activeTarget !== target) {
            collapseActive();
        }

        const wraps = getTableWraps(target);
        state.savedWrapStyles = wraps.map((wrap) => ({
            el: wrap,
            maxHeight: wrap.style.maxHeight,
            overflowY: wrap.style.overflowY
        }));

        const placeholder = document.createElement("div");
        placeholder.className = "tf-view-placeholder";
        placeholder.style.display = "none";
        if (target.parentNode) {
            target.parentNode.insertBefore(placeholder, target);
        }

        document.body.appendChild(target);
        target.classList.add(CONFIG.expandedClass, "is-expanded");
        target.setAttribute("data-tf-expanded", "true");
        document.body.classList.add(CONFIG.bodyLockClass);

        btn.classList.add("is-active");
        btn.setAttribute("aria-expanded", "true");
        setButtonLabel(btn, CONFIG.backText);

        state.activeTarget = target;
        state.activeBtn = btn;
        state.placeholder = placeholder;

        global.requestAnimationFrame(function () {
            applyExpandedTableHeights(target);
            if (global.TruckFlowRampEditor && typeof global.TruckFlowRampEditor.refresh === "function") {
                global.TruckFlowRampEditor.refresh();
            }
            reapplyCityLoadIfAvailable();
        });
    }

    function toggleView(btn) {
        const target = resolveTargetDiv(btn);
        if (!target) return;

        if (state.activeTarget === target) {
            collapseActive();
        } else {
            expandTarget(target, btn);
        }
    }

    function syncButton(btn) {
        if (!isViewButton(btn)) return;
        const target = resolveTargetDiv(btn);
        const isExpanded = Boolean(target && state.activeTarget === target);
        btn.setAttribute("aria-expanded", String(isExpanded));
        btn.classList.toggle("is-active", isExpanded);
        setButtonLabel(btn, isExpanded ? CONFIG.backText : CONFIG.viewText);
    }

    function scanButtons(root) {
        const scope = root && root.querySelectorAll ? root : document;
        scope.querySelectorAll("button, [role='button']").forEach(syncButton);
    }

    function init() {
        ensureCss(CONFIG.cssUrl);
        scanButtons(document);

        if (!document.body.dataset.tfViewBound) {
            document.body.dataset.tfViewBound = "1";

            document.addEventListener("click", function (ev) {
                const candidate = ev.target && ev.target.closest
                    ? ev.target.closest("button, [role='button']")
                    : null;
                if (!candidate || !isViewButton(candidate)) return;

                ev.preventDefault();
                ev.stopPropagation();
                toggleView(candidate);
            }, true);

            document.addEventListener("keydown", function (ev) {
                if (ev.key === "Escape" && state.activeTarget) {
                    collapseActive();
                }
            });

            global.addEventListener("resize", function () {
                if (state.activeTarget) {
                    applyExpandedTableHeights(state.activeTarget);
                }
            });

            const observer = new MutationObserver(function (mutations) {
                for (let i = 0; i < mutations.length; i++) {
                    const m = mutations[i];
                    for (let j = 0; j < m.addedNodes.length; j++) {
                        const node = m.addedNodes[j];
                        if (node && node.nodeType === Node.ELEMENT_NODE) {
                            if (isViewButton(node)) syncButton(node);
                            scanButtons(node);
                        }
                    }
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    global.TruckFlowViewControl = {
        init: init,
        expand: function (selectorOrEl) {
            const el = typeof selectorOrEl === "string"
                ? document.querySelector(selectorOrEl)
                : selectorOrEl;
            if (!el) return;
            const btn = el.querySelector("button, [role='button']") || state.activeBtn;
            if (btn) expandTarget(el, btn);
        },
        collapse: collapseActive,
        sync: scanButtons
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(window);
