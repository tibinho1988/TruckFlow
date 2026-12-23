
/* =========================================
   TRUCKFLOW CHAT - MAIN JAVASCRIPT
   ========================================= */

function initChat() {

    // Ne induljon el kétszer.
    if (window.truckFlowChatInitialized) return;
    window.truckFlowChatInitialized = true;

    // A chatDb közvetlenül a /chat ágra mutat!
    const db = window.chatDb || null;

    let currentRoom = "general";
    let messageListener = null;
    let roomsListener = null;
    let messagesQuery = null;
    let roomsRef = null;

    const roomList = document.getElementById("roomList");
    const messageContainer = document.getElementById("messageContainer");
    const messageInput = document.getElementById("messageInput");
    const sendMessageBtn = document.getElementById("sendMessageBtn");
    const characterCounter = document.getElementById("characterCounter");

    const roomModal = document.getElementById("roomModal");
    const newRoomName = document.getElementById("newRoomName");
    const newRoomDescription = document.getElementById("newRoomDescription");

    const currentRoomName = document.getElementById("currentRoomName");
    const roomDescription = document.getElementById("roomDescription");

const addRoomBtn = document.getElementById("addRoomBtn");
const createRoomBtn = document.getElementById("createRoomBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

    const userName = window.chatUserName || "Vendég";
    const currentUser = window.chatCurrentUser || null;

    // ADMIN JOGOSULTSÁG
    const isAdmin = window.chatIsAdmin === true;

    // =====================================
    // DATABASE ELLENŐRZÉS
    // =====================================

    if (!db || typeof db.child !== "function") {
        console.error(
            "TruckFlow Chat: Hibás Firebase kapcsolat!",
            db
        );
    }

    // =====================================
    // ADATBÁZIS ÚTVONALAK
    // =====================================

    function getRoomsRef() {
        return db.child("rooms");
    }

    function getMessagesRef(roomId) {
        return db.child("messages").child(roomId);
    }

// =====================================
// ADMIN GOMB - IDEIGLENES MEGJELENÍTÉS
// =====================================

if (addRoomBtn) {
    addRoomBtn.style.display = "inline-block";
}

if (clearHistoryBtn) {
    clearHistoryBtn.style.display = "inline-flex";
}

    // =====================================
    // ROOM MODAL
    // =====================================

    addRoomBtn?.addEventListener("click", () => {

        if (!isAdmin) return;

        if (!roomModal) return;

        roomModal.classList.add("show");

        newRoomName.value = "";
        newRoomDescription.value = "";

        newRoomName.focus();
    });

    document.getElementById("closeRoomModalBtn")
        ?.addEventListener("click", closeRoomModal);

    document.getElementById("cancelRoomBtn")
        ?.addEventListener("click", closeRoomModal);

    function closeRoomModal() {

        if (!roomModal) return;

        roomModal.classList.remove("show");
    }

    // =====================================
    // CREATE ROOM
    // =====================================

    createRoomBtn?.addEventListener("click", async () => {

        if (!isAdmin || !db) return;

        const name = newRoomName.value.trim();
        const description = newRoomDescription.value.trim();

        if (!name) {
            alert("Add meg a chatszoba nevét!");
            return;
        }

        createRoomBtn.disabled = true;

        try {

            const newRoomRef = getRoomsRef().push();

            await newRoomRef.set({
                name: name,
                description: description,
                createdAt: firebase.database.ServerValue.TIMESTAMP
            });

            closeRoomModal();

            selectRoom(
                newRoomRef.key,
                name,
                description
            );

        } catch (error) {

            console.error("Szoba létrehozási hiba:", error);

            alert(
                "Nem sikerült létrehozni a szobát!\n\n" +
                error.message
            );

        } finally {

            createRoomBtn.disabled = false;
        }
    });

    // =====================================
    // LOAD ROOMS
    // =====================================

    function loadRooms() {

        if (!db || !roomList) return;

        // Korábbi figyelő leállítása.
        if (roomsRef && roomsListener) {
            roomsRef.off("value", roomsListener);
        }

        roomsRef = getRoomsRef();

        roomsListener = snapshot => {

            const rooms = snapshot.val() || {};

            roomList.innerHTML = "";

            // Alapértelmezett közös szoba.
            if (!rooms.general) {

                addRoomElement(
                    "general",
                    "Közös chat",
                    "Közös beszélgetés"
                );
            }

            // Adatbázisban lévő szobák.
            Object.entries(rooms).forEach(([id, room]) => {

                addRoomElement(
                    id,
                    room.name || "Névtelen szoba",
                    room.description || ""
                );
            });

            // Ha a kiválasztott szoba már nem létezik.
            if (currentRoom !== "general" && !rooms[currentRoom]) {

                selectRoom(
                    "general",
                    "Közös chat",
                    "Közös beszélgetés"
                );

                return;
            }

            // Aktuális szoba adatainak frissítése.
            const activeRoom = rooms[currentRoom];

            if (activeRoom) {

                currentRoomName.textContent =
                    activeRoom.name || "Névtelen szoba";

                roomDescription.textContent =
                    activeRoom.description || "";

            } else if (currentRoom === "general") {

                currentRoomName.textContent = "Közös chat";
                roomDescription.textContent = "Közös beszélgetés";
            }

            updateActiveRoom();
        };

        roomsRef.on(
            "value",
            roomsListener,
            error => {
                console.error("Szobalista betöltési hiba:", error);
            }
        );
    }

    // =====================================
    // ROOM ELEMENT
    // =====================================

    function addRoomElement(id, name, description) {

        const item = document.createElement("div");

        item.className = "room-item";
        item.dataset.room = id;

        const icon = document.createElement("span");
        icon.className = "room-icon";
        icon.textContent = "#";

        const roomName = document.createElement("span");
        roomName.className = "room-name";
        roomName.textContent = name;

        item.append(icon, roomName);

        item.addEventListener("click", () => {

            selectRoom(
                id,
                name,
                description
            );
        });

        roomList.appendChild(item);
    }

    // =====================================
    // SELECT ROOM
    // =====================================

    function selectRoom(id, name, description) {

        currentRoom = id;

        currentRoomName.textContent = name;
        roomDescription.textContent = description || "";

        updateActiveRoom();

        loadMessages();
    }

    // =====================================
    // ACTIVE ROOM
    // =====================================

    function updateActiveRoom() {

        document.querySelectorAll(".room-item").forEach(item => {

            item.classList.toggle(
                "active",
                item.dataset.room === currentRoom
            );
        });
    }

    // =====================================
    // LOAD MESSAGES
    // =====================================

    function loadMessages() {

        if (!db || !messageContainer) return;

        // Pontosan a korábbi Query figyelőt állítjuk le.
        if (messagesQuery && messageListener) {

            messagesQuery.off(
                "value",
                messageListener
            );
        }

        messageContainer.innerHTML = "";

        const messagesRef = getMessagesRef(currentRoom);

        messagesQuery = messagesRef
            .orderByChild("timestamp")
            .limitToLast(100);

        const welcome = document.createElement("div");

        welcome.className = "welcome-message";

        welcome.innerHTML = `
            <div class="welcome-icon">#</div>
            <h2>Üdvözöl a TruckFlow Chat!</h2>
            <p>Ez a közös beszélgetés kezdete.</p>
        `;

        messageListener = snapshot => {

            messageContainer.innerHTML = "";

            if (!snapshot.exists()) {

                messageContainer.appendChild(welcome);

                return;
            }

            snapshot.forEach(child => {

                renderMessage(child.val());
            });

            scrollToBottom();
        };

        messagesQuery.on(
            "value",
            messageListener,
            error => {
                console.error("Üzenetek betöltési hiba:", error);
            }
        );
    }

    // =====================================
    // RENDER MESSAGE
    // =====================================

    function renderMessage(message) {

        const item = document.createElement("div");
        item.className = "message-item";

        const avatar = document.createElement("div");
        avatar.className = "message-avatar";

        const name = message.name || "Vendég";

        avatar.textContent =
            name.substring(0, 2).toUpperCase();

        const content = document.createElement("div");
        content.className = "message-content";

        const meta = document.createElement("div");
        meta.className = "message-meta";

        const sender = document.createElement("strong");
        sender.textContent = name;

        const time = document.createElement("span");

        if (message.timestamp) {

            time.textContent = new Date(message.timestamp)
                .toLocaleString("hu-HU", {
                    hour: "2-digit",
                    minute: "2-digit"
                });
        }

        meta.append(sender, time);

        const text = document.createElement("div");
        text.className = "message-text";
        text.textContent = message.text || "";

        content.append(meta, text);

        item.append(avatar, content);

        messageContainer.appendChild(item);
    }

    // =====================================
    // SEND MESSAGE
    // =====================================

    async function sendMessage() {

        if (!db) {

            alert("A Firebase-kapcsolat még nincs beállítva.");

            return;
        }

        const text = messageInput.value.trim();

        if (!text) return;

        if (text.length > 2000) {

            alert("Az üzenet maximum 2000 karakter lehet!");

            return;
        }

        sendMessageBtn.disabled = true;

        try {

            await getMessagesRef(currentRoom).push({

                name: userName,

                uid: currentUser ? currentUser.uid : null,

                text: text,

                timestamp:
                    firebase.database.ServerValue.TIMESTAMP
            });

            messageInput.value = "";

            updateCharacterCounter();

            messageInput.style.height = "auto";

        } catch (error) {

            console.error("Üzenetküldési hiba:", error);

            alert(
                "Nem sikerült elküldeni az üzenetet!\n\n" +
                error.message
            );

        } finally {

            sendMessageBtn.disabled = false;

            messageInput.focus();
        }
    }

    sendMessageBtn?.addEventListener(
        "click",
        sendMessage
    );

    // =====================================
    // ENTER = SEND
    // SHIFT + ENTER = NEW LINE
    // =====================================

    messageInput?.addEventListener("keydown", event => {

        if (
            event.key === "Enter" &&
            !event.shiftKey
        ) {

            event.preventDefault();

            sendMessage();
        }
    });

    // =====================================
    // CHARACTER COUNTER
    // =====================================

    function updateCharacterCounter() {

        if (!characterCounter || !messageInput) return;

        characterCounter.textContent =
            messageInput.value.length + " / 2000";
    }

    messageInput?.addEventListener("input", () => {

        updateCharacterCounter();

        messageInput.style.height = "auto";

        messageInput.style.height =
            Math.min(messageInput.scrollHeight, 130) + "px";
    });

    // =====================================
    // SCROLL
    // =====================================

    function scrollToBottom() {

        messageContainer.scrollTop =
            messageContainer.scrollHeight;
    }

    // =====================================
    // ClearHistory
    // =====================================

// =====================================
// CLEAR HISTORY - ADMIN ONLY
// =====================================

clearHistoryBtn?.addEventListener("click", async () => {

    // Admin ellenőrzés.
    if (!isAdmin) {
        alert("Ehhez a művelethez nincs jogosultságod!");
        return;
    }

    if (!db) {
        alert("Nincs Firebase-kapcsolat!");
        return;
    }

    // Megerősítés.
    const confirmed = confirm(
        "FIGYELEM!\n\n" +
        "Biztosan törölni szeretnéd az ÖSSZES chatszoba teljes üzenetelőzményét?\n\n" +
        "A szobák és azok beállításai megmaradnak.\n" +
        "A törölt üzenetek nem állíthatók vissza!"
    );

    if (!confirmed) return;

    clearHistoryBtn.disabled = true;

    try {

        // Kizárólag az üzenetek törlése.
        // A rooms ág érintetlen marad!
        await db.child("messages").remove();

        // Aktuális beszélgetés frissítése.
        loadMessages();

        alert("Az összes chatelőzmény sikeresen törölve!");

    } catch (error) {

        console.error("ClearHistory hiba:", error);

        alert(
            "Nem sikerült törölni a chatelőzményeket!\n\n" +
            error.message
        );

    } finally {

        clearHistoryBtn.disabled = false;
    }
});

    // =====================================
    // REFRESH
    // =====================================

    document.getElementById("chatRefreshBtn")
        ?.addEventListener("click", () => {

            loadRooms();

            loadMessages();
        });

    // =====================================
    // ROOM INFORMATION
    // =====================================

    document.getElementById("roomInfoBtn")
        ?.addEventListener("click", () => {

            alert(
                "Chatszoba: " +
                currentRoomName.textContent +
                "\n\n" +
                roomDescription.textContent
            );
        });

    // =====================================
    // START APPLICATION
    // =====================================

    loadRooms();

    // Alapértelmezett szoba megnyitása.
    selectRoom(
        "general",
        "Közös chat",
        "Közös beszélgetés"
    );

    updateCharacterCounter();

    console.log("TruckFlow Chat inicializálva.");

}

// =========================================
// INDÍTÁS
// =========================================

// Normál betöltés és dinamikus scriptbetöltés kezelése.
if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initChat,
        { once: true }
    );

} else {

    initChat();
}
