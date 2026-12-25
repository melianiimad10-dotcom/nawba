#!/bin/sh
# SHA-256 fingerprint of the local root certificate, as phones display it.
set -eu
sed '/^-----/d' /data/caddy/pki/authorities/local/root.crt | base64 -d | sha256sum \
  | cut -d' ' -f1 | tr 'a-f' 'A-F' | sed 's/../&:/g; s/:$//'
