/* ============================================================
   HELYI ADATBÁZIS (admin / admin, Firebase nélkül)
   Csak file:// megnyitásnál használjuk. Az adatok kizárólag
   ebben a böngészőben (localStorage) tárolódnak.
   ============================================================ */

window.TruckFlowLocalDb = (function () {
    "use strict";

    var STORAGE_KEY = "TruckFlow_LocalDb";
    var listeners = [];
    var counter = 0;

    function load() {
        try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
        catch (error) { return {}; }
    }

    function parts(path) {
        return String(path).split("/").filter(Boolean);
    }

    function read(path) {
        if (path === ".info/connected") return true;

        var value = parts(path).reduce(function (node, key) {
            return node == null ? null : node[key];
        }, load());

        return value === undefined ? null : value;
    }

    function write(changes) {
        var data = load();

        changes.forEach(function (change) {
            var keys = parts(change[0]);
            var last = keys.pop();
            var node = data;

            keys.forEach(function (key) {
                if (!node[key] || typeof node[key] !== "object") node[key] = {};
                node = node[key];
            });

            if (change[1] === null || change[1] === undefined) {
                delete node[last];
            } else {
                node[last] = JSON.parse(JSON.stringify(change[1], function (key, value) {
                    return value && value[".sv"] === "timestamp" ? Date.now() : value;
                }));
            }
        });

        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        notify();
        return Promise.resolve();
    }

    function snapshot(value) {
        return {
            val: function () { return value; },
            exists: function () { return value !== null; },
            forEach: function (callback) {
                Object.keys(value || {}).forEach(function (key) {
                    callback({ key: key, val: function () { return value[key]; } });
                });
            }
        };
    }

    function emit(listener, force) {
        var value = read(listener.path);
        var text = JSON.stringify(value);

        if (!force && text === listener.last) return;

        listener.last = text;
        listener.callback(snapshot(value));
    }

    function notify() {
        listeners.slice().forEach(function (listener) { emit(listener, false); });
    }

    // Másik lapon (pl. chat) történt módosítás átvétele
    window.addEventListener("storage", function (event) {
        if (event.key === STORAGE_KEY) notify();
    });

    function ref(path) {
        path = parts(path || "").join("/");

        var api = {
            key: parts(path).pop() || null,
            child: function (name) { return ref(path + "/" + name); },
            once: function () { return Promise.resolve(snapshot(read(path))); },
            set: function (value) { return write([[path, value]]); },
            remove: function () { return write([[path, null]]); },
            update: function (values) {
                return write(Object.keys(values).map(function (key) {
                    return [path + "/" + key, values[key]];
                }));
            },
            push: function (value) {
                var child = ref(path + "/L" + Date.now().toString(36) + "-" + (counter++));

                if (value !== undefined) {
                    var done = child.set(value);
                    child.then = done.then.bind(done);
                }

                return child;
            },
            on: function (eventName, callback) {
                var listener = { path: path, callback: callback, last: undefined };
                listeners.push(listener);
                setTimeout(function () {
                    if (listeners.indexOf(listener) !== -1 && listener.last === undefined) {
                        emit(listener, true);
                    }
                }, 0);
            },
            off: function (eventName, callback) {
                listeners = listeners.filter(function (l) { return l.callback !== callback; });
            },
            orderByChild: function () { return api; },
            limitToLast: function () { return api; }
        };

        Object.defineProperty(api, "root", { get: function () { return ref(""); } });

        return api;
    }

    return { ref: ref };
})();
