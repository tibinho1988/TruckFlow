
(function () {
    "use strict";

    var auth = window.chatAuth;
    var db = window.chatDB;

    var roomsRef = db.ref(window.CHAT_ROOMS_PATH);
    var messagesRef = db.ref(window.CHAT_MESSAGES_PATH);

    var currentUser = null;
    var isAdmin = false;
    var activeRoomId = null;

    var roomsCache = {};
    var roomListener = null;
    var messageListener = null;

    var loginScreen = document.getElementById("loginScreen");
    var loginForm = document.getElementById("loginForm");
    var loginError = document.getElementById("loginError");

    var chatApp = document.getElementById("chatApp");
    var currentUserLabel = document.getElementById("currentUser");
    var adminLabel = document.getElementById("adminLabel");

    var roomList = document.getElementById("roomList");
    var addRoomBtn = document.getElementById("addRoomBtn");
    var clearHistoryBtn = document.getElementById("clearHistoryBtn");
    var deleteRoomBtn = document.getElementById("deleteRoomBtn");

    var activeRoomName = document.getElementById("activeRoomName");
    var roomInfo = document.getElementById("roomInfo");

    var messagesContainer = document.getElementById("messages");
    var messageForm = document.getElementById("messageForm");
    var messageInput = document.getElementById("messageInput");
    var sendBtn = document.getElementById("sendBtn");

    var logoutBtn = document.getElementById("logoutBtn");


    // --------------------------------------------------
    // AUTHENTICATION
    // --------------------------------------------------

    loginForm.addEventListener("submit", function (event) {

        event.preventDefault();

        loginError.textContent = "";

        var email = document.getElementById("loginEmail").value.trim();
        var password = document.getElementById("loginPassword").value;

        auth.signInWithEmailAndPassword(email, password)
            .catch(function (error) {

                console.error("Bejelentkezési hiba:", error);

                loginError.textContent =
                    "Bejelentkezési hiba: " + error.message;
            });
    });


    if (window.chatOpenedFromTruckFlow) {

        // A TruckFlow-ból nyitott chat átveszi
        // a már bejelentkezett felhasználót.

        logoutBtn.textContent = "Chat bezárása";

        logoutBtn.addEventListener("click", function () {
            window.close();
        });

        auth.onAuthStateChanged(function (user) {

            if (user) {
                HandleAuthenticatedUser(user);
            } else {

                currentUser = null;
                isAdmin = false;

                StopChat();

                chatApp.classList.add("hidden");
                loginScreen.classList.remove("hidden");

                loginError.textContent =
                    "A TruckFlow munkamenete lejárt. Jelentkezz be újra a TruckFlow-ban.";
            }
        });

    } else {

        // Közvetlen chat URL megnyitásakor
        // külön bejelentkezést kérünk.

        auth.setPersistence(firebase.auth.Auth.Persistence.NONE)
            .then(function () {
                return auth.signOut();
            })
            .then(function () {

                auth.onAuthStateChanged(function (user) {

                    if (user) {
                        HandleAuthenticatedUser(user);
                    } else {

                        currentUser = null;
                        isAdmin = false;

                        StopChat();

                        chatApp.classList.add("hidden");
                        loginScreen.classList.remove("hidden");
                    }
                });

            })
            .catch(function (error) {

                console.error("Authentication hiba:", error);

                loginError.textContent =
                    "Firebase hiba: " + error.message;
            });

        logoutBtn.addEventListener("click", function () {
            auth.signOut();
        });
    }


    // --------------------------------------------------
    // BEJELENTKEZETT FELHASZNÁLÓ KEZELÉSE
    // --------------------------------------------------

    function HandleAuthenticatedUser(user) {

        currentUser = user;

        isAdmin =
            (user.email || "").toLowerCase() ===
            window.CHAT_ADMIN_EMAIL.toLowerCase();

        loginScreen.classList.add("hidden");
        chatApp.classList.remove("hidden");

        currentUserLabel.textContent =
            user.email || "Felhasználó";

        adminLabel.classList.toggle("hidden", !isAdmin);
        addRoomBtn.classList.toggle("hidden", !isAdmin);
        clearHistoryBtn.classList.toggle("hidden", !isAdmin);

        StartChat();
    }


    // --------------------------------------------------
    // CHAT INDÍTÁS / LEÁLLÍTÁS
    // --------------------------------------------------

    function StartChat() {

        StopChat();

        roomListener = function (snapshot) {

            roomsCache = {};

            snapshot.forEach(function (child) {
                roomsCache[child.key] = child.val();
            });

            RenderRooms();

            if (activeRoomId && !roomsCache[activeRoomId]) {
                SelectRoom(null);
            }
        };

        roomsRef.orderByChild("createdAt").on("value", roomListener);
    }


    function StopChat() {

        if (roomListener) {

            roomsRef.orderByChild("createdAt")
                .off("value", roomListener);

            roomListener = null;
        }

        if (messageListener && activeRoomId) {

            messagesRef.child(activeRoomId)
                .orderByChild("createdAt")
                .off("value", messageListener);

            messageListener = null;
        }

        activeRoomId = null;
        roomsCache = {};
    }


    // --------------------------------------------------
    // SZOBA LISTA
    // --------------------------------------------------

    function RenderRooms() {

        roomList.innerHTML = "";

        var ids = Object.keys(roomsCache);

        if (ids.length === 0) {

            roomList.innerHTML =
                '<div class="empty-message">Még nincs létrehozott szoba.</div>';

            return;
        }

        ids.forEach(function (roomId) {

            var room = roomsCache[roomId];

            var button = document.createElement("button");

            button.type = "button";
            button.className = "room-item";

            if (activeRoomId === roomId) {
                button.classList.add("active");
            }

            var icon = document.createElement("span");

            icon.className = "room-icon";
            icon.textContent = "💬";

            var name = document.createElement("span");

            name.textContent = room.name || "Névtelen szoba";

            button.appendChild(icon);
            button.appendChild(name);

            button.addEventListener("click", function () {
                SelectRoom(roomId);
            });

            roomList.appendChild(button);
        });
    }


    // --------------------------------------------------
    // SZOBA KIVÁLASZTÁSA
    // --------------------------------------------------

    function SelectRoom(roomId) {

        if (messageListener && activeRoomId) {

            messagesRef.child(activeRoomId)
                .orderByChild("createdAt")
                .limitToLast(300)
                .off("value", messageListener);

            messageListener = null;
        }

        activeRoomId = roomId;

        RenderRooms();

        if (!roomId || !roomsCache[roomId]) {

            activeRoomName.textContent = "Válassz egy szobát";
            roomInfo.textContent = "TruckFlow Chat";

            messagesContainer.innerHTML =
                '<div class="welcome-message">' +
                    '<h2>Üdvözöl a TruckFlow Chat!</h2>' +
                    '<p>Válassz egy szobát a beszélgetés megkezdéséhez.</p>' +
                '</div>';

            messageInput.disabled = true;
            sendBtn.disabled = true;

            deleteRoomBtn.classList.add("hidden");
            clearHistoryBtn.classList.add("hidden");

            return;
        }

        var room = roomsCache[roomId];

        activeRoomName.textContent = room.name;
        roomInfo.textContent = "Közös beszélgetés";

        messageInput.disabled = false;
        sendBtn.disabled = false;

        deleteRoomBtn.classList.toggle("hidden", !isAdmin);
        clearHistoryBtn.classList.toggle("hidden", !isAdmin);

        messagesContainer.innerHTML =
            '<div class="empty-message">Üzenetek betöltése...</div>';

        messageListener = function (snapshot) {
            RenderMessages(snapshot);
        };

        messagesRef.child(roomId)
            .orderByChild("createdAt")
            .limitToLast(300)
            .on("value", messageListener);
    }


    // --------------------------------------------------
    // ÜZENETEK MEGJELENÍTÉSE
    // --------------------------------------------------

    function RenderMessages(snapshot) {

        messagesContainer.innerHTML = "";

        if (!snapshot.exists()) {

            messagesContainer.innerHTML =
                '<div class="empty-message">Még nincs üzenet ebben a szobában.</div>';

            return;
        }

        snapshot.forEach(function (child) {

            var data = child.val();

            var message = document.createElement("div");

            message.className = "message";

            if (data.senderUid === currentUser.uid) {
                message.classList.add("own");
            }

            var header = document.createElement("div");

            header.className = "message-header";

            var sender = document.createElement("span");

            sender.className = "message-sender";

            sender.textContent =
                data.senderName ||
                data.senderEmail ||
                "Ismeretlen";

            var time = document.createElement("span");

            time.className = "message-time";
            time.textContent = FormatTime(data.createdAt);

            header.appendChild(sender);
            header.appendChild(time);

            var content = document.createElement("div");

            content.className = "message-content";
            content.textContent = data.text || "";

            message.appendChild(header);
            message.appendChild(content);

            messagesContainer.appendChild(message);
        });

        messagesContainer.scrollTop =
            messagesContainer.scrollHeight;
    }


    // --------------------------------------------------
    // IDŐ FORMÁZÁSA
    // --------------------------------------------------

    function FormatTime(timestamp) {

        if (!timestamp) return "";

        var date = new Date(timestamp);

        return date.toLocaleString("hu-HU", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        });
    }


    // --------------------------------------------------
    // ÜZENETKÜLDÉS
    // --------------------------------------------------

    messageForm.addEventListener("submit", function (event) {

        event.preventDefault();

        if (!currentUser || !activeRoomId) return;

        var text = messageInput.value.trim();

        if (!text) return;

        if (text.length > 2000) {

            alert("Az üzenet maximum 2000 karakter lehet.");

            return;
        }

        sendBtn.disabled = true;

        var message = {

            text: text,

            senderName:
                currentUser.displayName ||
                (currentUser.email || "Felhasználó").split("@")[0],

            senderEmail: currentUser.email || "",

            senderUid: currentUser.uid,

            createdAt: firebase.database.ServerValue.TIMESTAMP
        };

        messagesRef.child(activeRoomId)
            .push(message)

            .then(function () {

                messageInput.value = "";
                messageInput.focus();
            })

            .catch(function (error) {

                console.error("Üzenetküldési hiba:", error);

                alert(
                    "Nem sikerült elküldeni az üzenetet: " +
                    error.message
                );
            })

            .finally(function () {

                sendBtn.disabled = false;
            });
    });


    // --------------------------------------------------
    // ÚJ SZOBA LÉTREHOZÁSA - ADMIN
    // --------------------------------------------------

    addRoomBtn.addEventListener("click", function () {

        if (!isAdmin || !currentUser) return;

        var name = prompt("Új chat szoba neve:");

        if (name === null) return;

        name = name.trim();

        if (!name) {

            alert("A szoba neve nem lehet üres.");

            return;
        }

        if (name.length > 40) {

            alert("A szoba neve maximum 40 karakter lehet.");

            return;
        }

        var newRoom = roomsRef.push();

        newRoom.set({

            name: name,

            createdAt: firebase.database.ServerValue.TIMESTAMP,

            createdBy: currentUser.uid
        })

        .then(function () {

            return newRoom.once("value");
        })

        .then(function (snapshot) {

            roomsCache[newRoom.key] = snapshot.val();

            SelectRoom(newRoom.key);
        })

        .catch(function (error) {

            console.error(error);

            alert(
                "Nem sikerült létrehozni a szobát: " +
                error.message
            );
        });
    });


    // --------------------------------------------------
    // KIVÁLASZTOTT SZOBA ÜZENETEINEK ÜRÍTÉSE
    // --------------------------------------------------

    clearHistoryBtn.addEventListener("click", function () {

        if (!isAdmin || !activeRoomId) return;

        var room = roomsCache[activeRoomId];

        if (!room) return;

        var confirmed = confirm(
            'Biztosan törlöd a(z) "' +
            room.name +
            '" szoba összes üzenetét?\n\nA szoba megmarad.'
        );

        if (!confirmed) return;

        var selectedMessagesRef =
            messagesRef.child(activeRoomId);

        selectedMessagesRef.once("value")

            .then(function (snapshot) {

                var deletions = [];

                snapshot.forEach(function (child) {

                    deletions.push(child.ref.remove());
                });

                return Promise.all(deletions);
            })

            .then(function () {

                alert("A szoba üzenetei törölve lettek.");
            })

            .catch(function (error) {

                console.error(error);

                alert(
                    "Nem sikerült üríteni a chatet: " +
                    error.message
                );
            });
    });


    // --------------------------------------------------
    // SZOBA TÖRLÉSE - ADMIN
    // --------------------------------------------------

    deleteRoomBtn.addEventListener("click", function () {

        if (!isAdmin || !activeRoomId) return;

        var room = roomsCache[activeRoomId];

        if (!room) return;

        var confirmed = confirm(
            'Biztosan törlöd a(z) "' +
            room.name +
            '" szobát és az összes hozzá tartozó üzenetet?'
        );

        if (!confirmed) return;

        var roomId = activeRoomId;

        messagesRef.child(roomId).once("value")

            .then(function (snapshot) {

                var deletions = [];

                snapshot.forEach(function (child) {

                    deletions.push(child.ref.remove());
                });

                return Promise.all(deletions);
            })

            .then(function () {

                return roomsRef.child(roomId).remove();
            })

            .then(function () {

                SelectRoom(null);
            })

            .catch(function (error) {

                console.error(error);

                alert(
                    "Nem sikerült törölni a szobát: " +
                    error.message
                );
            });
    });

})();
