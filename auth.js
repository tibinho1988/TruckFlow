(function (global) {
    "use strict";

    const ADMIN_EMAIL = "tibinho1988@gmail.com";

    const STYLE = `
        .tf-auth-overlay {
            position: fixed; inset: 0; z-index: 99999;
            display: flex; align-items: center; justify-content: center;
            padding: 18px;
            background: radial-gradient(circle at top, #2b659c 0%, #1d4b7a 55%, #153659 100%);
            font-family: Arial, sans-serif;
        }
        .tf-auth-card {
            width: min(380px, 95vw);
            padding: 28px;
            border-radius: 12px;
            background: linear-gradient(180deg, #1f3b66 0%, #0d1a2e 100%);
            border: 1.5px solid rgba(125, 211, 252, 0.6);
            box-shadow: 0 20px 50px rgba(1, 4, 12, 0.85);
            color: #f3f9ff;
        }
        .tf-auth-card h1 { margin: 0 0 6px; font-size: 22px; }
        .tf-auth-card p { margin: 0 0 18px; color: #b4c7e0; font-size: 13px; }
        .tf-auth-card label { display: block; margin: 12px 0 6px; font-size: 12.5px; font-weight: 700; }
        .tf-auth-card input {
            width: 100%; padding: 10px 12px; border-radius: 7px;
            border: 1px solid rgba(147, 197, 253, 0.6);
            background: #060e1d; color: #fff; outline: none;
        }
        .tf-auth-card input:focus { border-color: #7dd3fc; }
        .tf-auth-btn {
            width: 100%; margin-top: 18px; padding: 11px;
            border: 1px solid rgba(147, 197, 253, 0.75); border-radius: 8px;
            background: linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%);
            color: #fff; font-weight: 800; font-size: 14px; cursor: pointer;
        }
        .tf-auth-btn:disabled { opacity: 0.6; cursor: default; }
        .tf-auth-error { min-height: 18px; margin-top: 12px; color: #fecdd3; font-size: 12.5px; font-weight: 600; }
        .tf-auth-locked .header,
        .tf-auth-locked .container { visibility: hidden; }
        .tf-logout-btn {
            margin-left: 8px; padding: 7px 13px; border-radius: 7px;
            border: 1px solid rgba(186, 230, 253, 0.65);
            background: linear-gradient(180deg, #475569 0%, #334155 100%);
            color: #fff; font-weight: 700; font-size: 13px; cursor: pointer;
        }
    `;

    let overlay = null;
    let errorEl = null;
    let formEl = null;
    let submitBtn = null;

    function injectStyle() {
        if (document.getElementById("tfAuthStyle")) return;
        const s = document.createElement("style");
        s.id = "tfAuthStyle";
        s.textContent = STYLE;
        document.head.appendChild(s);
    }

    function buildOverlay() {
        overlay = document.createElement("div");
        overlay.className = "tf-auth-overlay";
        overlay.id = "tfAuthOverlay";
        overlay.innerHTML =
            '<form class="tf-auth-card" id="tfLoginForm">' +
                "<h1>TruckFlow</h1>" +
                "<p>Jelentkezz be a folytatáshoz.</p>" +
                '<label for="tfLoginEmail">E-mail cím</label>' +
                '<input type="email" id="tfLoginEmail" autocomplete="username" required>' +
                '<label for="tfLoginPassword">Jelszó</label>' +
                '<input type="password" id="tfLoginPassword" autocomplete="current-password" required>' +
                '<button type="submit" class="tf-auth-btn" id="tfLoginBtn">Bejelentkezés</button>' +
                '<div class="tf-auth-error" id="tfLoginError"></div>' +
            "</form>";
        document.body.appendChild(overlay);

        formEl = document.getElementById("tfLoginForm");
        errorEl = document.getElementById("tfLoginError");
        submitBtn = document.getElementById("tfLoginBtn");

        formEl.addEventListener("submit", onSubmit);
    }

    function addLogoutButton() {
        const actions = document.querySelector(".header-right .header-actions");
        if (!actions || document.getElementById("tfLogoutBtn")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.id = "tfLogoutBtn";
        btn.className = "tf-logout-btn";
        btn.textContent = "Kijelentkezés";
        btn.addEventListener("click", function () {
            global.TruckFlowFirebase.auth.signOut();
        });
        actions.appendChild(btn);
    }

    function getFirebaseError(error) {
        const messages = {
            "auth/invalid-email": "Érvénytelen e-mail cím.",
            "auth/user-not-found": "A felhasználó nem található.",
            "auth/wrong-password": "Hibás jelszó.",
            "auth/invalid-credential": "Hibás e-mail cím vagy jelszó.",
            "auth/too-many-requests": "Túl sok próbálkozás. Próbáld később."
        };
        return messages[error.code] || error.message || "Ismeretlen hiba.";
    }

    async function onSubmit(ev) {
        ev.preventDefault();
        errorEl.textContent = "";
        submitBtn.disabled = true;

        const email = document.getElementById("tfLoginEmail").value.trim();
        const password = document.getElementById("tfLoginPassword").value;

        try {
            await global.TruckFlowFirebase.auth.signInWithEmailAndPassword(email, password);
        } catch (error) {
            errorEl.textContent = getFirebaseError(error);
        } finally {
            submitBtn.disabled = false;
        }
    }

    function unlock() {
        document.body.classList.remove("tf-auth-locked");
        if (overlay) overlay.remove();
        overlay = null;
        addLogoutButton();
        document.dispatchEvent(new CustomEvent("truckflow:admin-ready"));
    }

    function lock() {
        document.dispatchEvent(new CustomEvent("truckflow:admin-lost"));
        document.body.classList.add("tf-auth-locked");
        if (!overlay) buildOverlay();
        document.getElementById("tfLoginPassword").value = "";
        errorEl.textContent = "";
    }

    function onAuthChanged(user) {
        if (!user) {
            lock();
            return;
        }
        const email = String(user.email || "").trim().toLowerCase();
        if (email !== ADMIN_EMAIL.toLowerCase()) {
            lock();
            if (errorEl) errorEl.textContent = "Ehhez a fiókhoz nincs hozzáférésed.";
            global.TruckFlowFirebase.auth.signOut();
            return;
        }
        unlock();
    }

    function boot() {
        if (!document.body) return;
        injectStyle();
        document.body.classList.add("tf-auth-locked");
        global.TruckFlowFirebase.auth.onAuthStateChanged(onAuthChanged);
    }

    global.TruckFlowAuth = {
        logout: function () { return global.TruckFlowFirebase.auth.signOut(); },
        isAdmin: function () {
            const u = global.TruckFlowFirebase.auth.currentUser;
            return !!u && String(u.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();
        }
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
})(window);