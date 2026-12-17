# Demo data

The demo runs in a Z360 demo workspace ([../z360/demo-workspace.md](../z360/demo-workspace.md)), never a real customer's.

- **One demo workspace per client.** Business name, address, hours, services and insurance from the brief (public facts only). Knowledge Base documents for what customers ask. Phone, text and chat set up as the script shows.
- **Team:** made-up first and last names, matching the client's roles (front desk, office manager, dentist).
- **Customers:** made up. One full conversation per example in the script, plus 4–8 background conversations so lists look real.
- **Times:** just before recording, in the client's time zone (`settings.json` › `client.timezone`).
- **Zeke's replies** are written into the seed (the demo has no live AI). Write them the way Zeke really answers. The video says it's a demo with made-up patients.
- **Seed file:** a PHP file run with Tinker (`z360/seed/dental-seed.php` is the example). It deletes and rebuilds the demo data, so it can run before every take, and prints `*_OK` at the end.
- **Look before recording:** `node scripts/record/recorder.js <dir> --look /inbox /settings/...` saves screenshots to `out/look-NN.png`. Open every one and check it.
