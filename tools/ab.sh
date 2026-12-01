#!/bin/bash
# Blind A/B sheet: tools/ab.sh <ref.png|jpg> <render.png> <sheetname> [crop args...]
# Sheet -> capture/ab/<sheetname>.png ; key -> /root/abkeys/<sheetname>.json (outside the project: critics never see it)
set -e
REF=$1; REN=$2; NAME=$3; shift 3
mkdir -p capture/ab
python3 /root/.agents/skills/papercraft/scripts/ab_sheet.py --ref "$REF" "$REN" --out capture/ab/$NAME.png --key /root/abkeys/$NAME.json "$@"
