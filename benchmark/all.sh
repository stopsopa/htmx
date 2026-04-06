# 
# /bin/bash benchmark/all.sh
# 

set -e

# Change directory to project root if script is run from within /benchmark
CDIR="$(cd "$(dirname "$0")" && pwd)"
cd "$CDIR/.."

echo "Starting Benchmark Suite (1,000,000 iterations, 4 concurrently)..."

# Define all the ENGINE directories
ENGINES=(
  "lodash"
  "custom"
  "underscore"
  "radash"
  "eta"
)
  # "typetify"
  # "es-toolkit"
  # "thunder"
  # "ejs"
  # "typed-html"
  # "hbs"
  # "mustache"
  # "edge"
  # "nunjucks"
  # "dot"

# Run them in parallel keeping up to 4 running at all times using xargs
printf "%s\n" "${ENGINES[@]}" | xargs -n 1 -P 3 -I {} bash -c '
  ENGINE="{}"
  echo "Started ${ENGINE}"
  NODE_OPTIONS="" node "benchmark/${ENGINE}/bench.ts" > "benchmark/${ENGINE}/bench.log"  
'

echo ""
echo "All benchmarks completed. Generating summary report..."

# Aggregate JSON output from all log files and pass to summary.ts
cat benchmark/*/bench.log | grep "{" | node benchmark/summary.ts | tee benchmark/summary.log

echo "all good when all benchmarks ended with exit 0"
