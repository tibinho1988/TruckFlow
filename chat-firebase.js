(function (global) {
    "use strict";

    const firebaseConfig = {
        apiKey: "AIzaSyB4wIUpERNWb2dJkyeSSKcLhCOFFleCprA",
        authDomain: "truckflow-webapp.firebaseapp.com",
        databaseURL: "https://truckflow-webapp-default-rtdb.firebaseio.com",
        projectId: "truckflow-webapp",
        storageBucket: "truckflow-webapp.firebasestorage.app",
        messagingSenderId: "513950754358",
        appId: "1:513950754358:web:787114a6f038a7567a9a97"
    };

    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(firebaseConfig);

    global.chatApp = app;
    global.chatAuth = firebase.auth(app);
    global.chatDb = firebase.database(app).ref("chat");
    global.chatLogDb = null;
})(window);