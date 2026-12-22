/* ============================================================
   BEJELENTKEZÉS (Firebase Authentication)
   Az app csak sikeres bejelentkezés után indul el.
   ============================================================ */

(function () {
    "use strict";

    var auth = firebase.auth();
    var appStarted = false;

    var overlay = document.createElement("div");
    overlay.style.cssText =
        "position:fixed;inset:0;z-index:5000;background:#1f2937;" +
        "display:flex;align-items:center;justify-content:center;padding:16px";

    overlay.innerHTML =
        '<form style="background:#fff;border-radius:10px;padding:24px;width:320px;max-width:100%">' +
            '<h2 style="margin:0 0 16px">TruckFlow</h2>' +
            '<input type="email" name="email" placeholder="E-mail" autocomplete="username" required style="margin-bottom:10px">' +
            '<input type="password" name="password" placeholder="Jelszó" autocomplete="current-password" required style="margin-bottom:10px">' +
            '<button type="submit" class="header-btn" style="width:100%">Bejelentkezés</button>' +
            '<div class="assignment-message" style="margin-top:8px"></div>' +
        '</form>';

    document.body.appendChild(overlay);

    var form = overlay.querySelector("form");
    var message = overlay.querySelector(".assignment-message");

    form.addEventListener("submit", function (event) {
        event.preventDefault();
        message.textContent = "";

auth.signInWithEmailAndPassword(form.email.value.trim(), form.password.value)
    .catch(function (error) {

        console.error("Bejelentkezési hiba:", error);

        message.textContent =
            "Hibakód: " + error.code + "\n" +
            "Üzenet: " + error.message;

    });
    });

    function AddLogoutButton() {
        var actions = document.querySelector(".header-actions");
        if (!actions) return;

        var button = document.createElement("button");
        button.type = "button";
        button.className = "header-btn";
        button.textContent = "Kijelentkezés";
        button.onclick = function () {
            auth.signOut();
        };
        actions.appendChild(button);
    }

    auth.onAuthStateChanged(function (user) {
        if (user) {
            overlay.style.display = "none";

            if (!appStarted) {
                appStarted = true;
                AddLogoutButton();
                StartApp();
            }
        } else if (appStarted) {
            /* Kijelentkezés után újratöltünk, hogy ne maradjon adat a képernyőn. */
            location.reload();
        } else {
            overlay.style.display = "flex";
        }
    });

    /* A naplóba a bejelentkezett felhasználó kerül. */
    window.GetCurrentUser = function () {
        return auth.currentUser ? auth.currentUser.email : "Ismeretlen";
    };
})();
