# Corner picture

Bigger at the hook and the end card; a small circle in a bottom corner during the demo. Move it to the other
side (`edit.json` order entry `{scene, corner: "left"}`) when it would cover the action.

## Image (Zeke, or the person's photo)
- `settings.json` › `corner`: `{ "type": "image", "image": "<path>" }`. Zeke images are in `assets/`.
- `node scripts/edit/circle.js <dir>` makes `out/corner.png`. Photos are only cropped, never changed.

## HeyGen talking avatar
Needs the HeyGen connector and the avatar owner's consent.
1. `settings.json` › `corner`: `{ "type": "heygen", "avatar_group": "<id>", "look": "<look id>", "crop_y": 0.12 }`.
   `list_avatar_groups`, then `list_avatar_looks`; pick a look with a plain background and the face centred.
2. After the edit is built, `stem.wav` holds the whole voice track, starting at 0.
3. Upload it: `create_asset_upload` → PUT the file to the given URL with curl → `complete_asset_upload`.
4. `create_video_from_avatar` with the look id and the audio asset; 720p on the free plan.
5. Poll `get_video` every 30 s. Download the result to `out/avatar.mp4`.
6. `python3 scripts/edit/export.py <dir> [--reuse-raw]` crops it to a circle and places it. If the face is small, set `corner.face` `{x, y, s}` (centre x, top, side as fractions) for a tighter crop.
- Check the result for a watermark or a length limit on the free plan, and tell the person if there is one.
