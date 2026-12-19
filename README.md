# Harshil Nayee — Portfolio v4

Minimal black and white with one cobalt-blue accent. The name is set in Syne ExtraBold. The centrepiece is a
raymarched Venom-style symbiote: wet obsidian liquid with cobalt rim light. On laptop and desktop, hovering the mesh
itself pulls viscous tendrils toward the contact point. The object morphs precisely into an icon for wherever you are:
hero = liquid blob · intro = cube · work = ring · DRSVL = medical shield · Aster Medcare = medical cross · MIPL = gear ·
HapSTR = house · skills = </> · experience & education = graduation cap · contact = speech bubble.
Projects morph on hover (desktop) or when scrolled to the middle of the screen (mobile). Liquid noise swells mid-morph and
settles once the shape forms. Press `/` for a small terminal (`morph` cycles through every shape).

## Open it
Double-click `index.html`. It works offline from file://. The fonts (Syne, Space Grotesk and JetBrains Mono, all SIL OFL)
are embedded in `fonts/fonts.css`. The libraries are in `vendor/`: three.js r147 UMD, GSAP 3.13 + ScrollTrigger, and Lenis 1.1.13.

## Edit
- Content: `index.html`
- Colours, type and spacing: the top of `style.css` (`--bg`, `--fg`, `--blue`). The layout is mobile-first, with desktop rules at `min-width: 900px`.
- Object position per section: the `T` array in `main.js`. The shape per section is set by `data-shape`, and per project by `data-p`, in `index.html`.
- Shapes: the `shape()` signed-distance functions in `blob.js`. The Venom material, idle undulation, and hover tendrils live in the same file. Pointer reaction runs only for `(hover: hover) and (pointer: fine)`, and only when a ray hits the mesh.

## Performance and accessibility
- No loader. The text paints first and the 3D starts after `load`, during idle time.
- Pixel ratio is capped at 1.5 and drops automatically if frames run slow. Rendering pauses when the tab is hidden.
- `prefers-reduced-motion` turns off smooth scroll, the reveals and the morphs, and shows a still frame.
