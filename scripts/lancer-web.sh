#!/usr/bin/env bash
# =============================================================================
#  XCCM2 — Lancement du front en local (XCCM2-Web)
# =============================================================================
#  À lancer APRÈS lancer-api.sh (dans un autre terminal). Ce script :
#    1. vérifie les outils nécessaires (git, Node.js >= 20.9) et propose
#       d'installer ceux qui manquent ;
#    2. récupère le dépôt XCCM2-Web, ou le met à jour avec la version de GitHub ;
#    3. crée le fichier .env.local (adresse de l'API, clé JWT identique à l'API) ;
#    4. installe les dépendances npm (à chaque changement de package-lock.json) ;
#    5. vérifie que l'API répond, puis lance le front (http://localhost:3000).
#
#  Utilisation :   bash lancer-web.sh [options]
#    --port N              port du front (3000 par défaut ; sinon le premier libre entre 3000 et 3005)
#    --api URL             adresse de l'API (http://localhost:3001 par défaut)
#    --branche NOM         branche à lancer (main par défaut)
#    --sans-maj            ne met pas à jour le dépôt (par défaut : version de GitHub)
#    --installer-seulement prépare tout mais ne lance pas le front
#    -y, --oui             répond « oui » à toutes les questions
#    -h, --aide            affiche cette aide
#
#  Variables facultatives : XCCM_WEB_DIR (dossier du dépôt front), XCCM_API_DIR (dossier de l'API,
#  pour reprendre sa clé JWT_SECRET).
#
#  Linux et macOS. Sous Windows : utiliser WSL 2 (Ubuntu).
# =============================================================================
set -euo pipefail

REPO_URL="https://github.com/XCCM2-2k27-V2/XCCM2-Web.git"
NODE_MIN="20.9.0"
NODE_INSTALL_MAJOR="22"

WEB_PORT=""; API_URL="http://localhost:3001"; BRANCH="main"
DO_UPDATE=1; SETUP_ONLY=0; ASSUME_YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --port) WEB_PORT="${2:?--port attend un numéro}"; shift ;;
    --api) API_URL="${2:?--api attend une adresse}"; shift ;;
    --branche) BRANCH="${2:?--branche attend un nom}"; shift ;;
    --maj) DO_UPDATE=1 ;;   # ancienne option, la mise à jour est maintenant faite par défaut
    --sans-maj) DO_UPDATE=0 ;;
    --installer-seulement) SETUP_ONLY=1 ;;
    -y|--oui) ASSUME_YES=1 ;;
    -h|--aide) sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Option inconnue : $1 (voir --aide)"; exit 1 ;;
  esac
  shift
done
API_URL="${API_URL%/}"
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASE_DIR="$(dirname "$SCRIPTS_DIR")"
# Script rangé dans le dépôt lui-même (dossier scripts/) : c'est ce dépôt qu'on lance.
if [ -f "$BASE_DIR/package.json" ] && [ -d "$BASE_DIR/app" ]; then
  XCCM_WEB_DIR="${XCCM_WEB_DIR:-$BASE_DIR}"
  BASE_DIR="$(dirname "$BASE_DIR")"
fi

# --- Affichage ---------------------------------------------------------------
if [ -t 1 ]; then B=$'\033[1m'; G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; C=$'\033[36m'; N=$'\033[0m'; else B=; G=; Y=; R=; C=; N=; fi
step() { echo; echo "${B}${C}==> $*${N}"; }
ok()   { echo "  ${G}✔${N} $*"; }
warn() { echo "  ${Y}⚠${N} $*"; }
die()  { echo; echo "${R}✖ $*${N}" >&2; exit 1; }
ask()  {
  [ "$ASSUME_YES" = 1 ] && return 0
  [ -t 0 ] || return 1
  local r; read -r -p "  $1 [O/n] " r; case "${r:-o}" in [oOyY]*) return 0 ;; *) return 1 ;; esac
}
have() { command -v "$1" >/dev/null 2>&1; }
version_ge() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -t. -k1,1n -k2,2n -k3,3n | head -n1)" = "$2" ]; }
apt_install() {
  if have apt-get; then sudo apt-get update -qq && sudo apt-get install -y "$@"; return; fi
  if have dnf; then sudo dnf install -y "$@"; return; fi
  if have brew; then brew install "$@"; return; fi
  return 1
}
port_free() {
  node -e "const s=require('net').createServer();s.once('error',()=>process.exit(1));s.once('listening',()=>s.close(()=>process.exit(0)));s.listen($1)" 2>/dev/null
}

echo "${B}XCCM2 — préparation et lancement du front${N}"

# --- 1. Outils -----------------------------------------------------------------
step "1/5 Vérification des outils"
if ! have git; then
  warn "git n'est pas installé."
  ask "L'installer maintenant ?" && apt_install git || die "Installez git (https://git-scm.com/downloads) puis relancez."
fi
ok "git $(git --version | awk '{print $3}')"

load_nvm() { export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && return 0; return 1; }
node_ok() { have node && version_ge "$(node -v | sed 's/^v//')" "$NODE_MIN"; }
if ! node_ok; then
  load_nvm && nvm use --silent "$NODE_INSTALL_MAJOR" >/dev/null 2>&1 || true
fi
if ! node_ok; then
  if have node; then warn "Node.js $(node -v) est trop ancien (il faut au moins $NODE_MIN)."; else warn "Node.js n'est pas installé."; fi
  if ask "Installer Node.js $NODE_INSTALL_MAJOR avec nvm (dans votre dossier personnel, sans sudo) ?"; then
    if ! load_nvm; then
      have curl || apt_install curl || die "curl est nécessaire pour installer nvm."
      curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash >/dev/null
      load_nvm || die "Échec de l'installation de nvm."
    fi
    nvm install "$NODE_INSTALL_MAJOR" >/dev/null && nvm alias default "$NODE_INSTALL_MAJOR" >/dev/null && nvm use --silent "$NODE_INSTALL_MAJOR"
    node_ok || die "Node.js n'a pas pu être installé."
  else
    die "Installez Node.js $NODE_INSTALL_MAJOR (https://nodejs.org) puis relancez."
  fi
fi
ok "Node.js $(node -v), npm $(npm -v)"

# --- 2. Dépôt ------------------------------------------------------------------
step "2/5 Dépôt XCCM2-Web"
WEB_DIR="${XCCM_WEB_DIR:-}"
if [ -z "$WEB_DIR" ]; then
  for d in "$BASE_DIR/XCCM2-Web" "$BASE_DIR/XCCM_2"; do [ -f "$d/next.config.ts" ] || [ -f "$d/next.config.js" ] || [ -f "$d/next.config.mjs" ] || continue; [ -d "$d/app" ] && WEB_DIR="$d" && break; done
fi
if [ -z "$WEB_DIR" ]; then
  WEB_DIR="$BASE_DIR/XCCM2-Web"
  echo "  Clonage de $REPO_URL (branche $BRANCH) dans $WEB_DIR"
  git clone --branch "$BRANCH" "$REPO_URL" "$WEB_DIR" || die "Échec du clonage. Avez-vous accès au dépôt ?"
fi
[ -f "$WEB_DIR/package.json" ] && [ -d "$WEB_DIR/app" ] || die "$WEB_DIR ne ressemble pas au dépôt du front."
cd "$WEB_DIR"
ok "Dossier : $WEB_DIR (branche $(git branch --show-current 2>/dev/null || echo '?'))"
# update_repo URL BRANCHE : aligne le dossier sur la version de GitHub, sans jamais
# écraser un travail local (modifications non commitées, autre branche, commits locaux).
update_repo() {
  local url="$1" branch="$2" current
  current="$(git branch --show-current 2>/dev/null || true)"
  # package-lock.json modifié seul : c'est npm install qui l'a réécrit, pas un travail local.
  if [ "$(git status --porcelain --untracked-files=no)" = " M package-lock.json" ]; then
    git checkout --quiet -- package-lock.json
  fi
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    warn "Modifications locales présentes : mise à jour ignorée (version locale lancée)."; return
  fi
  if [ "$current" != "$branch" ]; then
    if git show-ref --verify --quiet "refs/heads/$branch" || git ls-remote --exit-code --heads "$url" "$branch" >/dev/null 2>&1; then
      warn "Le dossier était sur la branche « ${current:-?} » : passage sur « $branch »."
      git fetch --quiet "$url" "$branch" || { warn "GitHub injoignable : version locale lancée."; return; }
      if git show-ref --verify --quiet "refs/heads/$branch"; then git switch --quiet "$branch" || { warn "Changement de branche impossible : version locale lancée."; return; }
      else git switch --quiet -c "$branch" FETCH_HEAD || { warn "Changement de branche impossible : version locale lancée."; return; }; fi
    else
      warn "Branche « $branch » introuvable : version locale lancée."; return
    fi
  fi
  local before; before="$(git rev-parse --short HEAD)"
  if ! git fetch --quiet "$url" "$branch"; then warn "GitHub injoignable : version locale lancée ($before)."; return; fi
  if git merge --ff-only --quiet FETCH_HEAD 2>/dev/null; then
    local after; after="$(git rev-parse --short HEAD)"
    if [ "$before" = "$after" ]; then ok "Déjà à jour avec GitHub ($after)"; else ok "Mis à jour avec GitHub : $before → $after"; fi
  else
    warn "Des commits locaux divergent de GitHub : mise à jour ignorée (version locale lancée)."
  fi
}
if [ "$DO_UPDATE" = 1 ]; then update_repo "$REPO_URL" "$BRANCH"; else ok "Mise à jour ignorée (--sans-maj)"; fi

# --- 3. Fichier .env.local --------------------------------------------------------
step "3/5 Configuration (.env.local)"
get_env() { # get_env FICHIER CLE -> valeur sans guillemets
  node -e 'const fs=require("fs");const [f,k]=process.argv.slice(1);if(!fs.existsSync(f))process.exit(0);
const m=fs.readFileSync(f,"utf8").match(new RegExp(`^${k}=(.*)$`,"m"));if(m)console.log(m[1].trim().replace(/^["\x27]|["\x27]$/g,""));' "$@"; }
set_env() {
  node -e 'const fs=require("fs");const [f,k,v]=process.argv.slice(1);
let s=fs.existsSync(f)?fs.readFileSync(f,"utf8"):"";const line=`${k}="${v}"`;
const re=new RegExp(`^${k}=.*$`,"m");s=re.test(s)?s.replace(re,()=>line):s.replace(/\n?$/,"\n")+line+"\n";fs.writeFileSync(f,s);' "$@"; }

# Le front vérifie lui-même les jetons de connexion : sa clé JWT_SECRET doit être
# exactement celle de l'API. On la reprend dans le .env de l'API.
API_DIR="${XCCM_API_DIR:-}"
if [ -z "$API_DIR" ]; then
  for d in "$BASE_DIR/XCCM2-api" "$BASE_DIR/XCCM2-API"; do [ -f "$d/.env" ] && API_DIR="$d" && break; done
fi
API_SECRET=""; [ -n "$API_DIR" ] && API_SECRET="$(get_env "$API_DIR/.env" JWT_SECRET)"

if [ ! -f .env.local ]; then
  [ -f .env.example ] && cp .env.example .env.local || : > .env.local
  set_env .env.local NEXT_PUBLIC_API_URL "$API_URL"
  set_env .env.local NEXT_PUBLIC_HOCUSPOCUS_URL "ws://localhost:1234"
  ok ".env.local créé"
else
  ok ".env.local existant conservé"
fi
# Réglage ajouté depuis (blocs de contenu) : origine des vidéos/sons autorisée par la CSP.
grep -q '^NEXT_PUBLIC_MEDIA_ORIGINS=' .env.local || { set_env .env.local NEXT_PUBLIC_MEDIA_ORIGINS "http://localhost:9000"; ok "NEXT_PUBLIC_MEDIA_ORIGINS ajouté au .env.local"; }
WEB_SECRET="$(get_env .env.local JWT_SECRET)"
if [ -n "$API_SECRET" ]; then
  if [ "$WEB_SECRET" != "$API_SECRET" ]; then
    case "$WEB_SECRET" in
      ""|your-super-secret*) ;;
      *) cp .env.local .env.local.bak && warn "JWT_SECRET différent de celui de l'API : corrigé (ancienne version dans .env.local.bak)." ;;
    esac
    set_env .env.local JWT_SECRET "$API_SECRET"
  fi
  ok "Clé JWT identique à celle de l'API ($API_DIR/.env)"
else
  case "$WEB_SECRET" in
    ""|your-super-secret*) die "Impossible de trouver la clé JWT_SECRET de l'API.
   Lancez d'abord lancer-api.sh (il crée le .env de l'API), ou indiquez son dossier :
   XCCM_API_DIR=/chemin/vers/XCCM2-api bash lancer-web.sh" ;;
    *) warn "API introuvable à côté de ce dossier : je garde la clé JWT_SECRET de .env.local (elle doit être identique à celle de l'API)." ;;
  esac
fi

# --- 4. Dépendances --------------------------------------------------------------
step "4/5 Dépendances npm"
# Empreinte de package.json + package-lock.json : toute dépendance ajoutée sur GitHub
# (ex. après une fusion) déclenche une réinstallation, quelle que soit la date des fichiers.
deps_hash() { cat package.json package-lock.json 2>/dev/null | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(require("crypto").createHash("sha256").update(d).digest("hex")))'; }
DEPS_STAMP="node_modules/.xccm-deps"
if [ ! -d node_modules ] || [ "$(cat "$DEPS_STAMP" 2>/dev/null)" != "$(deps_hash)" ]; then
  echo "  Installation des dépendances (quelques minutes la première fois)…"
  npm ci --no-audit --no-fund --loglevel=error || npm install --no-audit --no-fund --loglevel=error || die "Échec de l'installation des dépendances (voir ci-dessus)."
  deps_hash > "$DEPS_STAMP"
  ok "Dépendances installées"
else
  ok "Dépendances déjà à jour"
fi

# --- 5. Lancement --------------------------------------------------------------------
step "5/5 Lancement"
if [ "$SETUP_ONLY" = 1 ]; then ok "Tout est prêt. Relancez sans --installer-seulement pour démarrer le front."; exit 0; fi

if node -e "fetch('$API_URL/api/auth/me').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null; then
  ok "L'API répond sur $API_URL"
else
  warn "L'API ne répond pas sur $API_URL. Lancez-la dans un autre terminal avec lancer-api.sh (dépôt XCCM2-api)."
  warn "Le front démarre quand même, mais la connexion échouera tant que l'API ne tourne pas."
fi

if [ -z "$WEB_PORT" ]; then
  for p in 3000 3002 3003 3004 3005; do port_free "$p" && WEB_PORT="$p" && break; done
  [ -n "$WEB_PORT" ] || die "Aucun port libre entre 3000 et 3005. Libérez-en un ou utilisez --port N."
  [ "$WEB_PORT" != 3000 ] && warn "Le port 3000 est occupé : le front utilisera le port $WEB_PORT."
else
  port_free "$WEB_PORT" || die "Le port $WEB_PORT est déjà utilisé."
  case "$WEB_PORT" in 3000|3001|3002|3003|3004|3005) ;; *) warn "L'API n'autorise que les ports 3000 à 3005 : la connexion risque d'être refusée (CORS)." ;; esac
fi
# La valeur passée ici prime sur celle de .env.local.
export NEXT_PUBLIC_API_URL="$API_URL"

cat <<EOF

  ${B}Front : http://localhost:$WEB_PORT${N}   (la première ouverture de chaque page prend quelques secondes)

  Comptes de démonstration (mot de passe : ${B}Demo2026!${N})
    enseignant : e2e-prof@xccm.local
    étudiants  : e2e-alice@xccm.local, e2e-bruno@xccm.local, e2e-chloe@xccm.local
  Attention : 5 tentatives de connexion maximum par quart d'heure.

  Ctrl+C pour arrêter le front.

EOF
# Arrêt propre : Ctrl+C arrête le front avec tous ses sous-processus.
DEV_PID=""
kill_tree() { local c; for c in $(pgrep -P "$1" 2>/dev/null); do kill_tree "$c"; done; kill "$1" 2>/dev/null || true; }
cleanup() { trap - EXIT INT TERM; [ -n "$DEV_PID" ] && kill_tree "$DEV_PID"; echo; echo "  Front arrêté."; }
trap cleanup EXIT
trap 'exit 130' INT TERM
npm run dev -- -p "$WEB_PORT" &
DEV_PID=$!
wait "$DEV_PID"
