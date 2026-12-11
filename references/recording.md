# Recording the app

The recorder drives the app in headless Chromium at 1920×1080 and draws a cursor and a ring on each
click. Run everything from `$PROJ`.

## Settings (`project.json`)

| Key | What it is |
|---|---|
| `baseUrl` | The app's address. Paths in clips are added to it. |
| `accent` | Colour of the click ring (six-digit hex). |
| `dismiss` | Buttons that close tips and pop-ups, by their exact text. |
| `hide` | CSS selectors to keep off camera, such as a chat bubble. |

## Sign in

`node rec/login.js` opens a browser window. Ask the person to sign in to the demo account and close the
window. It prints `LOGIN_SAVED`. Run it again when the session expires (recordings show the sign-in page).

## Explore first

```bash
node rec/explore.js / /settings "/settings#click:Billing"   # rec/explore/*.png and explore.json
```
Look at every picture. Take labels from here: they are what the clips click and what the voice says.
`EMPTY?` lines point at empty-looking screens. Blank charts have no text to find, so look for them too.

## Write a clip

Copy `rec/clip-template.js` to `rec/clip-c01-<flow>.js`. One flow per clip.

| Helper | What it does |
|---|---|
| `mark(name)` | Names this moment. Mark each scene's start, and every moment a phrase must land on. |
| `padTo(scene)` | Holds until the scene has lasted `minSeconds[scene]`. |
| `clickOn(locator)`, `moveTo(locator)` | Moves the cursor there, and clicks. A miss stops the clip. |
| `tryClick(label, locator)`, `tryMove(...)` | The same, but a miss is logged and the clip carries on. |
| `moveXY(x, y)`, `clickHere()` | For things with no stable label. |
| `open(path)`, `settle()` | Goes to a page; waits for it and closes tips. |
| `exact(text)`, `sleep(ms)`, `page` | Exact-text locator; pause; the Playwright page. |

- Set `minSeconds` per scene to its voice length × 1.2 + 1, because footage plays at 1.2×.
- Use real labels: `page.getByRole('button', { name: 'Save' })`. When a name appears twice on the page,
  scope it: `page.getByRole('navigation').getByText('Reports')`.
- Pause 0.6-1.5 s on each thing the voice names. Extra time is easy to cut; missing time means recording again.
- Type with `page.keyboard.type(text, { delay: 42 })`.
- List every page the clip visits in `warm`, so none loads on camera.

## Run and check it

```bash
node rec/clip-c01-<flow>.js     # ends CLIP_OK, with files in rec/clips/c01-<flow>/
```
Run clips one at a time when one changes data the next one shows. Look at `sheet.png` and every picture
in `frames/`. Record again for a wrong screen, an empty area, cut-off text, a spinner or an error.
`miss` lines are locators to fix.

## Join the clips

`rec/clips/join.json`, in film order (`from`/`to` are seconds or marks):
```json
[{ "clip": "c01-home", "to": 24.5 }, { "clip": "c02-invite", "from": "c02_open" }]
```
```bash
node $SKILL/scripts/video/join-clips.mjs $PROJ
```

## Cuts and zooms

Both go in `rec/take/`. Times are seconds of the joined footage.

`segs.json`, the parts to keep. Cut loading, misses, and pauses over about 1.5 s:
```json
[[0.3, 18.6], [21.0, 34.6]]
```
`cam.json`, zooms on small text, from one mark to another:
```json
[{ "in": "c01_billing", "inD": 0.4, "out": "c01_saved", "outD": 1.0, "to": { "scale": 1.5, "x": -480, "y": -270 } }]
```
`inD`/`outD` are film seconds after the mark. To centre a point (fx, fy) at scale S: `x = 960 - S·fx`,
`y = 540 - S·fy`, with x between `1920 - 1920·S` and 0, and y between `1080 - 1080·S` and 0. Use a scale of
1.3-1.6. Zoom in after a screen settles and out before the next click.
