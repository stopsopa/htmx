#!/bin/bash
set -e

# Change directory to project root if script is run from within /benchmark
CDIR="$(cd "$(dirname "$0")" && pwd)"
cd "$CDIR/.."

echo "Starting Benchmark Suite (1,000,000 iterations)..."

# Ensure all engine directories are processed
echo "[1/13] Lodash..."
NODE_OPTIONS="" node benchmark/lodash/bench.ts > benchmark/lodash/bench.log

echo "[2/13] Custom..."
NODE_OPTIONS="" node benchmark/custom/bench.ts > benchmark/custom/bench.log

echo "[3/13] Thunder..."
NODE_OPTIONS="" node benchmark/thunder/bench.ts > benchmark/thunder/bench.log

echo "[4/13] Underscore..."
NODE_OPTIONS="" node benchmark/underscore/bench.ts > benchmark/underscore/bench.log

echo "[5/13] EJS..."
NODE_OPTIONS="" node benchmark/ejs/bench.ts > benchmark/ejs/bench.log

echo "[6/13] Radash..."
NODE_OPTIONS="" node benchmark/radash/bench.ts > benchmark/radash/bench.log

echo "[7/13] Typed-HTML..."
NODE_OPTIONS="" node benchmark/typed-html/bench.ts > benchmark/typed-html/bench.log

echo "[8/13] Eta..."
NODE_OPTIONS="" node benchmark/eta/bench.ts > benchmark/eta/bench.log

echo "[9/13] Handlebars..."
NODE_OPTIONS="" node benchmark/hbs/bench.ts > benchmark/hbs/bench.log

echo "[10/13] Mustache..."
NODE_OPTIONS="" node benchmark/mustache/bench.ts > benchmark/mustache/bench.log

echo "[11/13] Edge..."
NODE_OPTIONS="" node benchmark/edge/bench.ts > benchmark/edge/bench.log

echo "[12/13] Nunjucks..."
NODE_OPTIONS="" node benchmark/nunjucks/bench.ts > benchmark/nunjucks/bench.log

echo "[13/13] ES-Toolkit..."
NODE_OPTIONS="" node benchmark/es-toolkit/bench.ts > benchmark/es-toolkit/bench.log

echo ""
echo "All benchmarks completed. Generating summary report..."

# Aggregate JSON output from all log files and pass to summary.ts
cat benchmark/*/bench.log | grep "{" | node benchmark/summary.ts | tee benchmark/summary.log

echo "all good when all benchmarks ended with exit 0"
