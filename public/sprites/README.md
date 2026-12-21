# Pet sprites

Drop your own pixel art here to replace the placeholder. One PNG per evolution stage:

| File | Stage | Unlocks at |
| --- | --- | --- |
| `stage-1.png` | Egg | level 1 |
| `stage-2.png` | Sprout | level 3 |
| `stage-3.png` | Junior | level 7 |
| `stage-4.png` | Adult | level 12 |
| `stage-5.png` | Elder | level 20 |

Any stage without a file shows `placeholder.png`. Draw on a 24×24 canvas
with a transparent background. Keep it exactly 24×24: the app draws sprites at 24, 72 or 168 px, so any other size
ends up on an uneven scale. Guides and palettes are in `design/sprites/`. The app scales sprites up with crisp pixels, so don't upscale them yourself.
Stage thresholds live in `src/engine/pet.ts` (`STAGES`).
