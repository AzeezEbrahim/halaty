#!/usr/bin/env bash
# Checks that your computer has what Halaty needs, then sets it up.
#
#   ./setup.sh                       The app, with sample data
#   ./setup.sh --gemini-key=KEY      Also turns on the AI chat
#   ./setup.sh --ai --gemini-key=KEY Also prepares document reading
#
# It doesn't install Docker, Node.js or pnpm for you. If one is missing, it shows
# you the command to install it.
set -euo pipefail
cd "$(dirname "$0")"

MIN_NODE=22
missing=0

have() { command -v "$1" >/dev/null 2>&1; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
need() {
  printf '  \033[31m✗\033[0m %s\n      %s\n' "$1" "$2"
  missing=1
}

if [ "$(uname -s)" = "Darwin" ] && have brew; then
  get_docker="brew install --cask docker-desktop   (then open Docker Desktop)"
  get_node="brew install node"
  get_pnpm="brew install pnpm"
  get_uv="brew install uv"
elif [ "$(uname -s)" = "Darwin" ]; then
  get_docker="Download Docker Desktop: https://docs.docker.com/get-docker/"
  get_node="Download the LTS version: https://nodejs.org"
  get_pnpm="npm install -g pnpm"
  get_uv="curl -LsSf https://astral.sh/uv/install.sh | sh"
else
  get_docker="curl -fsSL https://get.docker.com | sudo sh"
  if grep -qi microsoft /proc/version 2>/dev/null; then
    get_docker="Install Docker Desktop on Windows, then turn on Settings > Resources > WSL integration"
  fi
  get_node="Install the LTS version: https://nodejs.org/en/download"
  get_pnpm="npm install -g pnpm"
  get_uv="curl -LsSf https://astral.sh/uv/install.sh | sh"
fi

echo "Checking your computer"

if ! have docker; then
  need "Docker is not installed" "$get_docker"
elif docker_error=$(docker info 2>&1 >/dev/null); then
  ok "Docker"
elif [[ "$docker_error" == *"permission denied"* ]]; then
  need "Docker is installed, but your user can't use it" \
    "sudo usermod -aG docker \$USER   (then log out and back in)"
else
  need "Docker is installed, but not running" "Start Docker, then wait until it says it is running"
fi

if ! have node; then
  need "Node.js is not installed" "$get_node"
elif node_version=$(node -p 'process.versions.node' 2>&1) && [ "${node_version%%.*}" -ge "$MIN_NODE" ]; then
  ok "Node.js $node_version"
elif [[ "$node_version" == *libatomic* ]]; then
  need "Node.js can't start: libatomic is missing" "sudo apt install -y libatomic1"
else
  need "Node.js $MIN_NODE or newer is needed (you have $node_version)" "$get_node"
fi

if have pnpm; then ok "pnpm"; else need "pnpm is not installed" "$get_pnpm"; fi

if [[ " $* " == *" --ai "* ]]; then
  if have uv; then ok "uv"; else need "uv is not installed (used for document reading)" "$get_uv"; fi
fi

if [ "$missing" -ne 0 ]; then
  printf '\nInstall what is missing, open a new terminal, and run ./setup.sh again.\n'
  exit 1
fi

printf '\nInstalling packages\n'
pnpm install
pnpm quickstart "$@"
