# Vendored fonts

These files are self-hosted through `next/font/local` so production
builds never fetch fonts from Google at build or runtime.

- `dm-sans-latin-variable.woff2` — DM Sans variable font, Latin subset,
  weights 100–1000. Body text. Source: npm `@fontsource-variable/dm-sans`.
- `manrope-latin-variable.woff2` — Manrope variable font, Latin subset,
  weights 200–800. Headings, figures and wordmark. Source: npm
  `@fontsource-variable/manrope`.
- `noto-sans-arabic-variable.woff2` — Noto Sans Arabic variable font,
  Arabic subset, weights 100–900. Source:
  `https://fonts.gstatic.com/s/notosansarabic/v33/nwpCtLGrOAZMl5nJ_wfgRg3DrWFZWsnVBJ_sS6tlqHHFlj4wv4r4xA.woff2`
- `ibm-plex-mono-400-latin.woff2`, `ibm-plex-mono-500-latin.woff2`,
  `ibm-plex-mono-600-latin.woff2` — IBM Plex Mono, Latin subset, used
  for technical labels, table headers, kickers, and keycaps. Sources:
  `https://fonts.gstatic.com/s/ibmplexmono/v23/-F63fjptAgt5VM-kVkqdyU8n1i8q1w.woff2`
  `https://fonts.gstatic.com/s/ibmplexmono/v23/-F6qfjptAgt5VM-kVkqdyU8n3twJwlBFgg.woff2`
  `https://fonts.gstatic.com/s/ibmplexmono/v23/-F6qfjptAgt5VM-kVkqdyU8n3vAOwlBFgg.woff2`

All four families are licensed under the SIL Open Font License 1.1.
The licence texts are vendored next to the binaries as
`OFL-dm-sans.txt`, `OFL-manrope.txt`, `OFL-noto-sans-arabic.txt` and
`OFL-ibm-plex-mono.txt`.

Arabic text never uses Manrope or IBM Plex Mono glyphs: the
`--wos-font-display` and `--wos-font-mono` stacks fall back to Noto Sans
Arabic for Arabic locales.
