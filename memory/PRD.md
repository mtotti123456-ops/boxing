# Box Manager — PRD

## Original problem statement
Arabic (RTL) mobile app "Box Manager" for managing internet box inventory. Dark blue, clean, big numbers & buttons for technicians. Grid of 9 boxes (BOX4, BOX11, BOX12, BOX13, BOX14, BOX25, BOX29, BOX30, XOX54), each with its own color/icon, name, total count and code. Roles: Manager (PIN 1234; all boxes, add boxes, edit quantities, add materials, full history, cross-box search) and Technician (علالي, زين, باقر, حسين; no password; only assigned boxes, +/- only, must enter box code to open). Detail shows ALL 15 materials; 0 = red "خلص - 0", >0 = green. No time/duration shown anywhere.

## User choices
- بليت total = قديم + جديد (e.g., BOX11 بليت = 13, note "قديم 10 / جديد 3")
- All boxes assigned to all technicians initially; manager can change it
- Manager can add new material types, which appear in all boxes at 0

## Architecture
- Backend: FastAPI + MongoDB (`boxes`, `materials`, `history`, `login_events`), seeded on first start. Manager PIN and technician list live in backend/.env.
- Frontend: Expo Router stack: `/` login, `/home` grid, `/box/[id]` detail, `/search`, `/history`, `/manage`. Almarai Arabic font, Ionicons, React Query, toasts, bottom sheets.

## Implemented (2026-06)
- Role login, session kept on the device, box codes cleared on logout
- Role-filtered box grid with unique colors and icons, pull to refresh
- Detail page with all materials, red/green states, +/- for everyone, manual edit for the manager only
- Technician box code gate, checked by the server, with code remembered for the session
- Manager search grouped by material, history with date only and per-box filter
- Manage screen: add box, edit name/code/assigned technicians, add material type
- Tested by the testing agent in 2 rounds; all flows pass
- Fix (2026-06): fixed the blank white preview. The app no longer holds the splash screen at startup, no longer waits on fonts with an empty screen (it paints the dark background, and continues after a font error or a 4-second timeout). Data untouched.
- Change (2026-06): technician names removed. Choosing فني lists the boxes; tapping one opens its materials page directly, with no box code. Technician actions show as "فني" in history. Manager login (1234) unchanged. The technician assignment list in Manage now does nothing.
- Change (2026-06): fixed material spellings: نقه→دفعه, كلايجر→كلوجر, فيبرتك→فيرتكال, شطاطة→شناطه. Applied by a safe one-time step on server startup (boxes, materials list, history), so live data gets it too after publishing. "نقه 24F" was merged into the existing "دفعه 24F" (quantities added), so each box now has 14 materials.
- Change (2026-06): box passcode lock. Each box's code is its number written twice (BOX29 = 2929, BOX4 = 44), set automatically on create and rename. The manager master code (starts as 9999, stored in the database, changeable in Manage) works on every box. Anyone can view materials; add, remove and edit need a code (wrong code shows "الرمز خطأ"). A box stays unlocked until logout. The hint "الرمز هو رقم البوكس مرتين" is shown on box cards, the box page and the code sheet.
- Change (2026-06): passcodes are now hidden everywhere. The server no longer sends codes to the app, and the hint, card chips and header code are removed. Added Manager Mode on the home screen: "دخول المدير" asks for the master code; when correct, the badge "وضع المدير" appears and every box can be edited with no code until "خروج المدير", logout or app restart (kept in memory only). Non-manager users still get the box passcode popup on add, remove or edit; a wrong code shows "الرمز خطأ".
- Fix (2026-06): manager login is now ONE step ("دخول المدير" → master code → Manager Mode right away). The current+new master code sheet was removed from Manage. An optional "تغيير رمز المدير" button inside Manager Mode asks only for the new code. The harmless "Cannot find single active touch" dev error is now silenced (src/touch-error-filter.ts, imported first in _layout).
- Change (2026-06): app name is now "BOXES" (app.json name and login title). A 3-second welcome screen shows the owner's uploaded logo (a public Emergent asset) with cyan "WELCOME". A new "احسب" tool (/calc, for everyone) lets you paste a list and sums the last whole number on each line (Arabic digits supported). The home toolbar scrolls sideways, and back on a screen opened directly goes home.

## Backlog
- P1: Delete or archive boxes and material types
- P1: Proper login tokens (today the role is trusted from the request; fine for an internal tool)
- P2: Export inventory or history to Excel/PDF, low-stock alerts, per-technician activity report
