#!/bin/sh
# Runs a build command on some of the processors, so the computer stays usable
# and cool. BUILD_CPUS sets the number; the default is half of them.
set -eu
total=$(nproc)
count=${BUILD_CPUS:-$(((total + 1) / 2))}
[ "$count" -le "$total" ] || count=$total
exec taskset -c "0-$((count - 1))" "$@"
