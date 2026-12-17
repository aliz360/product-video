# Recording (hidden)

A hidden browser records each scene to `clips/<scene>.mp4`. Cap does not record.

1. Start the demo: `SANDBOX_ID=… bash z360/sandbox.sh up`, then `bash z360/sandbox.sh links <dir>`.
2. Seed: `bash z360/sandbox.sh seed <seed.php>` (or set `seed` on a scene to run it before that scene).
3. Write `scenes.js` (template in `templates/`): one scene per script beat. `prep` gets the screen ready (not recorded);
   `act` is recorded. `say('l05')` where line l05 starts, `till('l05')` before leaving the screen it describes,
   `mark('name', locator)` the moment a result is fully on screen (zooms and labels use marks).
4. Record: `node scripts/record/recorder.js <dir> hook booking …`. Re-record one scene by naming only it.
5. A failed scene saves `out/fail-<scene>.png`. Fix the scene and run it again.
6. Stop the demo workspace when done: `bash z360/sandbox.sh down`.

## Pace while recording
- Moves: use the defaults (0.75 s). Use longer moves only across the whole screen.
- After a result: `sleep(800–1200)`, not more. `till(id)` already waits for the line to end.
- Never wait in silence for something slow: cut it in the edit instead.
- One action at a time. Finish it, show the result, then move on.
