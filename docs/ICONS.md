# Adding an icon

The icon font is trimmed to the icons the app uses. If you use a new icon name (for example `<Icon name="star" />`)
and it shows as the word "star", the font does not contain it yet. To add it:

1. Download the full Material Symbols Outlined variable font (`.woff2`).
2. With Python and `fonttools` + `brotli` installed, keep only the ligatures for the names you use
   (the current list is: add, chevron_right, close, done_all, edit_note, graphic_eq, mic, person, remove, schedule,
   tune, upload, check, expand_more, today, save, and a few spare names) plus the new one, and subset the font
   with `pyftsubset` (`--layout-features=liga,rlig,rclt`, keep the variable axes).
3. Replace `public/fonts/material-symbols-outlined.woff2`.
