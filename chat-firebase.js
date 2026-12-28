/* ============================================================
   TRUCKFLOW CHAT - SHARED FIREBASE CONNECTION
   ============================================================ */

(function () {
    "use strict";

    var chatFirebaseConfig = {
        apiKey: "AIzaSyB4wIUpERNWb2dJkyeSSKcLhCOFFleCprA",
        authDomain: "truckflow-webapp.firebaseapp.com",
        databaseURL: "https://truckflow-webapp-default-rtdb.firebaseio.com",
        projectId: "truckflow-webapp",
        storageBucket: "truckflow-webapp.appspot.com",
        messagingSenderId: "513950754358",
        appId: "1:513950754358:web:787114a6f038a7567a9a97",
        measurementId: "G-XDWMXD781G"
    };

    var chatApp = firebase.apps.length
        ? firebase.app()
        : firebase.initializeApp(chatFirebaseConfig);

    var rtdb = firebase.database(chatApp);
    var chatAuth;
    var chatDb;     // Kizárólag a /chat adatbáziság.
    var chatLogDb;  // Külön chatlogolási ág (/chatLogs).

    if (window.location.protocol === "file:") {
        var localRoot = window.TruckFlowLocalDb;
        var hasLocalRef = localRoot && typeof localRoot.ref === "function";

        chatDb = hasLocalRef ? localRoot.ref("chat") : rtdb.ref("chat");
        chatLogDb = hasLocalRef ? localRoot.ref("chatLogs") : rtdb.ref("chatLogs");

        chatAuth = (function () {
            var callback = function () {};
            var user = {
                uid: "admin",
                email: "tibinho1988@gmail.com",
                displayName: "Admin",
                local: true
            };

            return {
                onAuthStateChanged: function (cb) {
                    callback = cb;
                    cb(sessionStorage.getItem("TruckFlow_Local") === "1" ? user : null);
                },
                signInWithEmailAndPassword: function (name, password) {
                    if (name !== "admin" || password !== "admin") {
                        return Promise.reject(new Error("Hibás felhasználónév vagy jelszó."));
                    }
                    sessionStorage.setItem("TruckFlow_Local", "1");
                    callback(user);
                    return Promise.resolve();
                },
                signOut: function () {
                    sessionStorage.removeItem("TruckFlow_Local");
                    callback(null);
                    return Promise.resolve();
                }
            };
        })();
    } else {
        chatAuth = chatApp.auth();
        chatDb = rtdb.ref("chat");
        chatLogDb = rtdb.ref("chatLogs");
    }

    window.chatApp = chatApp;
    window.chatAuth = chatAuth;
    window.chatDb = chatDb;
    window.chatLogDb = chatLogDb;

    console.log("TruckFlow Chat: Firebase kapcsolat és külön chatLog ág aktív.");
})();
