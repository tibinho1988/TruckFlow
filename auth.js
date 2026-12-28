
/* ============================================================
   TRUCKFLOW - AUTHENTICATION
   Firebase Authentication - Email / Password

   Fő admin:
   tibinho1988@gmail.com

   Helyi tesztadmin:
   Felhasználónév: admin
   Firebase email: admin@truckflow.local

   A helyi és GitHub Pages verzió ugyanazt a Firebase-t használja.
   ============================================================ */

(function () {
    "use strict";

    /* ========================================================
       BEÁLLÍTÁSOK
       ======================================================== */

    const ADMIN_EMAIL = "tibinho1988@gmail.com";
    const LOCAL_ADMIN_USERNAME = "admin";
    const LOCAL_ADMIN_EMAIL = "admin@truckflow.local";

    const auth = firebase.auth();
    const db = firebase.database();

    let authInitialized = false;
    let currentUser = null;

    /* ========================================================
       FIREBASE AUTH ELLENŐRZÉS
       ======================================================== */

    if (!auth || !db) {
        alert("TruckFlow: Firebase Authentication vagy Database nem érhető el!");
        console.error("Firebase inicializálási hiba.");
        return;
    }

    /* ========================================================
       GLOBÁLIS FELHASZNÁLÓI ADATOK
       ======================================================== */

    window.TruckFlowLogin = {
        mode: "firebase",
        user: null,
        isAdmin: false,
        isAuthenticated: false
    };

    window.chatCurrentUser = null;
    window.chatUserName = null;
    window.chatIsAdmin = false;

    /* ========================================================
       BEJELENTKEZÉSI FELÜLET
       ======================================================== */

    function createLoginScreen() {

        if (document.getElementById("chatLoginOverlay")) return;

        const style = document.createElement("style");

        style.textContent = `
            #chatLoginOverlay {
                position: fixed;
                inset: 0;
                z-index: 999999;
                display: flex;
                align-items: center;
                justify-content: center;
                background: #0b1220;
                font-family: Arial, sans-serif;
                padding: 16px;
            }

            #chatLoginOverlay * {
                box-sizing: border-box;
            }

            .chat-login-box {
                width: 380px;
                max-width: 100%;
                padding: 32px;
                background: linear-gradient(145deg, #192b44, #101a2b);
                border: 1px solid rgba(148,163,184,.25);
                border-radius: 14px;
                color: #e5edf8;
                box-shadow:
                    0 20px 50px rgba(0,0,0,.5),
                    inset 0 1px 1px rgba(255,255,255,.07);
            }

            .chat-login-box h2 {
                margin: 0 0 8px;
                text-align: center;
                font-size: 26px;
            }

            .chat-login-subtitle {
                margin-bottom: 28px;
                text-align: center;
                color: #91a1b8;
                font-size: 13px;
            }

            .chat-login-box label {
                display: block;
                margin: 16px 0 7px;
                font-size: 13px;
                color: #cbd5e1;
            }

            .chat-login-box input {
                width: 100%;
                padding: 13px;
                border: 1px solid #34435b;
                border-radius: 8px;
                outline: none;
                background: #0b1220;
                color: #fff;
                font-size: 14px;
            }

            .chat-login-box input:focus {
                border-color: #3b82f6;
                box-shadow: 0 0 0 3px rgba(59,130,246,.15);
            }

            #chatLoginBtn {
                width: 100%;
                margin-top: 24px;
                padding: 13px;
                border: none;
                border-radius: 8px;
                background: linear-gradient(135deg,#3b82f6,#2563eb);
                color: white;
                font-size: 14px;
                font-weight: bold;
                cursor: pointer;
                box-shadow: 0 5px 15px rgba(37,99,235,.25);
            }

            #chatLoginBtn:hover {
                filter: brightness(1.12);
            }

            #chatLoginBtn:disabled {
                opacity: .6;
                cursor: wait;
            }

            #chatLoginError {
                display: none;
                margin-top: 15px;
                padding: 12px;
                border-radius: 7px;
                background: #451a1a;
                border: 1px solid #7f1d1d;
                color: #fca5a5;
                font-size: 13px;
                line-height: 1.5;
                overflow-wrap: anywhere;
            }

            #chatLoginLoading {
                display: none;
                margin-top: 14px;
                text-align: center;
                color: #91a1b8;
                font-size: 12px;
            }

            .chat-login-footer {
                margin-top: 20px;
                text-align: center;
                color: #64748b;
                font-size: 11px;
            }
        `;

        document.head.appendChild(style);

        const overlay = document.createElement("div");
        overlay.id = "chatLoginOverlay";

        overlay.innerHTML = `
            <form class="chat-login-box" id="chatLoginForm">

                <h2>TruckFlow</h2>

                <div class="chat-login-subtitle">
                    Bejelentkezés a rendszerbe
                </div>

                <label for="chatLoginEmail">
                    Felhasználónév vagy e-mail cím
                </label>

                <input
                    type="text"
                    id="chatLoginEmail"
                    placeholder="Felhasználónév / E-mail"
                    autocomplete="username"
                    required
                >

                <label for="chatLoginPassword">
                    Jelszó
                </label>

                <input
                    type="password"
                    id="chatLoginPassword"
                    placeholder="Jelszó"
                    autocomplete="current-password"
                    required
                >

                <button type="submit" id="chatLoginBtn">
                    Bejelentkezés
                </button>

                <div id="chatLoginLoading">
                    Bejelentkezés folyamatban...
                </div>

                <div id="chatLoginError"></div>

                <div class="chat-login-footer">
                    TruckFlow Authentication
                </div>

            </form>
        `;

        document.body.appendChild(overlay);

        document
            .getElementById("chatLoginForm")
            .addEventListener("submit", loginUser);
    }

    /* ========================================================
       HIBAÜZENET
       ======================================================== */

    function showLoginError(message) {

        const errorBox = document.getElementById("chatLoginError");

        if (!errorBox) return;

        errorBox.textContent = message;
        errorBox.style.display = "block";
    }

    /* ========================================================
       FELHASZNÁLÓNÉV ÁTALAKÍTÁSA
       ======================================================== */

    function resolveEmail(value) {

        value = String(value || "").trim();

        // Helyi tesztadmin rövid neve
        if (value.toLowerCase() === LOCAL_ADMIN_USERNAME) {
            return LOCAL_ADMIN_EMAIL;
        }

        // Normál e-mail cím
        return value.toLowerCase();
    }

    /* ========================================================
       BEJELENTKEZÉS
       ======================================================== */

    async function loginUser(event) {

        event.preventDefault();

        const input = document
            .getElementById("chatLoginEmail")
            .value.trim();

        const password = document
            .getElementById("chatLoginPassword")
            .value;

        const button = document.getElementById("chatLoginBtn");
        const loading = document.getElementById("chatLoginLoading");
        const errorBox = document.getElementById("chatLoginError");

        const email = resolveEmail(input);

        button.disabled = true;
        loading.style.display = "block";
        errorBox.style.display = "none";

        try {

            await auth.signInWithEmailAndPassword(email, password);

        } catch (error) {

            console.error("TruckFlow belépési hiba:", error);

            let message = "Nem sikerült bejelentkezni.";

            switch (error.code) {

                case "auth/invalid-email":
                    message = "Érvénytelen e-mail cím.";
                    break;

                case "auth/user-not-found":
                case "auth/wrong-password":
                case "auth/invalid-credential":
                    message = "Hibás felhasználónév vagy jelszó.";
                    break;

                case "auth/user-disabled":
                    message = "Ez a felhasználói fiók le van tiltva.";
                    break;

                case "auth/too-many-requests":
                    message = "Túl sok sikertelen próbálkozás. Próbáld később.";
                    break;

                case "auth/network-request-failed":
                    message = "Hálózati hiba. Ellenőrizd az internetkapcsolatot.";
                    break;

                case "auth/operation-not-allowed":
                    message = "Az Email/Jelszó bejelentkezés nincs engedélyezve a Firebase-ben.";
                    break;

                default:
                    message = error.message || message;
            }

            showLoginError(message);

        } finally {

            button.disabled = false;
            loading.style.display = "none";
        }
    }

    /* ========================================================
       FIREBASE JOGOSULTSÁG ELLENŐRZÉSE
       ======================================================== */

    async function checkUserPermission(user) {

        if (!user) return false;

        const email = (user.email || "").toLowerCase();

        // Fő admin
        if (email === ADMIN_EMAIL.toLowerCase()) {
            return true;
        }

        // Engedélyezett UID ellenőrzése
        try {

            const snapshot = await db
                .ref("allowedUsers/" + user.uid)
                .once("value");

            return snapshot.val() === true;

        } catch (error) {

            console.error("Jogosultság ellenőrzési hiba:", error);

            return false;
        }
    }

    /* ========================================================
       FELHASZNÁLÓI ADATOK BEÁLLÍTÁSA
       ======================================================== */

    function setUserData(user) {

        const email = (user.email || "").toLowerCase();

        const isMainAdmin =
            email === ADMIN_EMAIL.toLowerCase();

        const isLocalAdmin =
            email === LOCAL_ADMIN_EMAIL.toLowerCase();

        currentUser = user;

        window.chatCurrentUser = user;

        window.chatUserName =
            user.displayName ||
            (isLocalAdmin ? "admin" : email.split("@")[0]);

        window.chatIsAdmin =
            isMainAdmin || isLocalAdmin;

        window.TruckFlowLogin = {
            mode: "firebase",
            user: user,
            email: email,
            uid: user.uid,
            isAdmin: isMainAdmin || isLocalAdmin,
            isAuthenticated: true
        };

        // Naplózási felhasználónév
        localStorage.setItem(
            "TruckFlow_User",
            window.chatUserName
        );

        console.log("TruckFlow felhasználó:", email);
        console.log("TruckFlow UID:", user.uid);
        console.log("TruckFlow admin:", window.chatIsAdmin);
    }

    /* ========================================================
       BEJELENTKEZÉSI ABLAK ELTÁVOLÍTÁSA
       ======================================================== */

    function removeLoginScreen() {

        const overlay = document.getElementById("chatLoginOverlay");

        if (overlay) {
            overlay.remove();
        }
    }

    /* ========================================================
       KIJELENTKEZÉS
       ======================================================== */

    window.ChatLogout = async function () {

        const confirmed = confirm(
            "Biztosan ki szeretnél jelentkezni?"
        );

        if (!confirmed) return;

        try {

            await auth.signOut();

            window.location.reload();

        } catch (error) {

            console.error("Kijelentkezési hiba:", error);

            alert(
                "Nem sikerült kijelentkezni!\n\n" +
                error.message
            );
        }
    };

    /* ========================================================
       KIJELENTKEZÉS GOMB
       ======================================================== */

    function createLogoutButton() {

        if (document.getElementById("chatLogoutBtn")) return;

        const headerActions =
            document.querySelector(".header-actions");

        if (!headerActions) return;

        const button = document.createElement("button");

        button.id = "chatLogoutBtn";
        button.type = "button";
        button.className = "header-btn";
        button.textContent = "Kilépés";
        button.title = "Kijelentkezés";

        button.addEventListener(
            "click",
            window.ChatLogout
        );

        headerActions.appendChild(button);
    }

    /* ========================================================
       AUTH STATE FIGYELÉS
       ======================================================== */

    async function handleAuthState(user) {

        if (user) {

            console.log("TruckFlow: felhasználó ellenőrzése...");

            const permitted = await checkUserPermission(user);

            if (!permitted) {

                console.warn(
                    "TruckFlow: nincs adatbázis-hozzáférés:",
                    user.email
                );

                await auth.signOut();

                window.chatCurrentUser = null;
                window.chatUserName = null;
                window.chatIsAdmin = false;

                window.TruckFlowLogin = {
                    mode: "firebase",
                    user: null,
                    isAdmin: false,
                    isAuthenticated: false
                };

                createLoginScreen();

                showLoginError(
                    "Ehhez a TruckFlow rendszerhez nincs jogosultságod. " +
                    "Kérd az adminisztrátor engedélyét."
                );

                return;
            }

            setUserData(user);

            removeLoginScreen();

            createLogoutButton();

            console.log("TruckFlow: sikeres bejelentkezés.");

        } else {

            currentUser = null;

            window.chatCurrentUser = null;
            window.chatUserName = null;
            window.chatIsAdmin = false;

            window.TruckFlowLogin = {
                mode: "firebase",
                user: null,
                isAdmin: false,
                isAuthenticated: false
            };

            createLoginScreen();

            console.log("TruckFlow: nincs bejelentkezett felhasználó.");
        }
    }

    /* ========================================================
       AUTH INDÍTÁSA
       ======================================================== */

    async function initializeAuth() {

        createLoginScreen();

        try {

            // Munkamenet megőrzése a böngésző bezárásáig
            await auth.setPersistence(
                firebase.auth.Auth.Persistence.SESSION
            );

            if (authInitialized) return;

            authInitialized = true;

            auth.onAuthStateChanged(function (user) {

                handleAuthState(user).catch(function (error) {

                    console.error(
                        "TruckFlow Auth állapot hiba:",
                        error
                    );

                    showLoginError(
                        "Hiba történt a jogosultság ellenőrzésekor."
                    );
                });

            });

        } catch (error) {

            console.error(
                "TruckFlow Authentication inicializálási hiba:",
                error
            );

            showLoginError(
                "Nem sikerült elindítani a bejelentkezést: " +
                error.message
            );
        }
    }

    /* ========================================================
       INDÍTÁS
       ======================================================== */

    initializeAuth();

})();
