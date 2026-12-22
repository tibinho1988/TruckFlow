
(function () {
    "use strict";

    var parentWindow = window.opener;

    // ============================================================
    // TRUCKFLOW-BÓL MEGNYITOTT CHAT
    // ============================================================

    if (
        parentWindow &&
        !parentWindow.closed &&
        parentWindow.auth &&
        parentWindow.db
    ) {
        // A TruckFlow már meglévő Firebase kapcsolatait használjuk.
        window.chatAuth = parentWindow.auth;
        window.chatDB = parentWindow.db;

        window.chatOpenedFromTruckFlow = true;
console.log("CHAT DEBUG:", {
    opener: !!window.opener,
    parentAuth: !!(window.opener && window.opener.auth),
    parentDB: !!(window.opener && window.opener.db),
    openedFromTruckFlow: window.chatOpenedFromTruckFlow,
    parentUser: window.opener && window.opener.auth
        ? window.opener.auth.currentUser
        : null
});

        console.log("Chat: TruckFlow Firebase kapcsolat átvéve.");

    } else {

        // ========================================================
        // KÖZVETLEN CHAT MEGNYITÁS
        // ========================================================

        var firebaseConfig = {
            apiKey: "AIzaSyB4wIUpERNWb2dJkyeSSKcLhCOFFleCprA",
            authDomain: "truckflow-webapp.firebaseapp.com",
            databaseURL: "https://truckflow-webapp-default-rtdb.firebaseio.com",
            projectId: "truckflow-webapp",
            storageBucket: "truckflow-webapp.appspot.com",
            messagingSenderId: "513950754358",
            appId: "1:513950754358:web:787114a6f038a7567a9a97",
            measurementId: "G-XDWMXD781G"
        };

        firebase.initializeApp(firebaseConfig);

        window.chatAuth = firebase.auth();
        window.chatDB = firebase.database();

        window.chatOpenedFromTruckFlow = false;

        console.log("Chat: önálló Firebase kapcsolat.");
    }

    window.CHAT_ADMIN_EMAIL = "tibinho1988@gmail.com";

    window.CHAT_ROOMS_PATH = "Chat/Rooms";
    window.CHAT_MESSAGES_PATH = "Chat/Messages";

})();
