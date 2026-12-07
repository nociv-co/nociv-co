#!/usr/bin/env bash
# Cloudflare Pages build for nociv.co.
# Copies the site into _site and leaves out what should not be public:
# backend/ (SQL and function source), claude/ (private team docs), .git, .github, README.md, this script.
# Cloudflare settings: Build command "bash build.sh", Build output directory "_site".
set -euo pipefail
rm -rf _site
mkdir -p _site
tar --exclude=./.git --exclude=./.github --exclude=./backend --exclude=./_site \
    --exclude=./README.md --exclude=./build.sh --exclude=./CNAME --exclude=./claude \
    --exclude=./wrangler.jsonc --exclude=./.gitignore --exclude=./.wrangler \
    -cf - . | tar -xf - -C _site
echo "Built _site with $(find _site -type f | wc -l) files"
