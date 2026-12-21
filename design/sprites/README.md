# Pet sprite kit

Working files for drawing the five pet stages. Nothing here ships with the app; finished sprites go in
`public/sprites/` as `stage-1.png` … `stage-5.png` (see the README there).

| File | What it's for |
| --- | --- |
| `starter-sheet.png` | The five 24×24 canvases blown up 10× with a pixel grid, the suggested body size per stage and the baseline. Print it or keep it open while you draw. |
| `guides/stage-N-guide.png` | The same guide at real size (24×24). Open it, add a new layer on top, draw there, then hide or delete the guide layer before exporting. |
| `pip-palette.gpl`, `pip-palette.hex`, `pip-palette.png` | The app's own 10-colour palette (the placeholder Pip uses 7 of them). `.gpl` loads in Aseprite, LibreSprite, Pixelorama and GIMP; `.hex` is the Lospec format. |
| `sweetie-16.gpl` | Sweetie 16 by GrafxKid, a well-known free 16-colour palette, if you want more range. |
| `tank-preview.png` | The current placeholder on all seven tank backgrounds at the Pet screen's size, to check contrast. |

## Rules the app needs

- **Canvas is exactly 24×24.** The app draws the sprite at 24, 72 or 168 px (1×, 3×, 7×). Another size, even 48×48,
  lands on uneven scales like 3.5× and the pixels come out lopsided.
- **Transparent background**, PNG, no anti-aliasing, no upscaling.
- **Feet on row 21** (the row above the red line in the guides), so every stage stands on the tank floor at the same height.
  The app bobs the sprite up and down, so leave a pixel or two free at the top.
- **Check it on a dark tank.** Deep sea and Abyss are nearly as dark as the outline, and Abyss's floor is the body blue.
  A lighter rim pixel or a bright accent keeps the pet readable there.

## Trying a sprite

Copy it to `public/sprites/stage-N.png` and run `npm run dev`. Stage 1 shows from level 1, so `stage-1.png` appears
straight away on Today and the Pet tab.
