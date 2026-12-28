/* =========================================================
   TRUCKFLOW CHAT
   Version: 2.3.2 (Full, tibinho1988 Admin + Separate ChatLog)
   Files: chat.html / chat.css / chat.js
   Firebase: chat-firebase.js
   ========================================================= */

(function () {
    "use strict";

    if (window.truckFlowChatInitialized) return;
    window.truckFlowChatInitialized = true;

    const ADMIN_EMAIL = "tibinho1988@gmail.com";
    const LOCAL_CHAT_LOG_KEY = "TruckFlow_ChatLog_v1";

    const TEST_USER = {
        uid: "testuser1",
        name: "TestUser1"
    };

    const MAX_MESSAGE_LENGTH = 2000;

    let db = null;
    let logDb = null;
    let currentUser = null;
    let adminName = "Admin";
    let adminUid = "admin";
    let isAdmin = false;
    let handlersReady = false;
    let statusTimer = null;
    let connectionTimer = null;

    let currentRoom = "general";
    let roomsListener = null;
    let messageListener = null;
    let messageQuery = null;

    let rooms = {};
    let currentMessages = [];

    let adminReply = null;
    let testReply = null;
    let importingRooms = false;

    const $ = id => document.getElementById(id);

    const el = {
        authScreen: $("authScreen"),
        appShell: $("appShell"),
        loginForm: $("loginForm"),
        loginEmail: $("loginEmail"),
        loginPassword: $("loginPassword"),
        loginError: $("loginError"),
        logoutBtn: $("logoutBtn"),
        signedInUser: $("signedInUser"),

        roomList: $("roomList"),
        addRoomBtn: $("addRoomBtn"),
        roomModal: $("roomModal"),
        newRoomName: $("newRoomName"),
        newRoomDescription: $("newRoomDescription"),
        createRoomBtn: $("createRoomBtn"),
        closeRoomModalBtn: $("closeRoomModalBtn"),
        cancelRoomBtn: $("cancelRoomBtn"),

        currentRoomName: $("currentRoomName"),
        roomDescription: $("roomDescription"),
        clearHistoryBtn: $("clearHistoryBtn"),
        loadChatRoomBtn: $("loadChatRoomBtn"),
        roomInfoBtn: $("roomInfoBtn"),
        chatRefreshBtn: $("chatRefreshBtn"),

        adminDisplayName: $("adminDisplayName"),
        messageContainer: $("messageContainer"),
        messageInput: $("messageInput"),
        sendMessageBtn: $("sendMessageBtn"),
        characterCounter: $("characterCounter"),
        adminReplyPreview: $("adminReplyPreview"),
        adminReplyText: $("adminReplyText"),
        adminCancelReply: $("adminCancelReply"),

        testMessageContainer: $("testMessageContainer"),
        testMessageInput: $("testMessageInput"),
        testSendMessageBtn: $("testSendMessageBtn"),
        testCharacterCounter: $("testCharacterCounter"),
        testReplyPreview: $("testReplyPreview"),
        testReplyText: $("testReplyText"),
        testCancelReply: $("testCancelReply"),

        loadRoomModal: $("loadRoomModal"),
        loadRoomData: $("loadRoomData"),
        executeLoadRoomBtn: $("executeLoadRoomBtn"),
        closeLoadRoomModalBtn: $("closeLoadRoomModalBtn"),
        cancelLoadRoomBtn: $("cancelLoadRoomBtn"),
        loadRoomResult: $("loadRoomResult"),

        statusMessage: $("statusMessage")
    };

    /* =====================================================
       SEPARATE CHAT LOGGING
       ===================================================== */

    function appendLocalChatLog(entry) {
        try {
            const raw = localStorage.getItem(LOCAL_CHAT_LOG_KEY);
            const list = raw ? JSON.parse(raw) : [];
            list.push(entry);
            if (list.length > 2000) {
                list.splice(0, list.length - 2000);
            }
            localStorage.setItem(LOCAL_CHAT_LOG_KEY, JSON.stringify(list));
        } catch (_) {
            // ignore storage quota errors
        }
    }

    function writeChatLog(actionType, roomId, details) {
        const now = Date.now();
        const targetRoomId = roomId || currentRoom || "general";
        const entry = {
            actionType,
            roomId: targetRoomId,
            roomName: (rooms[targetRoomId] && rooms[targetRoomId].name) || targetRoomId,
            actorUid: currentUser ? currentUser.uid : "unknown",
            actorEmail: currentUser ? (currentUser.email || "") : "",
            isAdmin: !!isAdmin,
            timestamp: now,
            date: formatDate(now),
            time: formatTime(now),
            details: details || {}
        };

        appendLocalChatLog(entry);

        if (logDb) {
            const targetRef = logDb.child(targetRoomId).push();
            targetRef.set({
                ...entry,
                timestamp: serverTimestamp()
            }).catch(err => {
                console.warn("ChatLog írási hiba:", err);
            });
        }
    }

    function isAdminUser(user) {
        if (!user) return false;
        if (user.local === true) return true;
        const email = String(user.email || "").trim().toLowerCase();
        return email === ADMIN_EMAIL.toLowerCase();
    }

    /* =====================================================
       INITIALIZATION
       ===================================================== */

    function initChat() {
        if (!window.chatApp || !window.chatAuth || !window.chatDb) {
            showFatalError(
                "A Firebase nem érhető el. Ellenőrizd a chat-firebase.js fájlt és a Firebase SDK betöltését."
            );
            return;
        }

        db = window.chatDb;
        logDb = window.chatLogDb || null;

        if (window.location.protocol === "file:") {
            if (el.loginEmail) el.loginEmail.type = "text";
            const emailLabel = document.querySelector('label[for="loginEmail"]');
            if (emailLabel) emailLabel.textContent = "Felhasználónév";
        }

        setupLogin();
        setupEventHandlers();
        setupInputHandlers();
        watchConnection();

        window.chatAuth.onAuthStateChanged(user => {
            detachListeners();
            resetState();

            if (user) {
                startAuthenticatedSession(user);
            } else {
                currentUser = null;
                showLogin();
            }
        });
    }

    function resetState() {
        rooms = {};
        currentMessages = [];
        currentRoom = "general";

        cancelReply("admin");
        cancelReply("test");

        closeRoomModal();
        closeLoadRoomModal();

        [el.messageInput, el.testMessageInput].forEach(input => {
            if (input) input.value = "";
        });

        [el.messageContainer, el.testMessageContainer, el.roomList].forEach(node => {
            if (node) node.innerHTML = "";
        });
    }

    function watchConnection() {
        if (!db || !db.root) return;

        db.root.child(".info/connected").on("value", snapshot => {
            clearTimeout(connectionTimer);

            if (snapshot.val() === true) {
                showStatus("Kapcsolódva.");
                return;
            }

            connectionTimer = setTimeout(() => {
                showStatus(
                    "Nincs kapcsolat az adatbázissal. Ellenőrizd az internetet és a databaseURL-t a chat-firebase.js fájlban.",
                    true
                );
            }, 8000);
        });
    }

    function startAuthenticatedSession(user) {
        currentUser = user;
        adminUid = user.uid;
        adminName = user.displayName || user.email || "Admin";
        isAdmin = isAdminUser(user);

        db = window.chatDb;
        logDb = window.chatLogDb || null;

        if (el.loginForm) el.loginForm.reset();

        showApplication();
        writeChatLog("LOGIN", "general", { displayName: adminName });
        initializeApplication();
    }

    function showApplication() {
        if (el.authScreen) el.authScreen.classList.add("hidden");
        if (el.appShell) el.appShell.classList.remove("hidden");

        if (el.signedInUser) {
            el.signedInUser.textContent =
                currentUser.displayName ||
                currentUser.email ||
                currentUser.uid;
        }

        if (el.adminDisplayName) el.adminDisplayName.textContent = adminName;

        document.querySelectorAll(".admin-only").forEach(element => {
            element.classList.toggle("hidden", !isAdmin);
        });

        const testPanel = document.querySelector(".test-panel");
        const workspace = document.querySelector(".chat-workspace");
        const panelLabel = document.querySelector(
            ".admin-panel .panel-heading span:not(.panel-status)"
        );
        const adminAvatar = document.querySelector(".admin-avatar");

        if (testPanel) testPanel.classList.toggle("hidden", !isAdmin);
        if (workspace) workspace.classList.toggle("single", !isAdmin);
        if (panelLabel) {
            panelLabel.textContent = isAdmin ? "Admin panel" : "Saját üzeneteid";
        }
        if (adminAvatar) adminAvatar.textContent = initial(adminName);
    }

    function showLogin() {
        if (el.appShell) el.appShell.classList.add("hidden");
        if (el.authScreen) el.authScreen.classList.remove("hidden");
    }

    function showFatalError(message) {
        if (el.authScreen) {
            el.authScreen.classList.remove("hidden");
            el.authScreen.innerHTML = `
                <div class="auth-card">
                    <h2>TruckFlow Chat</h2>
                    <p class="error-text">${escapeHtml(message)}</p>
                </div>
            `;
        } else {
            alert(message);
        }
    }

    /* =====================================================
       LOGIN / LOGOUT
       ===================================================== */

    function setupLogin() {
        if (el.loginForm) {
            el.loginForm.addEventListener("submit", async event => {
                event.preventDefault();

                const email = el.loginEmail.value.trim();
                const password = el.loginPassword.value;

                if (!email || !password) return;
                if (el.loginError) el.loginError.textContent = "";

                try {
                    await window.chatAuth.signInWithEmailAndPassword(email, password);
                } catch (error) {
                    if (el.loginError) {
                        el.loginError.textContent = getFirebaseError(error);
                    }
                }
            });
        }

        if (el.logoutBtn) {
            el.logoutBtn.addEventListener("click", async () => {
                try {
                    writeChatLog("LOGOUT", currentRoom, { displayName: adminName });
                    await window.chatAuth.signOut();
                } catch (error) {
                    showStatus("Kijelentkezési hiba: " + error.message);
                }
            });
        }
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

    /* =====================================================
       DATABASE REFERENCES
       ===================================================== */

    function getRoomsRef() {
        return db.child("rooms");
    }

    function getMessagesRef(roomId) {
        return db.child("messages").child(roomId);
    }

    function serverTimestamp() {
        return firebase.database.ServerValue.TIMESTAMP;
    }

    /* =====================================================
       APPLICATION START
       ===================================================== */

    async function initializeApplication() {
        const uid = currentUser.uid;
        try {
            await ensureGeneralRoom();
            if (!currentUser || currentUser.uid !== uid) return;
            loadRooms();
            selectRoom("general");
        } catch (error) {
            showStatus("Adatbázis hiba: " + error.message);
        }
    }

    async function ensureGeneralRoom() {
        const snapshot = await getRoomsRef().child("general").once("value");
        if (!snapshot.exists() && isAdmin) {
            await getRoomsRef().child("general").set({
                name: "Közös Chat",
                description: "Általános beszélgetés",
                createdAt: serverTimestamp(),
                createdBy: "system"
            });
        }
    }

    function detachListeners() {
        if (roomsListener) {
            getRoomsRef().off("value", roomsListener);
            roomsListener = null;
        }
        if (messageQuery && messageListener) {
            messageQuery.off("value", messageListener);
        }
        messageQuery = null;
        messageListener = null;
    }

    /* =====================================================
       EVENT HANDLERS
       ===================================================== */

    function setupEventHandlers() {
        if (handlersReady) return;
        handlersReady = true;

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                closeRoomModal();
                closeLoadRoomModal();
            }
        });

        if (el.newRoomName) {
            el.newRoomName.addEventListener("keydown", event => {
                if (event.key === "Enter" && el.createRoomBtn && !el.createRoomBtn.disabled) {
                    event.preventDefault();
                    createRoom();
                }
            });
        }

        if (el.addRoomBtn) el.addRoomBtn.addEventListener("click", openRoomModal);
        if (el.createRoomBtn) el.createRoomBtn.addEventListener("click", createRoom);
        if (el.closeRoomModalBtn) el.closeRoomModalBtn.addEventListener("click", closeRoomModal);
        if (el.cancelRoomBtn) el.cancelRoomBtn.addEventListener("click", closeRoomModal);
        if (el.clearHistoryBtn) el.clearHistoryBtn.addEventListener("click", clearAllHistory);
        if (el.loadChatRoomBtn) el.loadChatRoomBtn.addEventListener("click", openLoadRoomModal);
        if (el.closeLoadRoomModalBtn) el.closeLoadRoomModalBtn.addEventListener("click", closeLoadRoomModal);
        if (el.cancelLoadRoomBtn) el.cancelLoadRoomBtn.addEventListener("click", closeLoadRoomModal);
        if (el.executeLoadRoomBtn) el.executeLoadRoomBtn.addEventListener("click", importRooms);
        if (el.roomInfoBtn) el.roomInfoBtn.addEventListener("click", showRoomInfo);
        if (el.chatRefreshBtn) el.chatRefreshBtn.addEventListener("click", refreshChat);

        if (el.sendMessageBtn) {
            el.sendMessageBtn.addEventListener("click", () => sendMessage("admin"));
        }
        if (el.testSendMessageBtn) {
            el.testSendMessageBtn.addEventListener("click", () => sendMessage("test"));
        }
        if (el.adminCancelReply) {
            el.adminCancelReply.addEventListener("click", () => cancelReply("admin"));
        }
        if (el.testCancelReply) {
            el.testCancelReply.addEventListener("click", () => cancelReply("test"));
        }
    }

    /* =====================================================
       ROOM LIST
       ===================================================== */

    function loadRooms() {
        if (roomsListener) getRoomsRef().off("value", roomsListener);

        roomsListener = snapshot => {
            rooms = snapshot.val() || {};
            if (!rooms.general) {
                rooms.general = { name: "General", description: "Általános beszélgetés" };
            }
            renderRoomList();
            if (!rooms[currentRoom]) {
                selectRoom("general");
            } else {
                updateRoomHeader();
            }
        };

        getRoomsRef().on("value", roomsListener, error => {
            showStatus("Szobák betöltési hibája: " + error.message, true);
        });
    }

    function renderRoomList() {
        if (!el.roomList) return;
        el.roomList.innerHTML = "";

        const roomEntries = Object.entries(rooms).sort((a, b) => {
            if (a[0] === "general") return -1;
            if (b[0] === "general") return 1;
            return String(a[1].name || "").localeCompare(String(b[1].name || ""), "hu");
        });

        roomEntries.forEach(([roomId, room]) => {
            const item = document.createElement("div");
            item.className = "room-item";
            item.dataset.roomId = roomId;
            if (roomId === currentRoom) item.classList.add("active");

            const hash = document.createElement("span");
            hash.className = "room-hash";
            hash.textContent = "#";

            const name = document.createElement("span");
            name.className = "room-name";
            name.textContent = displayName(room.name) || "Névtelen szoba";

            item.appendChild(hash);
            item.appendChild(name);

            if (isAdmin) {
                const exportButton = document.createElement("button");
                exportButton.type = "button";
                exportButton.className = "room-export-btn";
                exportButton.textContent = "TXT";
                exportButton.title = "Teljes szoba exportálása";
                exportButton.addEventListener("click", event => {
                    event.stopPropagation();
                    exportRoomHistory(roomId);
                });
                item.appendChild(exportButton);

                if (roomId !== "general") {
                    const deleteButton = document.createElement("button");
                    deleteButton.type = "button";
                    deleteButton.className = "room-delete-btn";
                    deleteButton.textContent = "×";
                    deleteButton.title = "Szoba törlése";
                    deleteButton.addEventListener("click", event => {
                        event.stopPropagation();
                        deleteRoom(roomId);
                    });
                    item.appendChild(deleteButton);
                }
            }

            item.addEventListener("click", () => selectRoom(roomId));
            el.roomList.appendChild(item);
        });
    }

    function selectRoom(roomId) {
        if (!rooms[roomId] && roomId !== "general") return;
        currentRoom = roomId;
        cancelReply("admin");
        cancelReply("test");
        updateRoomHeader();
        renderRoomList();
        loadMessages();
    }

    function updateRoomHeader() {
        const room = rooms[currentRoom] || {};
        if (el.currentRoomName) el.currentRoomName.textContent = displayName(room.name) || "General";
        if (el.roomDescription) el.roomDescription.textContent = room.description || "Nincs leírás";
    }

    /* =====================================================
       CREATE / DELETE ROOM
       ===================================================== */

    function openRoomModal() {
        if (!isAdmin || !el.roomModal) return;
        if (el.newRoomName) el.newRoomName.value = "";
        if (el.newRoomDescription) el.newRoomDescription.value = "";
        el.roomModal.classList.remove("hidden");
        if (el.newRoomName) el.newRoomName.focus();
    }

    function closeRoomModal() {
        if (el.roomModal) el.roomModal.classList.add("hidden");
    }

    async function createRoom() {
        if (!isAdmin) return;
        const name = el.newRoomName ? el.newRoomName.value.trim() : "";
        const description = el.newRoomDescription ? el.newRoomDescription.value.trim() : "";

        if (!name) {
            alert("Add meg a szoba nevét!");
            return;
        }

        const duplicate = Object.values(rooms).some(
            room => String(room.name || "").trim().toLowerCase() === name.toLowerCase()
        );
        if (duplicate) {
            alert("Ilyen nevű szoba már létezik!");
            return;
        }

        if (el.createRoomBtn) el.createRoomBtn.disabled = true;

        try {
            const newRoomRef = getRoomsRef().push();
            await newRoomRef.set({
                name,
                description,
                createdAt: serverTimestamp(),
                createdBy: currentUser.uid
            });

            writeChatLog("ROOM_CREATE", newRoomRef.key, { name, description });
            closeRoomModal();
            showStatus("A szoba sikeresen létrejött.");
            selectRoom(newRoomRef.key);
        } catch (error) {
            alert("Nem sikerült létrehozni a szobát: " + error.message);
        } finally {
            if (el.createRoomBtn) el.createRoomBtn.disabled = false;
        }
    }

    async function deleteRoom(roomId) {
        if (!isAdmin || roomId === "general") return;
        const room = rooms[roomId];
        if (!room) return;

        const roomName = room.name || "Névtelen szoba";
        if (!confirm(`Biztosan törlöd ezt a szobát?\n\n${roomName}\n\nA szoba összes üzenete is törlődik!`)) {
            return;
        }

        try {
            const updates = {};
            updates["rooms/" + roomId] = null;
            updates["messages/" + roomId] = null;
            await db.update(updates);

            writeChatLog("ROOM_DELETE", roomId, { name: roomName });
            if (currentRoom === roomId) selectRoom("general");
            showStatus("A szoba törölve lett.");
        } catch (error) {
            alert("Szoba törlési hiba: " + error.message);
        }
    }

    /* =====================================================
       LOAD ROOM IMPORT
       ===================================================== */

    function openLoadRoomModal() {
        if (!isAdmin || !el.loadRoomModal) return;
        if (el.loadRoomResult) el.loadRoomResult.textContent = "";
        el.loadRoomModal.classList.remove("hidden");
        if (el.loadRoomData) el.loadRoomData.focus();
    }

    function closeLoadRoomModal() {
        if (el.loadRoomModal) el.loadRoomModal.classList.add("hidden");
        if (el.loadRoomData) el.loadRoomData.value = "";
        if (el.loadRoomResult) el.loadRoomResult.textContent = "";
    }

    function parseRoomImport(text) {
        const lines = text.split(/\r?\n/);
        const parsed = [];
        const seen = new Set();

        lines.forEach(line => {
            const trimmed = line.trim();
            if (!trimmed) return;
            const separator = trimmed.indexOf(";");
            if (separator === -1) return;

            const rowId = trimmed.slice(0, separator).trim();
            const roomName = trimmed.slice(separator + 1).trim();
            if (!roomName) return;
            if (rowId.toLowerCase() === "rowid" || roomName.toLowerCase() === "roomname") return;

            const normalized = roomName.toLowerCase();
            if (seen.has(normalized)) return;
            seen.add(normalized);
            parsed.push({ rowId, name: roomName });
        });

        return parsed;
    }

    async function importRooms() {
        if (!isAdmin || importingRooms) return;
        const rawText = el.loadRoomData ? el.loadRoomData.value.trim() : "";
        if (!rawText) {
            alert("Nincs megadva importálandó adat!");
            return;
        }

        const parsedRooms = parseRoomImport(rawText);
        if (!parsedRooms.length) {
            alert("Nem található importálható szoba. Ellenőrizd a RowID;Roomname formátumot!");
            return;
        }

        importingRooms = true;
        if (el.executeLoadRoomBtn) {
            el.executeLoadRoomBtn.disabled = true;
            el.executeLoadRoomBtn.textContent = "Betöltés...";
        }

        let created = 0, skipped = 0, failed = 0;

        try {
            const snapshot = await getRoomsRef().once("value");
            const existing = snapshot.val() || {};
            const existingNames = new Set(
                Object.values(existing).map(room => String(room.name || "").trim().toLowerCase())
            );

            for (const room of parsedRooms) {
                const normalized = room.name.toLowerCase();
                if (existingNames.has(normalized)) {
                    skipped++;
                    continue;
                }
                try {
                    const newRoomRef = getRoomsRef().push();
                    await newRoomRef.set({
                        name: room.name,
                        description: "",
                        createdAt: serverTimestamp(),
                        createdBy: currentUser.uid,
                        importRowId: room.rowId || ""
                    });
                    existingNames.add(normalized);
                    created++;
                } catch (error) {
                    failed++;
                    console.error("Szoba importálási hiba:", room.name, error);
                }
            }

            writeChatLog("ROOM_IMPORT", currentRoom, { created, skipped, failed });

            const result =
                "Importálás befejezve.\n\n" +
                "Létrehozva: " + created + "\n" +
                "Kihagyva (már létezett): " + skipped + "\n" +
                "Hibás: " + failed;

            if (el.loadRoomResult) el.loadRoomResult.textContent = result;
            showStatus(`Szobaimport kész. Létrehozva: ${created}, kihagyva: ${skipped}, hibás: ${failed}.`);
            if (failed === 0) setTimeout(closeLoadRoomModal, 1200);
        } catch (error) {
            if (el.loadRoomResult) el.loadRoomResult.textContent = "Importálási hiba: " + error.message;
        } finally {
            importingRooms = false;
            if (el.executeLoadRoomBtn) {
                el.executeLoadRoomBtn.disabled = false;
                el.executeLoadRoomBtn.textContent = "Szobák betöltése";
            }
        }
    }

    /* =====================================================
       MESSAGE LISTENER & RENDERING
       ===================================================== */

    function loadMessages() {
        if (messageQuery && messageListener) messageQuery.off("value", messageListener);
        if (el.messageContainer) el.messageContainer.innerHTML = "";
        if (el.testMessageContainer) el.testMessageContainer.innerHTML = "";

        messageQuery = getMessagesRef(currentRoom).orderByChild("timestamp").limitToLast(100);
        messageListener = snapshot => {
            currentMessages = [];
            snapshot.forEach(child => {
                currentMessages.push({ id: child.key, ...child.val() });
            });

            currentMessages.sort((a, b) => {
                const diff = Number(a.timestamp || 0) - Number(b.timestamp || 0);
                return diff !== 0 ? diff : String(a.id).localeCompare(String(b.id));
            });

            renderAllMessages();
        };

        messageQuery.on("value", messageListener, error => {
            showStatus("Üzenetbetöltési hiba: " + error.message);
        });
    }

    function renderAllMessages() {
        const containers = [el.messageContainer, el.testMessageContainer].filter(Boolean);
        const positions = containers.map(box => ({
            atBottom: box.scrollHeight - box.scrollTop - box.clientHeight < 60,
            top: box.scrollTop
        }));

        containers.forEach(box => { box.innerHTML = ""; });

        if (!currentMessages.length) {
            containers.forEach(renderEmptyMessage);
            return;
        }

        currentMessages.forEach(message => {
            renderMessage(message, "admin");
            if (isAdmin) renderMessage(message, "test");
        });

        containers.forEach((box, i) => {
            box.scrollTop = positions[i].atBottom ? box.scrollHeight : positions[i].top;
        });
    }

    function renderEmptyMessage(container) {
        if (!container) return;
        const empty = document.createElement("div");
        empty.className = "empty-chat";
        empty.textContent = "Még nincs üzenet ebben a szobában.";
        container.appendChild(empty);
    }

    function renderMessage(message, panel) {
        const container = panel === "admin" ? el.messageContainer : el.testMessageContainer;
        if (!container) return;

        const senderUid = message.senderUid || "unknown";
        const senderName = message.senderName || "Ismeretlen";
        const isOwn = panel === "admin" ? senderUid === adminUid : senderUid === TEST_USER.uid;
        const isTestSender = senderUid === TEST_USER.uid;

        const row = document.createElement("div");
        row.className = "message-row " + (isOwn ? "own" : "other");

        const avatar = document.createElement("div");
        avatar.className = "message-avatar" + (isTestSender ? " test" : "");
        avatar.textContent = initial(senderName);

        const content = document.createElement("div");
        content.className = "message-content";

        const meta = document.createElement("div");
        meta.className = "message-meta";

        const sender = document.createElement("span");
        sender.className = "message-sender";
        sender.textContent = senderName;

        const time = document.createElement("span");
        time.className = "message-time";
        time.textContent = formatTime(message.timestamp);

        meta.appendChild(sender);
        meta.appendChild(time);

        const bubble = document.createElement("div");
        bubble.className = "message-bubble";
        bubble.style.setProperty("--sender-color", getSenderColor(senderUid));

        if (message.replyTo && message.replyTo.text) {
            const quote = document.createElement("div");
            quote.className = "reply-quote";
            quote.textContent = (message.replyTo.senderName || "Üzenet") + ": " + message.replyTo.text;
            bubble.appendChild(quote);
        }

        const text = document.createElement("div");
        text.className = "message-text";
        text.textContent = message.text || "";
        bubble.appendChild(text);

        content.appendChild(meta);
        content.appendChild(bubble);

        const actions = document.createElement("div");
        actions.className = "message-actions";

        const replyButton = document.createElement("button");
        replyButton.type = "button";
        replyButton.className = "message-action reply-action";
        replyButton.textContent = "↩";
        replyButton.title = "Közvetlen válasz";
        replyButton.setAttribute("aria-label", "Közvetlen válasz");
        replyButton.addEventListener("click", () => setReply(panel, message));
        actions.appendChild(replyButton);

        const canDelete = !!currentUser && (senderUid === currentUser.uid || isAdmin);
        if (canDelete) {
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "message-action delete-action";
            deleteButton.textContent = "🗑";
            deleteButton.title = "Üzenet törlése";
            deleteButton.setAttribute("aria-label", "Üzenet törlése");
            deleteButton.addEventListener("click", () => deleteMessage(message.id));
            actions.appendChild(deleteButton);
        }

        content.appendChild(actions);

        if (isOwn) {
            row.appendChild(content);
            row.appendChild(avatar);
        } else {
            row.appendChild(avatar);
            row.appendChild(content);
        }

        container.appendChild(row);
    }

    /* =====================================================
       SEND / REPLY / DELETE / CLEAR
       ===================================================== */

    async function sendMessage(panel) {
        const isAdminPanel = panel === "admin";
        if (!currentUser || (!isAdminPanel && !isAdmin)) return;

        const input = isAdminPanel ? el.messageInput : el.testMessageInput;
        if (!input) return;

        const text = input.value.trim();
        if (!text) return;

        if (text.length > MAX_MESSAGE_LENGTH) {
            alert("Az üzenet maximum 2000 karakter lehet.");
            return;
        }

        const sender = isAdminPanel ? { uid: adminUid, name: adminName } : TEST_USER;
        const receiver = isAdminPanel
            ? (isAdmin ? { uid: TEST_USER.uid, name: TEST_USER.name } : { uid: "room", name: "Szoba résztvevői" })
            : { uid: adminUid, name: adminName };
        const reply = isAdminPanel ? adminReply : testReply;

        const messageData = {
            senderUid: sender.uid,
            senderName: sender.name,
            receiverUid: receiver.uid,
            receiverName: receiver.name,
            msgCode: getConversationCode(currentRoom, sender.uid, receiver.uid),
            text,
            timestamp: serverTimestamp()
        };

        if (reply) {
            messageData.replyTo = {
                messageId: reply.id,
                senderUid: reply.senderUid || "",
                senderName: reply.senderName || "",
                text: reply.text || ""
            };
        }

        const roomId = currentRoom;
        const draft = input.value;

        input.value = "";
        updateCounter(panel);
        cancelReply(panel);
        resizeInput(input);

        const box = isAdminPanel ? el.messageContainer : el.testMessageContainer;
        if (box) box.scrollTop = box.scrollHeight;

        try {
            const sentRef = getMessagesRef(roomId).push(messageData);
            if (box) box.scrollTop = box.scrollHeight;
            await sentRef;

            writeChatLog("MESSAGE_SEND", roomId, {
                messageId: sentRef.key,
                panel,
                senderName: sender.name,
                receiverName: receiver.name,
                msgCode: messageData.msgCode,
                length: text.length
            });
        } catch (error) {
            if (!input.value) input.value = draft;
            updateCounter(panel);
            resizeInput(input);
            alert("Üzenetküldési hiba: " + error.message);
        }
    }

    function setReply(panel, message) {
        const reply = {
            id: message.id,
            senderUid: message.senderUid || "",
            senderName: message.senderName || "Ismeretlen",
            text: message.text || ""
        };

        if (panel === "admin") {
            adminReply = reply;
            if (el.adminReplyText) el.adminReplyText.textContent = reply.senderName + ": " + reply.text;
            if (el.adminReplyPreview) el.adminReplyPreview.classList.remove("hidden");
            if (el.messageInput) el.messageInput.focus();
        } else {
            testReply = reply;
            if (el.testReplyText) el.testReplyText.textContent = reply.senderName + ": " + reply.text;
            if (el.testReplyPreview) el.testReplyPreview.classList.remove("hidden");
            if (el.testMessageInput) el.testMessageInput.focus();
        }
    }

    function cancelReply(panel) {
        if (panel === "admin") {
            adminReply = null;
            if (el.adminReplyPreview) el.adminReplyPreview.classList.add("hidden");
            if (el.adminReplyText) el.adminReplyText.textContent = "";
        } else {
            testReply = null;
            if (el.testReplyPreview) el.testReplyPreview.classList.add("hidden");
            if (el.testReplyText) el.testReplyText.textContent = "";
        }
    }

    async function deleteMessage(messageId) {
        const message = currentMessages.find(item => item.id === messageId);
        if (!message || !currentUser) return;

        const isOwnMessage = message.senderUid === currentUser.uid;
        if (!isOwnMessage && !isAdmin) {
            showStatus("Nincs jogosultságod az üzenet törléséhez.", true);
            return;
        }

        if (!confirm("Biztosan törlöd ezt az üzenetet?")) return;

        try {
            await getMessagesRef(currentRoom).child(messageId).remove();
            writeChatLog("MESSAGE_DELETE", currentRoom, {
                messageId,
                senderName: message.senderName || ""
            });
            showStatus("Üzenet törölve.");
        } catch (error) {
            alert("Üzenettörlési hiba: " + error.message);
        }
    }

    async function clearAllHistory() {
        if (!isAdmin) return;

        const confirmed = confirm(
            "FIGYELEM!\n\n" +
            "Ez a művelet az ÖSSZES chat szoba összes üzenetét törli.\n\n" +
            "A szobák megmaradnak.\n\n" +
            "Biztosan folytatod?"
        );
        if (!confirmed) return;

        try {
            await db.child("messages").remove();
            writeChatLog("CLEAR_ALL_HISTORY", "all", { clearedBy: adminName });
            showStatus("Az összes chatelőzmény törölve lett.");
        } catch (error) {
            alert("Előzménytörlési hiba: " + error.message);
        }
    }

    /* =====================================================
       EXPORT ROOM HISTORY
       ===================================================== */

    async function exportRoomHistory(roomId) {
        if (!isAdmin) return;

        try {
            const snapshot = await getMessagesRef(roomId).once("value");
            const messages = [];
            snapshot.forEach(child => messages.push({ id: child.key, ...child.val() }));

            if (!messages.length) {
                alert("Ez a chat szoba üres. Nincs exportálható üzenet.");
                return;
            }

            messages.sort((a, b) => {
                const diff = Number(a.timestamp || 0) - Number(b.timestamp || 0);
                return diff !== 0 ? diff : String(a.id).localeCompare(String(b.id));
            });

            const roomName = rooms[roomId] ? rooms[roomId].name : roomId;
            const rows = [[
                "RowID", "MsgCode", "Room", "Date", "Time", "Sender", "Receiver", "Message"
            ]];

            messages.forEach((message, index) => {
                const timestamp = Number(message.timestamp || 0);
                const date = timestamp ? new Date(timestamp) : null;
                const receiver = getExportReceiver(message);

                let messageText = message.text || "";
                if (message.replyTo && message.replyTo.text) {
                    messageText = `[Válasz erre: ${message.replyTo.senderName}: ${message.replyTo.text}] ${messageText}`;
                }

                rows.push([
                    index + 1,
                    message.msgCode || getRoomConversationCode(roomId),
                    roomName,
                    date ? formatDate(timestamp) : "",
                    date ? formatTime(timestamp) : "",
                    message.senderName || "Ismeretlen",
                    receiver,
                    messageText
                ]);
            });

            const content = rows.map(row => row.map(escapeTxtField).join(";")).join("\r\n");
            const blob = new Blob(["\uFEFF" + content], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `TruckFlow_ChatExport_${sanitizeFileName(roomName)}_${formatFileDate(Date.now())}.txt`;

            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            writeChatLog("ROOM_EXPORT_TXT", roomId, { roomName, messageCount: messages.length });
            showStatus("A teljes szobaelőzmény exportálása elkészült.");
        } catch (error) {
            alert("Exportálási hiba: " + error.message);
        }
    }

    function getExportReceiver(message) {
        if (message.receiverName) return message.receiverName;
        if (message.senderUid === TEST_USER.uid) return adminName;
        if (message.senderUid === adminUid || message.senderUid === "admin") return TEST_USER.name;
        return "Szoba résztvevői";
    }

    function escapeTxtField(value) {
        const text = String(value == null ? "" : value);
        return /[;"\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }

    function sanitizeFileName(value) {
        return String(value || "Chat").replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, "_");
    }

    function formatFileDate(timestamp) {
        const date = new Date(timestamp);
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
    }

    function getConversationCode(roomId, uidA, uidB) {
        const users = [String(uidA), String(uidB)].sort();
        const source = String(roomId) + "|" + users.join("|");
        let hash = 2166136261;
        for (let i = 0; i < source.length; i++) {
            hash ^= source.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return "MSG-" + (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
    }

    function getRoomConversationCode(roomId) {
        return getConversationCode(roomId, "admin", TEST_USER.uid);
    }

    /* =====================================================
       INPUT / INFO / REFRESH / HELPERS
       ===================================================== */

    function setupInputHandlers() {
        setupInput(el.messageInput, "admin");
        setupInput(el.testMessageInput, "test");
    }

    function setupInput(input, panel) {
        if (!input) return;
        input.addEventListener("input", () => {
            updateCounter(panel);
            resizeInput(input);
        });
        input.addEventListener("keydown", event => {
            if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
                event.preventDefault();
                sendMessage(panel);
            }
        });
        updateCounter(panel);
    }

    function updateCounter(panel) {
        const input = panel === "admin" ? el.messageInput : el.testMessageInput;
        const counter = panel === "admin" ? el.characterCounter : el.testCharacterCounter;
        if (!input || !counter) return;
        counter.textContent = input.value.length + " / " + MAX_MESSAGE_LENGTH;
    }

    function resizeInput(input) {
        if (!input) return;
        input.style.height = "auto";
        input.style.height = Math.min(input.scrollHeight, 110) + "px";
    }

    function showRoomInfo() {
        const room = rooms[currentRoom] || {};
        alert(
            "Szoba neve: " + (displayName(room.name) || "General") +
            "\n\nLeírás: " + (room.description || "Nincs leírás") +
            "\n\nSzoba ID: " + currentRoom +
            "\n\nBetöltött üzenetek: " + currentMessages.length
        );
    }

    async function refreshChat() {
        try {
            await ensureGeneralRoom();
            loadRooms();
            loadMessages();
            showStatus("Chat frissítve.");
        } catch (error) {
            showStatus("Frissítési hiba: " + error.message);
        }
    }

    function getSenderColor(uid) {
        const colors = [
            "#245b83", "#68458e", "#287568", "#92602f",
            "#80505d", "#485e9a", "#657b32", "#7952a0",
            "#39718b", "#8a5940", "#426b78", "#76543c"
        ];
        const value = String(uid || "unknown");
        let hash = 0;
        for (let i = 0; i < value.length; i++) {
            hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
        }
        return colors[Math.abs(hash) % colors.length];
    }

    function formatDate(timestamp) {
        const date = new Date(Number(timestamp));
        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join(".");
    }

    function formatTime(timestamp) {
        if (!timestamp) return "";
        const date = new Date(Number(timestamp));
        return [
            String(date.getHours()).padStart(2, "0"),
            String(date.getMinutes()).padStart(2, "0"),
            String(date.getSeconds()).padStart(2, "0")
        ].join(":");
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function showStatus(message, persistent) {
        if (!el.statusMessage) return;
        clearTimeout(statusTimer);
        el.statusMessage.textContent = message;
        if (!persistent) {
            statusTimer = setTimeout(() => { el.statusMessage.textContent = ""; }, 4000);
        }
    }

    function displayName(name) {
        return String(name || "").replace(/^#\s*/, "");
    }

    function initial(name) {
        return (String(name || "?").trim().charAt(0) || "?").toUpperCase();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initChat);
    } else {
        initChat();
    }
})();
