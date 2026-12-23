
/* ============================================================
   TRUCKFLOW CHAT - FIREBASE CONNECTION
   ============================================================ */

var chatFirebaseConfig = {
    apiKey: "AIzaSyB4wIUpERNWb2dJkyeSSKcLhCOFFleCprA",
    authDomain: "truckflow-webapp.firebaseapp.com",
    databaseURL: "https://truckflow-webapp-default-rtdb.firebaseio.com/",
    projectId: "truckflow-webapp",
    storageBucket: "truckflow-webapp.appspot.com",
    messagingSenderId: "513950754358",
    appId: "1:513950754358:web:787114a6f038a7567a9a97",
    measurementId: "G-XDWMXD781G"
};

// Külön Firebase alkalmazás a Chat számára.
var chatApp = firebase.initializeApp(
    chatFirebaseConfig,
    "TruckFlowChat"
);

// Közös Authentication.
var chatAuth = chatApp.auth();

// Közös Realtime Database.
var chatDatabase = firebase.database(chatApp);

// A Chat kizárólag a saját ágát használja.
var chatDb = chatDatabase.ref("chat");

// Globális elérés.
window.chatApp = chatApp;
window.chatAuth = chatAuth;
window.chatDb = chatDb;

console.log("TruckFlow Chat Firebase connected.");
