# Editing in Cap (command line only)

1. `node scripts/edit/build.js <dir> --join` the first time and after any re-recording; after that, without `--join`.
   It joins the scenes, places every voice line at its `say()` mark, adds zooms, labels, music, clicks, the corner
   picture and the end card, writes the Cap project `edit.cap`, and prints `PACE …` and `EDIT_OK`.
2. If it says **too slow**: cut idle time with `edit.json` › `cut` / `trim`, or shorten waits in `scenes.js`.
   Allow one longer pause only where the viewer must read something: `"allow_gap": ["l07"]`.
3. Look at stills: `bash scripts/edit/frames.sh <dir> check "3 10 25"` → `out/check.png`.
4. Export: `python3 scripts/edit/export.py <dir>` → `final/<slug>.mp4` and captions `final/<slug>.en.vtt`.

## edit.json
- `order`: scene names, or `{scene, corner: "left" | "right" | "big" | "big-left"}` ("big" for the hook), `crossfade` between scenes (0.3 s).
- `trim {scene: seconds}` from the start; `cut {scene: [[from, to], …]}` in scene seconds, or `{from: mark, to: mark}`.
- `shift {lineId: seconds}` nudges a line.
- `zooms`: `{scene, from: mark, to: mark | "@next", amount 1.3–1.8, x, y}` (x, y from 0 to 1). Zoom from the
  mark where an action finished; zoom out before the next action starts.
- `labels`: `{scene, text: "Settings › Phone", at: seconds}`: shown when a new screen opens.
- `end`: `{lines: [...], title, title_size (76; smaller for long titles), sub, hold}`: the end card and the lines said over it.
- `hold {scene: s}`: freeze a scene's last frame (automatic so its last line ends before the crossfade); `span: [lineId]` for a line meant to run into the next scene.
