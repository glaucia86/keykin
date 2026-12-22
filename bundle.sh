#!/usr/bin/env bash
set -euo pipefail
# This module imports Three.js. The other scripts are compiled by tsc.
node_modules/.bin/esbuild src/kin.ts --bundle --minify --target=es2022 --outfile=.build/engine.js
node_modules/.bin/esbuild node_modules/gifenc/dist/gifenc.esm.js --bundle --minify --target=es2022 --global-name=gifenc --outfile=.build/gifenc.js
