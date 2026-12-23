TruckFlow JavaScript szétbontás

A fájlok az index.html fájllal AZONOS mappába kerüljenek.

Fontos:
- A szétbontás a feltöltött truckflow.js tartalmát változtatás nélkül, egymást követő részekre bontotta.
- A fájlokat ebben a sorrendben kell betölteni.
- A Firebase compat SDK-kat továbbra is ezek előtt kell betölteni.
- Az index.html-ben a régi truckflow.js script sort cseréld le az alábbi sorokra.
- Ne töltsd be egyszerre a régi truckflow.js-t és az új fájlokat, mert duplán futnának a funkciók.

HTML script sorok:

<script src="01_firebase.js"></script>
<script src="02_user_security_logs.js"></script>
<script src="03_firebase_data.js"></script>
<script src="04_ramp_ids_and_lists.js"></script>
<script src="05_assignment_modals.js"></script>
<script src="06_ramp_render.js"></script>
<script src="07_history.js"></script>
<script src="08_settings_modals.js"></script>
<script src="09_startup_listeners.js"></script>

Ellenőrzés: a kilenc fájl összefűzve karakterre pontosan megegyezik a feltöltött truckflow.js fájllal.
