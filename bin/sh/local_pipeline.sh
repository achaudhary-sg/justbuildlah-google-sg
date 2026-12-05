#!/usr/bin/env bash
# ==============================================================================
# VidiPulse Studio — Local CI/CD Pipeline Runner
# ==============================================================================
# Automates Validate -> Build & Smoke Test -> Package (Container) -> Deploy
# for Staging (stg) and Production (prod) from your local machine.
#
# Usage:
#   ./bin/sh/local_pipeline.sh --env stg  --stage all
#   ./bin/sh/local_pipeline.sh --env prod --stage validate
#   ./bin/sh/local_pipeline.sh --env prod --stage build
#   ./bin/sh/local_pipeline.sh --env prod --stage package
#   ./bin/sh/local_pipeline.sh --env stg  --stage deploy-stg
#   ./bin/sh/local_pipeline.sh --env prod --stage deploy-prod --canary 10
#   ./bin/sh/local_pipeline.sh --env prod --stage rollback
# ==============================================================================

set -euo pipefail

# Resolve repository root regardless of current working directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
cd "${ROOT_DIR}"

# Defaults
ENV_NAME=""
STAGE=""
GCP_PROJECT_ID="${GCP_PROJECT_ID:-}"
GCP_REGION="${GCP_REGION:-asia-southeast1}"
AR_REPO="${AR_REPO:-vidipulse-studio}"
SERVICE_BASE="${SERVICE_BASE:-vidipulse-studio}"
CANARY_PERCENT="10"
IMAGE_TAG=""
IMAGE_TAG_EXPLICIT=""
DRY_RUN="false"
SKIP_CONFIRM="false"
STRICT_AUDIT="false"
SMOKE_PORT="3911"

# Colors (disabled cleanly if not a TTY)
if [[ -t 1 ]]; then
  C_RESET="\033[0m"
  C_BOLD="\033[1m"
  C_RED="\033[31m"
  C_GREEN="\033[32m"
  C_YELLOW="\033[33m"
  C_BLUE="\033[34m"
  C_CYAN="\033[36m"
else
  C_RESET="" C_BOLD="" C_RED="" C_GREEN="" C_YELLOW="" C_BLUE="" C_CYAN=""
fi

log_info()    { echo -e "${C_CYAN}[INFO]${C_RESET} $*"; }
log_ok()      { echo -e "${C_GREEN}[PASS]${C_RESET} $*"; }
log_warn()    { echo -e "${C_YELLOW}[WARN]${C_RESET} $*"; }
log_err()     { echo -e "${C_RED}[FAIL]${C_RESET} $*" >&2; }
log_section() {
  echo ""
  echo -e "${C_BOLD}${C_BLUE}======================================================================${C_RESET}"
  echo -e "${C_BOLD}${C_BLUE}  STAGE: $*${C_RESET}"
  echo -e "${C_BOLD}${C_BLUE}======================================================================${C_RESET}"
}

usage() {
  cat <<'EOF'
VidiPulse Studio — Local CI/CD Pipeline

Usage:
  ./bin/sh/local_pipeline.sh --env <stg|prod> --stage <stage> [options]

Required Arguments:
  --env <stg|prod>        Target environment (aliases: staging, production)
  --stage <stage>         Pipeline stage to execute:
                            validate     Typecheck, config/secret audit, rules & npm audit
                            build        Vite frontend build, esbuild server bundle & live smoke test
                            package      Build & push immutable container to Artifact Registry
                            deploy-stg   Deploy packaged image to Cloud Run Staging + verify
                            deploy-prod  Deploy Firestore rules + Cloud Run Prod canary -> 100%
                            deploy       Auto-maps to deploy-stg (--env stg) or deploy-prod (--env prod)
                            rollback     Shift 100% Cloud Run traffic back to previous healthy revision
                            all          Run validate -> build -> package -> deploy for chosen --env

Optional Flags:
  --project <id>          GCP Project ID (defaults to firebase-applet-config.json or gcloud config)
  --region <region>       GCP Region (default: asia-southeast1)
  --tag <tag>             Custom container image tag (default: git short SHA + UTC timestamp)
  --canary <percent>      Canary traffic percentage for prod rollout (default: 10)
  --dry-run               Print deployment/packaging commands without mutating cloud resources
  --skip-confirm          Skip interactive confirmation prompt on prod deploy/rollback
  --strict-audit          Fail validate stage if high/critical npm vulnerabilities are reported
  -h, --help              Show this help message

Examples:
  ./bin/sh/local_pipeline.sh --env stg  --stage validate
  ./bin/sh/local_pipeline.sh --env stg  --stage build
  ./bin/sh/local_pipeline.sh --env stg  --stage all --dry-run
  ./bin/sh/local_pipeline.sh --env prod --stage deploy-prod --canary 20
EOF
}

run_cmd() {
  if [[ "${DRY_RUN}" == "true" ]]; then
    echo -e "${C_YELLOW}[DRY-RUN]${C_RESET} $*"
    return 0
  fi
  log_info "Executing: $*"
  "$@"
}

require_cmd() {
  local cmd="$1"
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    log_err "Required tool '${cmd}' is not installed or not on PATH."
    exit 1
  fi
}

# Parse CLI flags
while [[ $# -gt 0 ]]; do
  case "$1" in
    --env)
      ENV_NAME="${2:-}"
      shift 2
      ;;
    --stage)
      STAGE="${2:-}"
      shift 2
      ;;
    --project)
      GCP_PROJECT_ID="${2:-}"
      shift 2
      ;;
    --region)
      GCP_REGION="${2:-}"
      shift 2
      ;;
    --tag)
      IMAGE_TAG="${2:-}"
      IMAGE_TAG_EXPLICIT="true"
      shift 2
      ;;
    --canary)
      CANARY_PERCENT="${2:-10}"
      shift 2
      ;;
    --dry-run)
      DRY_RUN="true"
      shift
      ;;
    --skip-confirm)
      SKIP_CONFIRM="true"
      shift
      ;;
    --strict-audit)
      STRICT_AUDIT="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      log_err "Unknown argument: $1"
      usage
      exit 1
      ;;
  esac
done

# Normalize & validate --env
case "${ENV_NAME}" in
  stg|staging)     ENV_NAME="stg" ;;
  prod|production) ENV_NAME="prod" ;;
  "")
    log_err "Missing required argument: --env <stg|prod>"
    usage
    exit 1
    ;;
  *)
    log_err "Invalid --env '${ENV_NAME}'. Expected 'stg' or 'prod'."
    exit 1
    ;;
esac

# Validate & normalize --stage
case "${STAGE}" in
  validate|build|package|deploy-stg|deploy-prod|rollback|all) ;;
  deploy)
    if [[ "${ENV_NAME}" == "prod" ]]; then
      STAGE="deploy-prod"
    else
      STAGE="deploy-stg"
    fi
    ;;
  "")
    log_err "Missing required argument: --stage <validate|build|package|deploy-stg|deploy-prod|deploy|rollback|all>"
    usage
    exit 1
    ;;
  *)
    log_err "Invalid --stage '${STAGE}'."
    usage
    exit 1
    ;;
esac

# Prevent env/stage mismatch
if [[ "${STAGE}" == "deploy-prod" && "${ENV_NAME}" != "prod" ]]; then
  log_err "Refusing to run --stage deploy-prod with --env ${ENV_NAME}. Pass --env prod."
  exit 1
fi
if [[ "${STAGE}" == "deploy-stg" && "${ENV_NAME}" != "stg" ]]; then
  log_err "Refusing to run --stage deploy-stg with --env ${ENV_NAME}. Pass --env stg."
  exit 1
fi

# Auto-detect GCP project ID if not passed explicitly
resolve_gcp_project() {
  if [[ -n "${GCP_PROJECT_ID}" ]]; then
    return 0
  fi
  if [[ -f "${ROOT_DIR}/firebase-applet-config.json" ]]; then
    GCP_PROJECT_ID="$(node -e "const c = require('./firebase-applet-config.json'); process.stdout.write(c.projectId || '');" 2>/dev/null || true)"
  fi
  if [[ -z "${GCP_PROJECT_ID}" ]] && command -v gcloud >/dev/null 2>&1; then
    GCP_PROJECT_ID="$(gcloud config get-value project 2>/dev/null | tr -d '\r\n' || true)"
  fi
}

resolve_image_tag() {
  if [[ -n "${IMAGE_TAG}" ]]; then
    return 0
  fi
  local sha="local"
  if command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    sha="$(git rev-parse --short HEAD 2>/dev/null || echo "local")"
  fi
  local ts
  ts="$(date -u +%Y%m%d-%H%M%S)"
  IMAGE_TAG="${ENV_NAME}-${sha}-${ts}"
}

resolve_gcp_project
resolve_image_tag

SERVICE_NAME="${SERVICE_BASE}-${ENV_NAME}"
IMAGE_STATE_FILE="${ROOT_DIR}/.pipeline_last_image.${ENV_NAME}"
FULL_IMAGE_URI="${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID:-unset-project}/${AR_REPO}/${SERVICE_BASE}:${IMAGE_TAG}"
ENV_LATEST_URI="${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT_ID:-unset-project}/${AR_REPO}/${SERVICE_BASE}:${ENV_NAME}-latest"

log_info "Pipeline Context:"
log_info "  Root Dir   : ${ROOT_DIR}"
log_info "  Env        : ${ENV_NAME}"
log_info "  Stage      : ${STAGE}"
if [[ "${STAGE}" == "all" ]]; then
  if [[ "${ENV_NAME}" == "prod" ]]; then
    log_info "  Plan       : validate -> build -> package -> deploy-prod"
  else
    log_info "  Plan       : validate -> build -> package -> deploy-stg"
  fi
fi
log_info "  GCP Project: ${GCP_PROJECT_ID:-<not detected>}"
log_info "  Region     : ${GCP_REGION}"
log_info "  Service    : ${SERVICE_NAME}"
log_info "  Image Tag  : ${IMAGE_TAG}"
log_info "  Dry Run    : ${DRY_RUN}"

STAGE_RESULTS=()
run_tracked_stage() {
  local name="$1"
  local fn="$2"
  local t0
  t0="$(date +%s)"
  "${fn}"
  local elapsed=$(( $(date +%s) - t0 ))
  STAGE_RESULTS+=("${name}:${elapsed}s")
}

# ==============================================================================
# STAGE 1: VALIDATE & SECURITY SCAN
# ==============================================================================
stage_validate() {
  log_section "1. VALIDATE & SECURITY SCAN (${ENV_NAME})"

  require_cmd node
  require_cmd npm

  # 1.1 Required project files check
  local required_files=(
    "package.json"
    "config/model.cnf"
    "firestore.rules"
    "Dockerfile"
    "server.ts"
  )
  for f in "${required_files[@]}"; do
    if [[ ! -f "${ROOT_DIR}/${f}" ]]; then
      log_err "Missing required file: ${f}"
      exit 1
    fi
  done
  log_ok "Core repository files present."

  # 1.2 Validate centralized config/model.cnf parses cleanly
  node -e '
    const fs = require("fs");
    const raw = fs.readFileSync("config/model.cnf", "utf8");
    const lines = raw.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith("#"));
    const keys = new Set(lines.map(l => l.split("=")[0].trim()));
    const required = [
      "GEMINI_MODEL_TEXT",
      "GEMINI_MODEL_VIDEO",
      "GEMINI_MODEL_MUSIC",
      "GEMINI_MODEL_IMAGE",
      "YOUTUBE_DATA_API_BASE_URL",
      "API_STAGE3_YOUTUBE_REACTIONS",
      "API_STAGE5_SIMULATE_BATCH"
    ];
    const missing = required.filter(k => !keys.has(k));
    if (missing.length > 0) {
      console.error("Missing keys in config/model.cnf:", missing.join(", "));
      process.exit(1);
    }
    console.log("Parsed config/model.cnf OK (" + keys.size + " keys).");
  '
  log_ok "Centralized config/model.cnf validated."

  # 1.3 Audit zero hardcoded model names or raw API URLs in src/ & server/
  if grep -rnE 'gemini-|lyria-|genie-|googleapis\.com|youtube\.com/watch|/api/' server src \
      --exclude-dir=node_modules --exclude-dir=dist >/dev/null 2>&1; then
    log_err "Hardcoded model IDs or API URLs detected outside config/model.cnf:"
    grep -rnE 'gemini-|lyria-|genie-|googleapis\.com|youtube\.com/watch|/api/' server src \
      --exclude-dir=node_modules --exclude-dir=dist
    exit 1
  fi
  log_ok "Config centralization audit passed (zero hardcoded model/API URLs)."

  # 1.4 Scan for accidentally hardcoded secret tokens in src/ & server/
  if grep -rnE '(AIza[0-9A-Za-z_-]{35}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,})' server src \
      --exclude-dir=node_modules --exclude-dir=dist >/dev/null 2>&1; then
    log_err "Potential hardcoded secret detected in server/ or src/!"
    exit 1
  fi
  log_ok "Secret leak scan passed."

  # 1.5 Verify Firestore security rules integrity + ESLint security rules check
  if ! grep -q "rules_version = '2';" firestore.rules; then
    log_err "firestore.rules must specify rules_version = '2';"
    exit 1
  fi
  if grep -qE "allow read, write:\s*if true;" firestore.rules; then
    log_err "Insecure wildcard 'allow read, write: if true;' detected in firestore.rules!"
    exit 1
  fi
  if [[ -f "${ROOT_DIR}/eslint.config.js" ]]; then
    log_info "Running ESLint Firestore security rules audit (npx eslint firestore.rules)..."
    npx eslint firestore.rules
  fi
  log_ok "Firestore security rules hygiene & ESLint security audit passed."

  # 1.6 TypeScript strict typecheck
  log_info "Running TypeScript typecheck (npm run lint)..."
  npm run lint
  log_ok "TypeScript typecheck passed."

  # 1.7 Dependency vulnerability audit
  if [[ -f "${ROOT_DIR}/package-lock.json" ]]; then
    log_info "Running dependency audit (npm audit --omit=dev --audit-level=high)..."
    if ! npm audit --omit=dev --audit-level=high; then
      if [[ "${STRICT_AUDIT}" == "true" ]]; then
        log_err "High/critical vulnerabilities found and --strict-audit is enabled."
        exit 1
      else
        log_warn "npm audit reported advisories (re-run with --strict-audit to block)."
      fi
    else
      log_ok "Dependency vulnerability audit clean."
    fi
  else
    log_warn "No package-lock.json found; skipping npm audit (run 'npm i --package-lock-only' to enable lockfile audits)."
  fi
}

# ==============================================================================
# STAGE 2: BUILD & LOCAL SMOKE TEST
# ==============================================================================
stage_build() {
  log_section "2. BUILD & SMOKE TEST (${ENV_NAME})"

  require_cmd node
  require_cmd npm

  # 2.1 Build Vite production frontend -> dist/
  log_info "Building production frontend bundle (npm run build)..."
  npm run build
  if [[ ! -f "${ROOT_DIR}/dist/index.html" ]]; then
    log_err "Frontend build failed: dist/index.html not found."
    exit 1
  fi
  log_ok "Frontend production bundle built (dist/)."

  # 2.2 Bundle Express production server -> dist-server/server.mjs
  log_info "Bundling production Express server (esbuild -> dist-server/server.mjs)..."
  mkdir -p "${ROOT_DIR}/dist-server"
  npx esbuild server.ts \
    --bundle \
    --platform=node \
    --format=esm \
    --packages=external \
    --outfile=dist-server/server.mjs
  log_ok "Server bundle built (dist-server/server.mjs)."

  # 2.3 Ephemeral production-mode smoke test
  log_info "Running live production-bundle smoke test on port ${SMOKE_PORT}..."
  SMOKE_LOG_FILE="$(mktemp)"
  NODE_ENV=production PORT="${SMOKE_PORT}" node dist-server/server.mjs >"${SMOKE_LOG_FILE}" 2>&1 &
  SMOKE_SERVER_PID=$!

  # Ensure smoke server is always terminated on normal completion, error, or Ctrl+C
  cleanup_smoke() {
    if [[ -n "${SMOKE_SERVER_PID:-}" ]] && kill -0 "${SMOKE_SERVER_PID}" >/dev/null 2>&1; then
      kill "${SMOKE_SERVER_PID}" >/dev/null 2>&1 || true
      wait "${SMOKE_SERVER_PID}" 2>/dev/null || true
    fi
    SMOKE_SERVER_PID=""
    if [[ -n "${SMOKE_LOG_FILE:-}" ]]; then
      rm -f "${SMOKE_LOG_FILE}"
      SMOKE_LOG_FILE=""
    fi
  }
  trap cleanup_smoke EXIT

  local ready="false"
  for _ in $(seq 1 20); do
    if curl -fsS "http://127.0.0.1:${SMOKE_PORT}/api/3-reactions/capabilities" >/dev/null 2>&1; then
      ready="true"
      break
    fi
    sleep 0.3
  done

  if [[ "${ready}" != "true" ]]; then
    log_err "Smoke test server failed to respond on port ${SMOKE_PORT}. Logs:"
    cat "${SMOKE_LOG_FILE}" >&2
    exit 1
  fi

  local cap_json
  cap_json="$(curl -fsS "http://127.0.0.1:${SMOKE_PORT}/api/3-reactions/capabilities")"
  if [[ "${cap_json}" != *"publicYouTubeLookupEnabled"* ]]; then
    log_err "Unexpected capabilities payload: ${cap_json}"
    exit 1
  fi

  local index_html
  index_html="$(curl -fsS "http://127.0.0.1:${SMOKE_PORT}/")"
  if [[ "${index_html}" != *"VidiPulse Studio"* ]]; then
    log_err "Production SPA index.html did not render expected title."
    exit 1
  fi

  cleanup_smoke
  log_ok "Smoke test passed: /api/3-reactions/capabilities -> ${cap_json}"
  log_ok "Smoke test passed: / served production SPA HTML."
}

# ==============================================================================
# STAGE 3: PACKAGE (IMMUTABLE CONTAINER -> ARTIFACT REGISTRY)
# ==============================================================================
stage_package() {
  log_section "3. PACKAGE IMMUTABLE CONTAINER (${ENV_NAME})"

  if [[ -z "${GCP_PROJECT_ID}" ]]; then
    log_err "GCP Project ID could not be resolved. Pass --project <gcp-project-id>."
    exit 1
  fi

  if [[ "${DRY_RUN}" != "true" ]]; then
    require_cmd gcloud
  fi

  # Ensure Artifact Registry repository exists
  log_info "Ensuring Artifact Registry repo '${AR_REPO}' exists in ${GCP_REGION}..."
  if [[ "${DRY_RUN}" == "true" ]]; then
    run_cmd gcloud artifacts repositories describe "${AR_REPO}" \
      --location="${GCP_REGION}" --project="${GCP_PROJECT_ID}"
  else
    if ! gcloud artifacts repositories describe "${AR_REPO}" \
        --location="${GCP_REGION}" --project="${GCP_PROJECT_ID}" >/dev/null 2>&1; then
      run_cmd gcloud artifacts repositories create "${AR_REPO}" \
        --repository-format=docker \
        --location="${GCP_REGION}" \
        --project="${GCP_PROJECT_ID}" \
        --description="VidiPulse Studio container images"
    fi
  fi

  # Prefer local Docker if daemon is running; otherwise build remotely via Cloud Build
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    log_info "Local Docker daemon detected — building & pushing via Docker..."
    run_cmd gcloud auth configure-docker "${GCP_REGION}-docker.pkg.dev" --quiet
    run_cmd docker build \
      --platform=linux/amd64 \
      -t "${FULL_IMAGE_URI}" \
      -t "${ENV_LATEST_URI}" \
      .
    run_cmd docker push "${FULL_IMAGE_URI}"
    run_cmd docker push "${ENV_LATEST_URI}"
  else
    log_info "Local Docker daemon unavailable — packaging via Cloud Build..."
    run_cmd gcloud builds submit \
      --project="${GCP_PROJECT_ID}" \
      --region="${GCP_REGION}" \
      --tag="${FULL_IMAGE_URI}" \
      .
    run_cmd gcloud artifacts docker tags add "${FULL_IMAGE_URI}" "${ENV_LATEST_URI}"
  fi

  if [[ "${DRY_RUN}" != "true" ]]; then
    echo "${FULL_IMAGE_URI}" > "${IMAGE_STATE_FILE}"
  fi
  log_ok "Packaged immutable image: ${FULL_IMAGE_URI}"
}

# Helper to verify a deployed Cloud Run URL
verify_deployed_url() {
  local target_url="$1"
  local label="$2"
  log_info "Running post-deploy verification against ${label} (${target_url})..."
  if [[ "${DRY_RUN}" == "true" ]]; then
    run_cmd curl -fsS "${target_url}/api/3-reactions/capabilities"
    run_cmd curl -fsS "${target_url}/"
    return 0
  fi

  local cap_resp
  cap_resp="$(curl -fsS --max-time 15 "${target_url}/api/3-reactions/capabilities")"
  if [[ "${cap_resp}" != *"publicYouTubeLookupEnabled"* ]]; then
    log_err "${label} API health check failed: ${cap_resp}"
    return 1
  fi
  curl -fsS --max-time 15 "${target_url}/" >/dev/null
  log_ok "${label} verified healthy (${cap_resp})."
}

resolve_deploy_image() {
  if [[ -f "${IMAGE_STATE_FILE}" && -z "${IMAGE_TAG_EXPLICIT:-}" ]]; then
    cat "${IMAGE_STATE_FILE}"
  else
    echo "${FULL_IMAGE_URI}"
  fi
}

# ==============================================================================
# STAGE 4: DEPLOY STAGING (CLOUD RUN STAGING + SMOKE VERIFY)
# ==============================================================================
stage_deploy_stg() {
  log_section "4. DEPLOY TO STAGING (Cloud Run: ${SERVICE_NAME})"

  if [[ -z "${GCP_PROJECT_ID}" ]]; then
    log_err "GCP Project ID required. Pass --project <gcp-project-id>."
    exit 1
  fi
  if [[ "${DRY_RUN}" != "true" ]]; then
    require_cmd gcloud
  fi

  local deploy_image
  deploy_image="$(resolve_deploy_image)"
  log_info "Deploying image: ${deploy_image}"

  # 4.1 Deploy Firestore rules to staging project
  if command -v firebase >/dev/null 2>&1 || [[ "${DRY_RUN}" == "true" ]]; then
    log_info "Deploying Firestore security rules to staging project (${GCP_PROJECT_ID})..."
    run_cmd firebase deploy --only firestore:rules --project "${GCP_PROJECT_ID}"
    log_ok "Firestore rules deployed for staging."
  fi

  # 4.2 Deploy container image to Cloud Run Staging

  run_cmd gcloud run deploy "${SERVICE_NAME}" \
    --project="${GCP_PROJECT_ID}" \
    --region="${GCP_REGION}" \
    --image="${deploy_image}" \
    --platform=managed \
    --allow-unauthenticated \
    --port=8080 \
    --cpu=1 \
    --memory=1Gi \
    --min-instances=0 \
    --max-instances=3 \
    --set-env-vars="NODE_ENV=production,APP_ENV=stg" \
    --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,YOUTUBE_API_KEY=YOUTUBE_API_KEY:latest"

  local stg_url="https://${SERVICE_NAME}-example.a.run.app"
  if [[ "${DRY_RUN}" != "true" ]]; then
    stg_url="$(gcloud run services describe "${SERVICE_NAME}" \
      --project="${GCP_PROJECT_ID}" \
      --region="${GCP_REGION}" \
      --format='value(status.url)')"
  fi

  verify_deployed_url "${stg_url}" "Staging"
  log_ok "Staging deployment complete: ${stg_url}"
}

# ==============================================================================
# STAGE 5: DEPLOY PRODUCTION (FIRESTORE RULES + CANARY -> 100% PROMOTION)
# ==============================================================================
stage_deploy_prod() {
  log_section "5. DEPLOY TO PRODUCTION (Cloud Run: ${SERVICE_NAME})"

  if [[ -z "${GCP_PROJECT_ID}" ]]; then
    log_err "GCP Project ID required. Pass --project <gcp-project-id>."
    exit 1
  fi
  if [[ "${DRY_RUN}" != "true" ]]; then
    require_cmd gcloud
  fi

  local deploy_image
  deploy_image="$(resolve_deploy_image)"
  log_info "Target Production Project : ${GCP_PROJECT_ID}"
  log_info "Target Production Service : ${SERVICE_NAME}"
  log_info "Target Immutable Image    : ${deploy_image}"
  log_info "Canary Traffic Split      : ${CANARY_PERCENT}% -> 100%"

  if [[ "${SKIP_CONFIRM}" != "true" && "${DRY_RUN}" != "true" ]]; then
    echo ""
    read -r -p "Type 'deploy-prod' to confirm Production rollout: " confirm_input
    if [[ "${confirm_input}" != "deploy-prod" ]]; then
      log_warn "Production deployment aborted by user."
      exit 1
    fi
  fi

  # 5.1 Deploy hardened Firestore rules first
  if command -v firebase >/dev/null 2>&1 || [[ "${DRY_RUN}" == "true" ]]; then
    log_info "Deploying Firestore security rules..."
    run_cmd firebase deploy --only firestore:rules --project "${GCP_PROJECT_ID}"
    log_ok "Firestore rules deployed."
  else
    log_warn "Firebase CLI not found on PATH — skipping firestore.rules deploy (install firebase-tools to automate)."
  fi

  # 5.2 Deploy new revision with --no-traffic and canary tag
  log_info "Deploying production candidate revision (--no-traffic --tag canary)..."
  run_cmd gcloud run deploy "${SERVICE_NAME}" \
    --project="${GCP_PROJECT_ID}" \
    --region="${GCP_REGION}" \
    --image="${deploy_image}" \
    --platform=managed \
    --allow-unauthenticated \
    --no-traffic \
    --tag=canary \
    --port=8080 \
    --cpu=2 \
    --memory=2Gi \
    --min-instances=1 \
    --max-instances=20 \
    --set-env-vars="NODE_ENV=production,APP_ENV=prod" \
    --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest,YOUTUBE_API_KEY=YOUTUBE_API_KEY:latest"

  # 5.3 Verify canary URL BEFORE routing live user traffic
  local canary_url="https://canary---${SERVICE_NAME}-example.a.run.app"
  if [[ "${DRY_RUN}" != "true" ]]; then
    canary_url="$(gcloud run services describe "${SERVICE_NAME}" \
      --project="${GCP_PROJECT_ID}" \
      --region="${GCP_REGION}" \
      --format='value(status.traffic[?tag=="canary"].url)')"
  fi

  if ! verify_deployed_url "${canary_url}" "Prod Canary"; then
    log_err "Canary health check failed! Keeping 0% live traffic on new revision."
    exit 1
  fi

  # 5.4 Shift canary traffic (e.g., 10%), re-verify, then promote to 100%
  if [[ "${CANARY_PERCENT}" -gt 0 && "${CANARY_PERCENT}" -lt 100 ]]; then
    log_info "Shifting ${CANARY_PERCENT}% live traffic to canary..."
    run_cmd gcloud run services update-traffic "${SERVICE_NAME}" \
      --project="${GCP_PROJECT_ID}" \
      --region="${GCP_REGION}" \
      --to-tags="canary=${CANARY_PERCENT}"

    if [[ "${DRY_RUN}" != "true" ]]; then
      log_info "Monitoring canary for 10 seconds before 100% promotion..."
      sleep 10
      verify_deployed_url "${canary_url}" "Prod Canary (${CANARY_PERCENT}%)"
    fi
  fi

  log_info "Promoting canary revision to 100% production traffic..."
  run_cmd gcloud run services update-traffic "${SERVICE_NAME}" \
    --project="${GCP_PROJECT_ID}" \
    --region="${GCP_REGION}" \
    --to-latest

  local prod_url="https://${SERVICE_NAME}-example.a.run.app"
  if [[ "${DRY_RUN}" != "true" ]]; then
    prod_url="$(gcloud run services describe "${SERVICE_NAME}" \
      --project="${GCP_PROJECT_ID}" \
      --region="${GCP_REGION}" \
      --format='value(status.url)')"
  fi
  verify_deployed_url "${prod_url}" "Production (100%)"
  log_ok "Production rollout complete: ${prod_url}"
}

# ==============================================================================
# ROLLBACK STAGE (INSTANT TRAFFIC REVERT TO PREVIOUS HEALTHY REVISION)
# ==============================================================================
stage_rollback() {
  log_section "ROLLBACK (${SERVICE_NAME})"

  if [[ -z "${GCP_PROJECT_ID}" ]]; then
    log_err "GCP Project ID required. Pass --project <gcp-project-id>."
    exit 1
  fi

  if [[ "${DRY_RUN}" == "true" ]]; then
    run_cmd gcloud run revisions list --service="${SERVICE_NAME}" --region="${GCP_REGION}" --project="${GCP_PROJECT_ID}" --limit=2
    run_cmd gcloud run services update-traffic "${SERVICE_NAME}" --region="${GCP_REGION}" --project="${GCP_PROJECT_ID}" --to-revisions="PREVIOUS_REVISION=100"
    log_ok "Dry-run rollback preview completed."
    return 0
  fi

  require_cmd gcloud
  local prev_rev
  prev_rev="$(gcloud run revisions list \
    --service="${SERVICE_NAME}" \
    --region="${GCP_REGION}" \
    --project="${GCP_PROJECT_ID}" \
    --sort-by='~metadata.creationTimestamp' \
    --limit=2 \
    --format='value(metadata.name)' | sed -n '2p')"

  if [[ -z "${prev_rev}" ]]; then
    log_err "No previous Cloud Run revision found for ${SERVICE_NAME}."
    exit 1
  fi

  if [[ "${SKIP_CONFIRM}" != "true" ]]; then
    read -r -p "Roll back ${SERVICE_NAME} 100% traffic to '${prev_rev}'? (yes/no): " ans
    if [[ "${ans}" != "yes" ]]; then
      log_warn "Rollback cancelled."
      exit 1
    fi
  fi

  run_cmd gcloud run services update-traffic "${SERVICE_NAME}" \
    --project="${GCP_PROJECT_ID}" \
    --region="${GCP_REGION}" \
    --to-revisions="${prev_rev}=100"
  log_ok "Rolled back ${SERVICE_NAME} to revision ${prev_rev}."
}

# ==============================================================================
# STAGE DISPATCHER
# ==============================================================================
case "${STAGE}" in
  validate)    run_tracked_stage "validate" stage_validate ;;
  build)       run_tracked_stage "build" stage_build ;;
  package)     run_tracked_stage "package" stage_package ;;
  deploy-stg)  run_tracked_stage "deploy-stg" stage_deploy_stg ;;
  deploy-prod) run_tracked_stage "deploy-prod" stage_deploy_prod ;;
  rollback)    run_tracked_stage "rollback" stage_rollback ;;
  all)
    run_tracked_stage "validate" stage_validate
    run_tracked_stage "build" stage_build
    run_tracked_stage "package" stage_package
    if [[ "${ENV_NAME}" == "prod" ]]; then
      run_tracked_stage "deploy-prod" stage_deploy_prod
    else
      run_tracked_stage "deploy-stg" stage_deploy_stg
    fi
    ;;
esac

echo ""
echo -e "${C_BOLD}${C_GREEN}==================== PIPELINE SUMMARY (${ENV_NAME}) ====================${C_RESET}"
for entry in "${STAGE_RESULTS[@]}"; do
  stage_label="${entry%%:*}"
  stage_dur="${entry##*:}"
  printf "  [PASS] %-14s (%s)\n" "${stage_label}" "${stage_dur}"
done
echo -e "${C_BOLD}${C_GREEN}==================================================================${C_RESET}"
log_ok "Pipeline finished successfully (env=${ENV_NAME}, stage=${STAGE})."
