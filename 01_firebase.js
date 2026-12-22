/* ============================================================
   FIREBASE
   ============================================================ */

var adminPassword = "aaa";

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

var auth = firebase.auth();
window.auth = auth;

var db = firebase.database();
window.db = db;

var cachedAssignments = [];
var cachedHistory = [];
var cachedLogs = [];
var cachedLocations = {};
var cachedDefaultLocations = {};
var cachedRampIds = {};
var showAssignmentsOnRamps = false;
var startupDisplayOnly = false;


