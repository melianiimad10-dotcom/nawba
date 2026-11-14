# Vendored fonts

These files are self-hosted through `next/font/local` so production
builds never fetch fonts from Google at build or runtime.

- `inter-latin-variable.woff2` — Inter variable font, Latin subset,
  weights 100–900. Source:
  `https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2`
- `noto-sans-arabic-variable.woff2` — Noto Sans Arabic variable font,
  Arabic subset, weights 100–900. Source:
  `https://fonts.gstatic.com/s/notosansarabic/v33/nwpCtLGrOAZMl5nJ_wfgRg3DrWFZWsnVBJ_sS6tlqHHFlj4wv4r4xA.woff2`
- `space-grotesk-latin-variable.woff2` — Space Grotesk variable font,
  Latin subset, weights 300–700. Used for display headings and metrics.
  Source:
  `https://fonts.gstatic.com/s/spacegrotesk/v22/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2`
- `ibm-plex-mono-400-latin.woff2`, `ibm-plex-mono-500-latin.woff2`,
  `ibm-plex-mono-600-latin.woff2` — IBM Plex Mono, Latin subset, used
  for technical labels, table headers, kickers, and keycaps. Sources:
  `https://fonts.gstatic.com/s/ibmplexmono/v23/-F63fjptAgt5VM-kVkqdyU8n1i8q1w.woff2`
  `https://fonts.gstatic.com/s/ibmplexmono/v23/-F6qfjptAgt5VM-kVkqdyU8n3twJwlBFgg.woff2`
  `https://fonts.gstatic.com/s/ibmplexmono/v23/-F6qfjptAgt5VM-kVkqdyU8n3vAOwlBFgg.woff2`

All four families are licensed under the SIL Open Font License 1.1.
The licence texts are vendored next to the binaries as
`OFL-space-grotesk.txt` and `OFL-ibm-plex-mono.txt`; Inter and Noto Sans
Arabic are covered by the same OFL 1.1 terms.

Arabic text never uses Space Grotesk or IBM Plex Mono glyphs: the
`--wos-font-display` and `--wos-font-mono` stacks fall back to Noto Sans
Arabic for Arabic locales.
