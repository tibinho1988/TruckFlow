(function (global) {
    "use strict";

    const CONFIG = {
        mountId: "appRoot",
        slotId: "rampsSlot",
        afterId: "fastbuttonSlot",
        cssUrl: "ramps.css"
    };

    const TILES = [
        {
            key: "other",
            title: "OtherRamps",
            tileId: "otherRampsTile",
            bodyId: "otherRampsBody",
            btnId: "otherRampsViewBtn"
        },
        {
            key: "xsite",
            title: "X-Site",
            tileId: "xSiteTile",
            bodyId: "xSiteBody",
            btnId: "xSiteViewBtn"
        },
        {
            key: "dsite",
            title: "D-Site",
            tileId: "dSiteTile",
            bodyId: "dSiteBody",
            btnId: "dSiteViewBtn"
        }
    ];

    function ensureCss(href) {
        if (!href) return;
        if (document.querySelector('link[data-ramps-css="' + href + '"]')) return;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.dataset.rampsCss = href;
        document.head.appendChild(link);
    }

    function buildTileHtml(tile) {
        return (
            '<div class="tf-ramp-tile" id="' + tile.tileId + '" data-view-card>' +
                '<div class="tf-ramp-head">' +
                    '<h2 class="tf-ramp-title">' + tile.title + "</h2>" +
                    '<button type="button" id="' + tile.btnId + '" class="tf-ramp-view-btn tf-view-btn" data-view-toggle data-expand-target="#' + tile.tileId + '" aria-expanded="false">' +
                        '<span aria-hidden="true">&#128065;</span>' +
                        '<span class="tf-view-btn-label">View</span>' +
                    "</button>" +
                "</div>" +
                '<div class="tf-ramp-body" id="' + tile.bodyId + '" data-ramp-key="' + tile.key + '"></div>' +
            "</div>"
        );
    }

    function mountRamps(options) {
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

        const otherTile = TILES[0];
        const sideTiles = TILES.slice(1);

        host.innerHTML =
            '<div class="tf-ramps-wrap" id="rampsWrap">' +
                TILES.map(buildTileHtml).join("") +
            "</div>";


        return host;
    }

    global.TruckFlowRamps = {
        mount: mountRamps,
        getBody: function (key) {
            const tile = TILES.find((t) => t.key === key);
            return tile ? document.getElementById(tile.bodyId) : null;
        },
        getTile: function (key) {
            const tile = TILES.find((t) => t.key === key);
            return tile ? document.getElementById(tile.tileId) : null;
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function () {
            mountRamps();
        });
    } else {
        mountRamps();
    }
})(window);
