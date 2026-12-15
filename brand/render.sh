#!/bin/sh
# Renders social.html into the X cover, the profile pictures and the site's link preview.
cd "$(dirname "$0")" || exit 1
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
node -e '
const fs=require("fs");import("../src/stocks.js").then(({STOCKS})=>{
const want=["NVDAx","TSLAx","AAPLx","AMZNx","GOOGLx","COINx","METAx","HOODx"];
const t=want.map(k=>STOCKS.find(s=>s.ticker===k)?.image);
fs.writeFileSync(".social.html",fs.readFileSync("social.html","utf8").replace("\"MARK\"",()=>JSON.stringify(fs.readFileSync("mark.txt","utf8"))).replace("TOKENS",()=>JSON.stringify(t)))})'
shot(){ "$C" --headless=new --hide-scrollbars --force-device-scale-factor=$4 --window-size=$3 --virtual-time-budget=8000 --screenshot="$1" "file://$PWD/.social.html$2" 2>/dev/null; }
shot x-cover.png "" 1500,500 2
shot x-avatar.png "?avatar" 800,800 1
shot x-avatar-dark.png "?avatar=dark" 800,800 1
shot ../public/og.png "?og" 1200,630 1
rm .social.html
