# deleatur logo

The logo is the name written by hand. Its `l` is the deleatur: the mark a proofreader writes in the
margin to say "take this out".

| File                                                 | Use it for                                    |
| ---------------------------------------------------- | --------------------------------------------- |
| `deleatur-logo.svg`                                  | The logo on a light background.               |
| `deleatur-logo-dark.svg`                             | The logo on a dark background.                |
| `deleatur-logo-black.svg`, `deleatur-logo-white.svg` | One colour: print, engraving, a busy picture. |
| `deleatur-mark.svg`, `-black`, `-white`              | The mark alone, where the name is too wide.   |
| `deleatur-icon.svg`, `deleatur-icon-512.png`         | Avatar, favicon, app icon.                    |
| `deleatur-icon-black.svg`                            | The icon in one colour.                       |

## Colours

| Name            | HEX       | RGB           | Use                                |
| --------------- | --------- | ------------- | ---------------------------------- |
| Ink             | `#161616` | 22, 22, 22    | The letters on a light background. |
| Corrector's red | `#C8281E` | 200, 40, 30   | The mark; the tile of the icon.    |
| White           | `#FFFFFF` | 255, 255, 255 | The letters on a dark background.  |

The red has a contrast of 5.6 : 1 on white and 3.4 : 1 on GitHub's dark background. Values for
print (CMYK, Pantone) are not set; have a printer match them to the HEX value.

## Rules

- **Clear space.** Keep a margin as high as the small loop of the `e` free on every side.
- **Smallest size.** The logo: 120 px or 30 mm wide. The icon: 16 px. The mark without its tile:
  24 px. Below the smallest size of the logo, use the icon.
- **Colour.** Only the mark is red. Never colour another letter, and never put the red logo on a
  red or busy background; use a one-colour version there.
- **Shape.** Do not stretch, slant, outline or redraw the logo, and do not set the name in a font
  next to it.

## In a README

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo/deleatur-logo-dark.svg" />
  <img src="assets/logo/deleatur-logo.svg" alt="deleatur" width="320" />
</picture>
```

## Notes on the files

The shapes are pen strokes (`stroke`), not filled outlines. Browsers, GitHub and npm draw them
correctly at every size. For a cutting plotter or embroidery, expand the strokes to outlines in a
vector editor first. The letters were drawn for this logo; no font is used.
