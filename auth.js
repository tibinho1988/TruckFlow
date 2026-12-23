/* ============================================================
   TRUCKFLOW CHAT - AUTHENTICATION
   Firebase Authentication - Email / Password
   Admin: tibinho1988@gmail.com
   ============================================================ */

(function () {
    "use strict";

    const ADMIN_EMAIL = "tibinho1988@gmail.com";
    const CHAT_SCRIPT = "chat.js";

    let chatScriptLoaded = false;

    	
const auth = firebase.auth();

if (!auth) {
    console.error("TruckFlow: Firebase Authentication nem érhető el.");
    alert("Hiba: a Firebase Authentication nem töltődött be!");
    return;
}

    // --------------------------------------------------------
    // BELÉPÉSI ABLAK LÉTREHOZÁSA
    // --------------------------------------------------------

    function createLoginScreen() {

        if (document.getElementById("chatLoginOverlay")) return;

        const style = document.createElement("style");

        style.textContent = `
            #chatLoginOverlay {
                position: fixed;
                inset: 0;
                z-index: 99999;
                display: flex;
                align-items: center;
                justify-content: center;
                background: #0b1220;
                font-family: Arial, sans-serif;
            }

            #chatLoginOverlay * {
                box-sizing: border-box;
            }

            .chat-login-box {
                width: 360px;
                max-width: calc(100% - 32px);
                padding: 32px;
                background: #172338;
                border: 1px solid #34435b;
                border-radius: 12px;
                color: #e2e8f0;
                box-shadow: 0 15px 50px rgba(0,0,0,.4);
            }

            .chat-login-box h2 {
                margin: 0 0 8px;
                text-align: center;
                font-size: 23px;
            }

            .chat-login-subtitle {
                margin-bottom: 25px;
                text-align: center;
                color: #94a3b8;
                font-size: 13px;
            }

            .chat-login-box label {
                display: block;
                margin: 14px 0 6px;
                font-size: 13px;
                color: #cbd5e1;
            }

            .chat-login-box input {
                width: 100%;
                padding: 12px;
                border: 1px solid #34435b;
                border-radius: 7px;
                outline: none;
                background: #0f192a;
                color: #fff;
                font-size: 14px;
            }

            .chat-login-box input:focus {
                border-color: #3b82f6;
            }

            #chatLoginBtn {
                width: 100%;
                margin-top: 22px;
                padding: 12px;
                border: none;
                border-radius: 7px;
                background: #2563eb;
                color: white;
                font-size: 14px;
                font-weight: bold;
                cursor: pointer;
            }

            #chatLoginBtn:hover {
                background: #1d4ed8;
            }

            #chatLoginBtn:disabled {
                opacity: .6;
                cursor: wait;
            }

            #chatLoginError {
                display: none;
                margin-top: 15px;
                padding: 10px;
                border-radius: 6px;
                background: #451a1a;
                color: #fca5a5;
                font-size: 13px;
                line-height: 1.4;
            }

            #chatLoginLoading {
                display: none;
                margin-top: 12px;
                text-align: center;
                color: #94a3b8;
                font-size: 12px;
            }

            #chatLogoutBtn {
                width: auto !important;
                min-width: 36px;
                height: 36px;
                padding: 0 12px;
                border: 1px solid #34435b;
                border-radius: 7px;
                background: #202e44;
                color: #cbd5e1;
                font-size: 13px;
                cursor: pointer;
            }

            #chatLogoutBtn:hover {
                background: #34435b;
            }
        `;

        document.head.appendChild(style);

        const overlay = document.createElement("div");

        overlay.id = "chatLoginOverlay";

        overlay.innerHTML = `
            <form class="chat-login-box" id="chatLoginForm">

                <h2>TruckFlow Chat</h2>

                <div class="chat-login-subtitle">
                    Bejelentkezés a chat használatához
                </div>

                <label for="chatLoginEmail">E-mail cím</label>
                <input
                    type="email"
                    id="chatLoginEmail"
                    placeholder="E-mail cím"
                    autocomplete="username"
                    required
                >

                <label for="chatLoginPassword">Jelszó</label>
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

            </form>
        `;

        document.body.appendChild(overlay);

        // Belépési esemény
        document
            .getElementById("chatLoginForm")
            .addEventListener("submit", loginUser);
    }

    // --------------------------------------------------------
    // HIBAÜZENET
    // --------------------------------------------------------

    function showLoginError(message) {

        const errorBox = document.getElementById("chatLoginError");

        if (!errorBox) return;

        errorBox.textContent = message;
        errorBox.style.display = "block";
    }

    // --------------------------------------------------------
    // BELÉPÉS
    // --------------------------------------------------------

    async function loginUser(event) {

        event.preventDefault();

        const email = document
            .getElementById("chatLoginEmail")
            .value.trim();

        const password = document
            .getElementById("chatLoginPassword")
            .value;

        const button = document.getElementById("chatLoginBtn");
        const loading = document.getElementById("chatLoginLoading");
        const errorBox = document.getElementById("chatLoginError");

        button.disabled = true;
        loading.style.display = "block";
        errorBox.style.display = "none";

        try {

            await auth.signInWithEmailAndPassword(email, password);

        } catch (error) {

            console.error("Chat belépési hiba:", error);

            let message = "Nem sikerült bejelentkezni.";

            switch (error.code) {

                case "auth/invalid-email":
                    message = "Érvénytelen e-mail cím.";
                    break;

                case "auth/user-not-found":
                case "auth/wrong-password":
                case "auth/invalid-credential":
                    message = "Hibás e-mail cím vagy jelszó.";
                    break;

                case "auth/too-many-requests":
                    message = "Túl sok sikertelen próbálkozás. Próbáld később.";
                    break;

                case "auth/network-request-failed":
                    message = "Hálózati hiba. Ellenőrizd az internetkapcsolatot.";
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

    // --------------------------------------------------------
    // CHAT BETÖLTÉSE
    // --------------------------------------------------------

    function loadChatScript() {

        if (chatScriptLoaded) return;

        chatScriptLoaded = true;

        const script = document.createElement("script");

        script.src = CHAT_SCRIPT;
        script.onload = function () {
            console.log("TruckFlow Chat: chat.js betöltve.");
        };

        script.onerror = function () {
            chatScriptLoaded = false;
            console.error("TruckFlow Chat: chat.js betöltése sikertelen.");
            alert("Nem sikerült betölteni a chat.js fájlt!");
        };

        document.body.appendChild(script);
    }

    // --------------------------------------------------------
    // KIJELENTKEZÉS
    // --------------------------------------------------------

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

            alert("Nem sikerült kijelentkezni!\n\n" + error.message);
        }
    };

    // --------------------------------------------------------
    // KIJELENTKEZÉS GOMB
    // --------------------------------------------------------

    function createLogoutButton() {

        if (document.getElementById("chatLogoutBtn")) return;

        const headerActions = document.querySelector(".chat-header-actions");

        if (!headerActions) {
            console.warn("A chat fejléc nem található, kijelentkezés gomb nem helyezhető el.");
            return;
        }

        const button = document.createElement("button");

        button.id = "chatLogoutBtn";
        button.type = "button";
        button.textContent = "Kilépés";
        button.title = "Kijelentkezés";

        button.addEventListener("click", window.ChatLogout);

        headerActions.appendChild(button);
    }

    // --------------------------------------------------------
    // FELHASZNÁLÓ KEZELÉSE
    // --------------------------------------------------------

    async function initializeAuth() {

        createLoginScreen();

        try {

            // A munkamenet csak a böngésző bezárásáig marad aktív.
            await auth.setPersistence(
                firebase.auth.Auth.Persistence.SESSION
            );

            auth.onAuthStateChanged(function (user) {

                if (user) {

                    console.log("Chat felhasználó bejelentkezve:", user.email);

                    // Felhasználói adatok
                    window.chatCurrentUser = user;

                    window.chatUserName =
                        user.displayName ||
                        user.email.split("@")[0];

                    // Admin jogosultság
                    window.chatIsAdmin =
                        (user.email || "").toLowerCase() ===
                        ADMIN_EMAIL.toLowerCase();

                    // Belépési ablak eltüntetése
                    const overlay = document.getElementById("chatLoginOverlay");

                    if (overlay) {
                        overlay.remove();
                    }

                    // Kijelentkezés gomb
                    createLogoutButton();

                    console.log("Chat admin jogosultság:", window.chatIsAdmin);

                    // Chat betöltése csak sikeres belépés után
                    loadChatScript();

                } else {

                    // Nincs bejelentkezett felhasználó
                    window.chatCurrentUser = null;
                    window.chatUserName = null;
                    window.chatIsAdmin = false;

                    chatScriptLoaded = false;

                    const overlay = document.getElementById("chatLoginOverlay");

                    if (!overlay) {
                        createLoginScreen();
                    }
                }
            });

        } catch (error) {

            console.error("Authentication inicializálási hiba:", error);

            showLoginError(
                "Nem sikerült elindítani a bejelentkezést: " +
                error.message
            );
        }
    }

    // --------------------------------------------------------
    // INDÍTÁS
    // --------------------------------------------------------

    initializeAuth();

})();