#!/bin/bash
set -e
node_modules/.bin/esbuild src/kin.js --bundle --minify --outfile=src/assets/kin.js
