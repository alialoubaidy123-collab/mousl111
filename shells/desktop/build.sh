#!/bin/sh
# يبني نسخة ويندوز. شغّله من هذا المجلد.
set -e
rm -rf app && cp -r ../../public app
npm install --no-audit --no-fund electron@33 electron-builder@25 --save-dev
npx electron-builder --win --x64 --publish never
