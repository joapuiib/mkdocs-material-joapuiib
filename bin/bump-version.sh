#!/usr/bin/env bash
# Bump the project version, commit, and tag it.
#
# Usage: bin/bump-version.sh [major|minor|patch] [-p|--push] [-r|--release] [-f|--force] [-n|--new-commit]
#                            [--writer claude|opencode] [--prompt TEXT] [--dry]
#        bin/bump-version.sh release [VERSION] [--writer claude|opencode] [--prompt TEXT] [--dry]
#
# After pushing, it offers to create a GitHub release whose notes are written
# by an AI CLI from the commits since the previous tag: Claude Code
# (`claude -p`, the default) or OpenCode (`opencode run`). Pick one with
# --writer claude|opencode. The notes are shown for review before publishing.
# Pass -r/--release to skip the "create release?" question. Pass --prompt TEXT
# to give the writer extra instructions for the notes (e.g. what to emphasise
# or how to word a change). Without it, the release questions also offer
# [p]rompt to type them.
#
# --dry shows the plan and, after asking (or directly with -r), previews the
# release notes the writer would produce for HEAD, without changing or
# publishing anything. `release [VERSION] --dry` previews the notes for an
# existing tag. Requires the selected writer's CLI and `gh`.
#
# `release [VERSION]` skips the bump and only writes the release for an
# existing tag (default: the current version). If the release already exists,
# its notes are replaced after review.
#
# By default, if HEAD has no tag pointing at it, the version bump is folded
# into HEAD via `git commit --amend`. Pass -n/--new-commit to always create a
# separate commit instead. If HEAD already has a tag, a new commit is always
# created (amending a tagged commit would orphan the tag).

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION_FILE="$REPO_ROOT/material_joapuiib/__init__.py"
REPO_URL="https://github.com/joapuiib/mkdocs-material-joapuiib"
DOCS_URL="https://joapuiib.github.io/mkdocs-material-joapuiib"

# ---------------------------------------------------------------------------
# UI helpers
# ---------------------------------------------------------------------------
if [ -t 1 ]; then
    BOLD=$'\e[1m' DIM=$'\e[2m' RED=$'\e[1;31m' GREEN=$'\e[1;32m'
    YELLOW=$'\e[1;33m' BLUE=$'\e[1;34m' RESET=$'\e[0m'
else
    BOLD="" DIM="" RED="" GREEN="" YELLOW="" BLUE="" RESET=""
fi

info() { echo "${BLUE}[bump]${RESET} $*"; }
ok()   { echo "${GREEN}✔${RESET} $*"; }
skip() { echo "${YELLOW}-${RESET} $*"; }
hint() { echo "  ${DIM}$*${RESET}"; }
err()  { echo "${RED}[bump] ERROR:${RESET} $*" >&2; }
die()  { err "$*"; exit 1; }

# Full-width banner so each step's output is easy to spot when scrolling.
banner() {
    local text=" $1 " cols line
    cols="$(tput cols 2>/dev/null || echo 80)"
    [ "$cols" -gt 80 ] && cols=80
    printf -v line '%*s' $(( cols - ${#text} - 4 )) ''
    echo
    echo "${BLUE}━━━${BOLD}${text}${RESET}${BLUE}${line// /━}${RESET}"
}

# Aligned "label  value" row, used by the plan and the summary.
row() { printf "  ${DIM}%-9s${RESET} %s\n" "$1" "$2"; }

# confirm <question>: true if the user answers yes.
confirm() {
    local reply
    read -r -p "${BOLD}?${RESET} $1 ${DIM}[y/N]${RESET} " reply
    [[ "$reply" =~ ^[yY]([eE][sS])?$ ]]
}

# confirm_prompt <question>: like confirm, but when no --prompt was given it
# also offers [p]rompt, which asks for extra instructions for the writer and
# stores them in EXTRA_PROMPT before answering yes.
confirm_prompt() {
    [[ -z "$EXTRA_PROMPT" ]] || { confirm "$1"; return; }
    local reply
    read -r -p "${BOLD}?${RESET} $1 ${DIM}[y]es/[p]rompt/[N]o${RESET} " reply
    case "$reply" in
        [yY]|[yY][eE][sS]) return 0 ;;
        [pP]|[pP][rR][oO][mM][pP][tT])
            read -r -p "${BOLD}?${RESET} Instructions for the writer: " EXTRA_PROMPT
            ;;
        *) return 1 ;;
    esac
}

# spin <pid> <message>: shows a spinner until <pid> exits, returns its status.
spin() {
    local pid="$1" msg="$2" frames='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏' i=0
    if [ ! -t 1 ]; then
        info "$msg"
    else
        while kill -0 "$pid" 2>/dev/null; do
            printf '\r%s %s' "${BLUE}${frames:i++%${#frames}:1}${RESET}" "$msg"
            sleep 0.1
        done
        printf '\r\e[K'
    fi
    wait "$pid"
}

# run_quiet <message> <command...>: runs the command with its output hidden
# behind a spinner, showing the captured output only if it fails.
run_quiet() {
    local msg="$1" out pid status=0
    shift
    out="$(mktemp)"
    "$@" >"$out" 2>&1 &
    pid=$!
    spin "$pid" "$msg" || status=$?
    if [ "$status" -ne 0 ]; then
        sed 's/^/  /' "$out" >&2
        rm -f "$out"
        return "$status"
    fi
    rm -f "$out"
}

# render_md <file>: prints Markdown with terminal styling. Uses glow when
# installed; otherwise styles headings, bullets, bold, italics, inline code,
# links and fenced code blocks, and wraps lines to the terminal width with
# list items indented and their continuation lines aligned under the text.
# Plain text when not on a terminal.
render_md() {
    if [ ! -t 1 ]; then
        cat "$1"
    elif command -v glow >/dev/null; then
        glow "$1"
    else
        MD_WIDTH="$(tput cols 2>/dev/null || echo 80)" perl -CSD -Mutf8 -lpe '
            # Visible length, without escape codes.
            sub vlen { my $s = shift; $s =~ s/\e\[[\d;]*m//g; length $s }
            # Wraps at spaces, indenting continuation lines by $ind columns.
            sub wrap {
                my ($line, $ind) = @_;
                my @words = split / /, $line, -1;
                my $out = shift @words;
                my $len = vlen($out);
                for my $word (@words) {
                    my $l = vlen($word);
                    if ($len + 1 + $l > $ENV{MD_WIDTH} && $len > $ind) {
                        $out .= "\n" . (" " x $ind) . $word;
                        $len = $ind + $l;
                    } else {
                        $out .= " $word";
                        $len += 1 + $l;
                    }
                }
                $out;
            }
            s/\r$//;
            # Code blocks inside list items follow the items indentation.
            s/^(\s+)/  $1/ if $fence || /^\s+```/;
            if (/^\s*```/) { $fence = !$fence; $_ = "\e[2m$_\e[0m"; next }
            if ($fence)    { $_ = "\e[36m$_\e[0m"; next }
            # Set inline code aside so its content is not styled.
            my @code;
            s/`([^`]+)`/push @code, $1; "\0$#code\0"/ge;
            s/\[([^\]]+)\]\(([^)]+)\)/\e[4m$1\e[24m \e[2m($2)\e[22m/g;
            s/\*\*([^*]+)\*\*/\e[1m$1\e[22m/g;
            s/(?<![*\w])\*([^*\s][^*]*)\*(?!\*)/\e[3m$1\e[23m/g;
            s/^#{1,6}\s+(.*)/\e[1;34m$1\e[0m/;
            my $indent = 0;
            if (s/^(\s*)[-*+]\s+/  $1\e[34m•\e[39m /) { $indent = length($1) + 4 }
            s/\0(\d+)\0/\e[36m$code[$1]\e[39m/g;
            $_ = wrap($_, $indent);
        ' "$1"
    fi
}

# Step results, shown in the final summary: "mark|label|detail".
RESULTS=()
record() { RESULTS+=("$1|$2|$3"); }

summary() {
    [ ${#RESULTS[@]} -gt 0 ] || return 0
    banner "Summary"
    local r mark label detail
    for r in "${RESULTS[@]}"; do
        IFS='|' read -r mark label detail <<< "$r"
        printf "  %s %-9s %s\n" "$mark" "$label" "$detail"
    done
}

usage() {
    cat <<USAGE
Usage: $(basename "$0") <major|minor|patch> [options]
       $(basename "$0") release [VERSION]

Bump the version in material_joapuiib/__init__.py, commit, tag, push and
publish a GitHub release with notes written by an AI CLI (Claude or OpenCode).

Commands:
  major|minor|patch   Part of the version to bump
  release [VERSION]   Only write the GitHub release for an existing tag
                      (default: the current version)

Options:
  -p, --push          Push without asking
  -r, --release       Create the GitHub release without asking
  -f, --force         Skip the confirmation before bumping
  -n, --new-commit    Always create a separate commit instead of amending HEAD
      --writer NAME   CLI that writes the release notes: claude (default) or
                      opencode
      --prompt TEXT   Extra instructions for the writer when writing the notes
      --dry           Show the plan and preview the release notes, without changes
  -h, --help          Show this help
USAGE
}

usage_error() { err "$1"; echo >&2; usage >&2; exit 1; }

# ---------------------------------------------------------------------------
# Arguments
# ---------------------------------------------------------------------------
BUMP=""
PUSH=""
RELEASE=""
FORCE=""
DRY=""
NEW_COMMIT=""
RELEASE_ONLY=""
RELEASE_VERSION=""
EXTRA_PROMPT=""
WRITER="claude"

while [ $# -gt 0 ]; do
    arg="$1"
    case "$arg" in
        major|minor|patch) BUMP="$arg" ;;
        release)           RELEASE_ONLY="yes" ;;
        v[0-9]*.*.*|[0-9]*.*.*)
            [[ -n "$RELEASE_ONLY" ]] || usage_error "A version is only accepted after 'release'."
            RELEASE_VERSION="${arg#v}"
            ;;
        -p|--push)       PUSH="yes" ;;
        -r|--release)    RELEASE="yes" ;;
        -f|--force)      FORCE="yes" ;;
        -n|--new-commit) NEW_COMMIT="yes" ;;
        --prompt)
            [ $# -ge 2 ] && [ -n "$2" ] || usage_error "--prompt needs a text."
            EXTRA_PROMPT="$2"
            shift
            ;;
        --prompt=*)      EXTRA_PROMPT="${arg#--prompt=}" ;;
        --writer)
            [ $# -ge 2 ] && [ -n "$2" ] || usage_error "--writer needs 'claude' or 'opencode'."
            WRITER="$2"
            case "$WRITER" in
                claude|opencode) ;;
                *) usage_error "--writer must be 'claude' or 'opencode'." ;;
            esac
            shift
            ;;
        --writer=*)
            WRITER="${arg#--writer=}"
            case "$WRITER" in
                claude|opencode) ;;
                *) usage_error "--writer must be 'claude' or 'opencode'." ;;
            esac
            ;;
        --dry)           DRY="yes" ;;
        -h|--help)       usage; exit 0 ;;
        *)               usage_error "Unknown argument '$arg'." ;;
    esac
    shift
done

cd "$REPO_ROOT"

if [[ "$WRITER" == "opencode" ]]; then
    WRITER_NAME="OpenCode"
else
    WRITER_NAME="Claude"
fi

current_version() { grep -oP "(?<=__version__ = ')[^']+" "$VERSION_FILE"; }

# ---------------------------------------------------------------------------
# GitHub release
# ---------------------------------------------------------------------------
create_release() {
    local missing=() need
    command -v "$WRITER" >/dev/null || missing+=("$WRITER")
    [[ -n "$DRY" ]] || command -v gh >/dev/null || missing+=("gh")
    if [ ${#missing[@]} -gt 0 ]; then
        if [ ${#missing[@]} -eq 1 ]; then
            need="the '${missing[0]}' CLI"
        else
            need="the '${missing[0]}' and '${missing[1]}' CLIs"
        fi
        skip "Skipped release: $need is required."
        record "${YELLOW}-${RESET}" "Release" "skipped ($need missing)"
        return
    fi

    local exists=""
    if [[ -z "$DRY" ]] && gh release view "$TAG" >/dev/null 2>&1; then
        exists="yes"
        if ! confirm_prompt "GitHub release $TAG already exists. Write new notes for it?"; then
            skip "Kept the existing release $TAG."
            record "${YELLOW}-${RESET}" "Release" "kept existing $TAG"
            return
        fi
    fi

    # In a dry bump the tag does not exist yet, so the notes cover HEAD.
    local ref="$TAG" prev_tag range notes_file highlights_file err_file payload_file prompt
    if [[ -n "$DRY" && -z "$RELEASE_ONLY" ]]; then
        ref="HEAD"
        prev_tag="$PREV_TAG"
    else
        prev_tag="$(git describe --tags --abbrev=0 "$TAG^" 2>/dev/null || true)"
    fi
    range="${prev_tag:+$prev_tag..}$ref"
    notes_file="$(mktemp --suffix=.md)"
    highlights_file="$(mktemp --suffix=.md)"
    err_file="$(mktemp)"

    prompt="Write the highlights of the GitHub release notes for $TAG of mkdocs-material-joapuiib, \
a custom MkDocs Material theme (plugins, Markdown extensions and styles) for course notes written in Valencian. \
The commits${prev_tag:+ since $prev_tag}, the changed files and the diff of the documentation are provided as input. \
Output only a Markdown bullet list, with no preamble, no title and no headings. \
Write one bullet per user-facing change, merging related commits: start it with a short bold summary, \
then ' — ' and one or two sentences on what changed for the theme's users. \
Put options, admonition types, CSS classes and file names in backticks. \
When a change is documented, end its bullet with a link like [Admonitions docs]($DOCS_URL/features/admonitions/), \
where docs/<path>.md is published at $DOCS_URL/<path>/. \
Leave out internal changes (tests, refactors, CI, version bumps). Write in English."
    if [[ -n "$EXTRA_PROMPT" ]]; then
        prompt="$prompt

Additional instructions from the maintainer, which take precedence over the ones above:
$EXTRA_PROMPT"
    fi

    payload_file="$(mktemp)"
    {
        echo "Commits:"
        git log --no-merges --format='- %s%n%b' "$range"
        echo "Changed files:"
        if [[ -n "$prev_tag" ]]; then
            git diff --stat "$prev_tag" "$ref"
            echo "Documentation diff:"
            git diff "$prev_tag" "$ref" -- docs README.md
        fi
    } > "$payload_file"

    if [[ "$WRITER" == "opencode" ]]; then
        opencode run --archived --agent plan --file "$payload_file" "$prompt" \
            > "$highlights_file" 2> "$err_file" &
    else
        claude -p "$prompt" --tools "" < "$payload_file" \
            > "$highlights_file" 2> "$err_file" &
    fi
    spin $! "Writing release notes for $TAG${prev_tag:+ (since $prev_tag)} with $WRITER_NAME..." || true
    rm -f "$payload_file"

    if [[ ! -s "$highlights_file" ]]; then
        err "Could not generate release notes."
        [[ -s "$err_file" ]] && sed 's/^/  /' "$err_file" >&2
        hint "Run 'gh release create $TAG --generate-notes' instead."
        record "${RED}✘${RESET}" "Release" "notes generation failed"
        rm -f "$notes_file" "$highlights_file" "$err_file"
        return
    fi
    ok "Release notes written."

    {
        echo "## Highlights"
        echo
        cat "$highlights_file"
        if [[ -n "$prev_tag" ]]; then
            echo
            echo "**Full Changelog**: $REPO_URL/compare/$prev_tag...$TAG"
        fi
    } > "$notes_file"
    rm -f "$highlights_file" "$err_file"

    if [[ -n "$DRY" ]]; then
        banner "Release notes $TAG (preview)"
        render_md "$notes_file"
        echo
        skip "Dry run: release notes not published."
        rm -f "$notes_file"
        return
    fi

    local question reply
    if [[ -n "$exists" ]]; then
        question="Replace the notes of GitHub release $TAG with these?"
    else
        question="Publish GitHub release $TAG with these notes?"
    fi

    while true; do
        banner "Release notes $TAG"
        render_md "$notes_file"
        echo
        read -r -p "${BOLD}?${RESET} $question ${DIM}[y]es/[e]dit/[N]o${RESET} " reply
        case "$reply" in
            [yY]|[yY][eE][sS])
                if [[ -n "$exists" ]]; then
                    gh release edit "$TAG" --notes-file "$notes_file" >/dev/null
                    ok "Updated the notes of release $TAG."
                    record "${GREEN}✔${RESET}" "Release" "notes updated: $REPO_URL/releases/tag/$TAG"
                else
                    gh release create "$TAG" --verify-tag --title "$TAG" --notes-file "$notes_file" >/dev/null
                    ok "Published release $TAG."
                    record "${GREEN}✔${RESET}" "Release" "$REPO_URL/releases/tag/$TAG"
                fi
                hint "$REPO_URL/releases/tag/$TAG"
                break
                ;;
            [eE]|[eE][dD][iI][tT])
                "${EDITOR:-vi}" "$notes_file"
                ;;
            *)
                skip "Skipped release."
                hint "Run '$(basename "$0") release ${TAG#v}' when ready."
                record "${YELLOW}-${RESET}" "Release" "skipped"
                break
                ;;
        esac
    done
    rm -f "$notes_file"
}

# ---------------------------------------------------------------------------
# release [VERSION]
# ---------------------------------------------------------------------------
if [[ -n "$RELEASE_ONLY" ]]; then
    [[ -z "$BUMP" ]] || usage_error "'release' can't be combined with '$BUMP'."
    RELEASE_VERSION="${RELEASE_VERSION:-$(current_version)}"
    TAG="v$RELEASE_VERSION"
    git rev-parse -q --verify "refs/tags/$TAG" >/dev/null || die "Tag $TAG does not exist."
    banner "Release $TAG"
    row "Writer" "$WRITER_NAME"
    [[ -z "$EXTRA_PROMPT" ]] || row "Prompt" "$EXTRA_PROMPT"
    create_release
    summary
    exit 0
fi

# ---------------------------------------------------------------------------
# Bump
# ---------------------------------------------------------------------------
[[ -n "$BUMP" ]] || usage_error "Missing the part to bump (major, minor or patch)."

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[[ "$BRANCH" == "main" ]] || die "Must be on 'main' branch (currently on '$BRANCH')."
[[ -z "$(git status --porcelain)" ]] || die "Working tree not clean. Commit or stash changes first."

CURRENT_VERSION="$(current_version || true)"
[[ -n "$CURRENT_VERSION" ]] || die "Could not find __version__ in $VERSION_FILE."

IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT_VERSION"
case "$BUMP" in
    major) MAJOR=$((MAJOR + 1)); MINOR=0; PATCH=0 ;;
    minor) MINOR=$((MINOR + 1)); PATCH=0 ;;
    patch) PATCH=$((PATCH + 1)) ;;
esac

NEW_VERSION="$MAJOR.$MINOR.$PATCH"
TAG="v$NEW_VERSION"

! git rev-parse "$TAG" >/dev/null 2>&1 || die "Tag $TAG already exists."

if [[ -n "$NEW_COMMIT" ]] || [[ -n "$(git tag --points-at HEAD)" ]]; then
    MODE="new"
else
    MODE="amend"
fi

PREV_TAG="$(git describe --tags --abbrev=0 2>/dev/null || true)"

banner "Bump $BUMP"
row "Version" "$CURRENT_VERSION → ${BOLD}$NEW_VERSION${RESET}"
row "Tag" "$TAG"
if [[ "$MODE" == "amend" ]]; then
    row "Commit" "amend $(git log -1 --format='%h %s')"
else
    row "Commit" "new: chore: bump version to $NEW_VERSION"
fi
[[ -z "$EXTRA_PROMPT" ]] || row "Prompt" "$EXTRA_PROMPT"
if [[ -n "$PREV_TAG" ]]; then
    echo
    echo "  ${DIM}Commits since $PREV_TAG:${RESET}"
    git log --no-merges --format="    %C(yellow)%h%C(reset) %s" --color="$([ -t 1 ] && echo always || echo never)" "$PREV_TAG..HEAD"
fi
echo

if [[ -n "$DRY" ]]; then
    if [[ -z "$RELEASE" ]]; then
        confirm_prompt "Preview the release notes written by $WRITER_NAME?" && RELEASE="yes"
    fi
    [[ -z "$RELEASE" ]] || create_release
    skip "Dry run: no changes made."
    exit 0
fi

if [[ -z "$FORCE" ]] && ! confirm "Proceed with bump, commit and tag?"; then
    skip "Aborted."
    exit 1
fi

trap summary EXIT

sed -i "s/__version__ = '$CURRENT_VERSION'/__version__ = '$NEW_VERSION'/" "$VERSION_FILE"
git add "$VERSION_FILE"
if [[ "$MODE" == "amend" ]]; then
    ORIG_MSG="$(git log -1 --pretty=%B)"
    git commit --quiet --amend -m "$ORIG_MSG

Bump version to $NEW_VERSION."
else
    git commit --quiet -m "chore: bump version to $NEW_VERSION"
fi
ok "Bumped version to $NEW_VERSION ($MODE commit $(git rev-parse --short HEAD))."
record "${GREEN}✔${RESET}" "Commit" "$CURRENT_VERSION → $NEW_VERSION ($MODE, $(git rev-parse --short HEAD))"

git tag -a "$TAG" -m "$TAG"
ok "Created tag $TAG."
record "${GREEN}✔${RESET}" "Tag" "$TAG"

# ---------------------------------------------------------------------------
# Push
# ---------------------------------------------------------------------------
banner "Push"
if [[ -z "$PUSH" ]]; then
    confirm "Push main and $TAG to origin?" && PUSH="yes" || PUSH="no"
fi

if [[ "$MODE" == "amend" ]]; then
    PUSH_MAIN=(git push --force-with-lease origin main)
else
    PUSH_MAIN=(git push origin main)
fi

if [[ "$PUSH" == "yes" ]]; then
    run_quiet "Pushing main..." "${PUSH_MAIN[@]}" || die "Could not push main to origin."
    run_quiet "Pushing $TAG..." git push origin "$TAG" || die "Could not push $TAG to origin."
    ok "Pushed main and $TAG."
    record "${GREEN}✔${RESET}" "Push" "main and $TAG"
else
    skip "Skipped push."
    hint "Run '${PUSH_MAIN[*]} && git push origin $TAG' when ready."
    record "${YELLOW}-${RESET}" "Push" "skipped"
    exit 0
fi

# ---------------------------------------------------------------------------
# Release
# ---------------------------------------------------------------------------
banner "Release"
row "Writer" "$WRITER_NAME"
if [[ -z "$RELEASE" ]]; then
    confirm_prompt "Create GitHub release with notes written by $WRITER_NAME?" && RELEASE="yes"
fi

if [[ -n "$RELEASE" ]]; then
    create_release
else
    skip "Skipped release."
    hint "Run '$(basename "$0") release $NEW_VERSION' when ready."
    record "${YELLOW}-${RESET}" "Release" "skipped"
fi
