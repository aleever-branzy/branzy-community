#!/usr/bin/env bash
# Поиск секретов в репозитории без внешних зависимостей. Запускать перед публикацией и в CI.
#   scripts/scan_secrets.sh             — отслеживаемые git файлы (рабочее дерево)
#   scripts/scan_secrets.sh --history   — ещё и вся история git (долго на большом репозитории)
# Код возврата 1, если найдено подозрительное. Известные безопасные находки — scripts/secrets-allowlist.txt
# (по одной подстроке пути или значения на строку; комментарии с #).
set -u
cd "$(dirname "$0")/.."

HISTORY=0; [ "${1:-}" = "--history" ] && HISTORY=1
ALLOW=scripts/secrets-allowlist.txt

PATTERNS='AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|sk-(proj-|live-)?[A-Za-z0-9_-]{32,}|sk_live_[A-Za-z0-9]{16,}|xox[abprs]-[A-Za-z0-9-]{10,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|tvly-[A-Za-z0-9_-]{20,}|pdl_(live|sdbx)_[A-Za-z0-9_]{20,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{33,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|br-[0-9a-f]{40,}'
ASSIGN='(password|passwd|secret|api[_-]?key|token|private[_-]?key)[A-Za-z0-9_]*["'"'"' ]*[:=]["'"'"' ]*["'"'"'][A-Za-z0-9_/+@|!#%^&*.=-]{12,}["'"'"']'
BADFILES='(^|/)(\.env(\..+)?|.*\.(pem|key|p8|p12|pfx|jks|keystore|mobileprovision)|id_rsa|id_ed25519|.*serviceAccount.*\.json|.*firebase-adminsdk.*\.json|credentials\.json)$'

OUT="$(mktemp)"; trap 'rm -f "$OUT"' EXIT
filter() { # читает находки со stdin, убирает разрешённые, печатает и копит в $OUT
  if [ -f "$ALLOW" ]; then grep -vFf <(grep -vE '^(#|$)' "$ALLOW") || true; else cat; fi | tee -a "$OUT" | sed 's/^/  /'
}

echo "== Файлы, которых не должно быть в репозитории =="
git ls-files | grep -E "$BADFILES" | grep -v '\.example$' | filter

echo "== Ключи и токены по шаблонам (рабочее дерево) =="
git ls-files -z | xargs -0 grep -InE "$PATTERNS" 2>/dev/null \
  | grep -vE 'package-lock\.json|node_modules|\.lock:' | cut -c1-160 | filter

echo "== Присваивания вида password = \"…\" =="
git ls-files -z -- '*.py' '*.js' '*.jsx' '*.ts' '*.tsx' '*.mjs' '*.sh' '*.yml' '*.yaml' '*.json' '*.txt' \
  | xargs -0 grep -InEi "$ASSIGN" 2>/dev/null \
  | grep -vE 'package-lock|node_modules|/locales/|/i18n/|/tests?/|\.example|os\.environ|getenv|process\.env|\$\{' | cut -c1-160 | filter

if [ "$HISTORY" = 1 ]; then
  echo "== История git: ключи по шаблонам (значения обрезаны) =="
  git log --all -p --no-color -U0 -- . ':!*package-lock.json' ':!*.lock' 2>/dev/null \
    | grep -aE '^\+' | grep -aoE "$PATTERNS" | sort -u | sed -E 's/^(.{10}).*/\1…  (в истории)/' | filter
fi

total=$(wc -l < "$OUT" | tr -d ' ')
echo
if [ "$total" -gt 0 ]; then echo "Найдено подозрительного: $total. Исправьте или внесите в $ALLOW с объяснением."; exit 1; fi
echo "Чисто."
