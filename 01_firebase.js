
/* ============================================================
   TRUCKFLOW - FIREBASE
   ============================================================ */

"use strict";

/* ============================================================
   ADMIN JELSZÓ
   Régi funkciók kompatibilitása miatt megtartva.
   ============================================================ */

var adminPassword = "aaa";


/* ============================================================
   FIREBASE CONFIG
   ============================================================ */

var firebaseConfig = {
    apiKey: "AIzaSyB4wIUpERNWb2dJkyeSSKcLhCOFFleCprA",
    authDomain: "truckflow-webapp.firebaseapp.com",
    projectId: "truckflow-webapp",
    storageBucket: "truckflow-webapp.appspot.com",
    messagingSenderId: "513950754358",
    appId: "1:513950754358:web:787114a6f038a7567a9a97",
    measurementId: "G-XDWMXD781G",
    databaseURL: "https://truckflow-webapp-default-rtdb.firebaseio.com"
};


/* ============================================================
   FIREBASE INITIALIZATION
   ============================================================ */

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}


/* ============================================================
   FIREBASE AUTHENTICATION
   ============================================================ */

var auth = firebase.auth();


/* ============================================================
   FIREBASE REALTIME DATABASE
   ============================================================ */

// Helyi mappából és GitHub Pages-ről is ugyanazt az adatbázist használjuk.

var db = firebase.database();


/* ============================================================
   CACHE VARIABLES
   ============================================================ */

var cachedAssignments = [];
var cachedHistory = [];
var cachedLogs = [];

var cachedLocations = {};
var cachedDefaultLocations = {};
var cachedRampIds = {};

var showAssignmentsOnRamps = false;
var startupDisplayOnly = false;


/* ============================================================
   CONNECTION STATUS
   ============================================================ */

db.ref(".info/connected").on("value", function (snapshot) {

    if (snapshot.val() === true) {
        console.log("TruckFlow: Firebase kapcsolat létrejött.");
    } else {
        console.log("TruckFlow: Firebase kapcsolat megszakadt.");
    }

});


/* ============================================================
   INITIALIZATION COMPLETE
   ============================================================ */

console.log("TruckFlow Firebase inicializálva.");
console.log("Adatbázis:", firebaseConfig.databaseURL);
console.log("Működési mód:", window.location.protocol === "file:"
    ? "HELYI TESZTELÉS"
    : "GITHUB PAGES");
