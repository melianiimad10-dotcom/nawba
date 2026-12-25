#!/bin/sh
# One-off setup commands. Runs in the "tools" image and then exits.
set -eu

case "${1:-migrate}" in
  migrate)
    node node_modules/prisma/build/index.js migrate deploy
    exec node scripts/app-role.mjs
    ;;
  bootstrap)
    exec node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/bootstrap-production.mjs
    ;;
  demo)
    # The seed refuses to run in production mode or without this explicit flag.
    exec env NODE_ENV=demo ALLOW_DEMO_SEED=true \
      node node_modules/tsx/dist/cli.mjs apps/api/prisma/seed.ts
    ;;
  demo-tamper)
    # Called only by the "demo-fraude" command, after it has checked the data.
    shift
    exec env NODE_ENV=demo ALLOW_DEMO_SEED=true node scripts/demo-tamper.mjs "$@"
    ;;
  *)
    echo "usage: nawba-setup migrate|bootstrap|demo|demo-tamper" >&2
    exit 2
    ;;
esac
