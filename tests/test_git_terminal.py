"""Tests for the ``/// git-terminal`` block."""
from __future__ import annotations

from textwrap import dedent

import markdown


def render(src):
    md = markdown.Markdown(extensions=["material_joapuiib.extensions.git_terminal"])
    return md.convert(dedent(src))


def test_page_mode():
    html = render("""
    /// git-terminal | Exercici
        id: branques
        repo: ~/bloc2
        files: ~/setup.sh=../setup.sh
    ///
    """)
    assert '<div class="gitsim"' in html
    assert 'data-id="branques"' in html and 'data-repo="~/bloc2"' in html
    assert 'data-files="~/setup.sh=../setup.sh"' in html and 'data-title="Exercici"' in html
    assert "data-mode" not in html and "data-hide-checks" not in html


def test_inline_mode_wraps_the_steps():
    html = render("""
    /// git-terminal
        mode: inline
        repo: ~/ex
        hide_checks: true

    1. Crea el repositori. <i data-check="repo()"></i>
    ///
    """)
    assert 'data-mode="inline"' in html and "data-hide-checks" in html
    start, end = html.index('<div class="gitsim"'), html.rindex("</div>")
    assert start < html.index('data-check="repo()"') < end


def test_check_block_marks_the_step():
    html = render("""
    1. Crea el fitxer.

        /// check | lines('a.txt') >= 3 && !dirty("b")
        ///
    """)
    assert '<i data-check="lines(\'a.txt\') &gt;= 3 &amp;&amp; !dirty(&quot;b&quot;)"></i>' in html
    assert html.index("<li>") < html.index("data-check") < html.index("</li>")


def test_check_block_ignores_content():
    html = render("""
    1. Pas.

        /// check | repo()
        text
        ///
    """)
    assert '<i data-check="repo()"></i>' in html and "text" not in html


def test_error_blocks_in_order_with_markdown():
    html = render("""
    1. Fes un _commit_.

        /// check | commits() >= 1
        ///
        /// error | !tracked('a.txt')
        Afig `a.txt` amb `git add`.
        ///
        /// error | dirty('b.txt')
        Primer paràgraf.

        Segon paràgraf.
        ///
    """)
    first = html.index('data-error="!tracked(\'a.txt\')"')
    second = html.index('data-error="dirty(\'b.txt\')"')
    assert html.index("data-check") < first < second < html.index("</li>")
    assert html.count('class="gs-step__error-msg"') == 2 and html.count('hidden="hidden"') == 2
    assert "<code>a.txt</code>" in html and "<p>Segon paràgraf.</p>" in html


def render_inline(src):
    # Same configuration as properdocs.yml: git-terminal keeps its multi-line form.
    md = markdown.Markdown(
        extensions=["material_joapuiib.extensions.git_terminal", "inline_blocks"],
        extension_configs={"inline_blocks": {"exclude_blocks": ["html", "quiz", "git-terminal"]}},
    )
    return md.convert(dedent(src))


def test_inline_check_and_error_blocks_inside_terminal():
    html = render_inline("""
    /// git-terminal
        mode: inline
        repo: ~/ex

    1. Fes un _commit_.

        ///> check | commits() >= 1

        ///# error | !tracked('a.txt') # Afig `a.txt` amb `git add`.

    2. Crea la branca `dev`.

        ///> check | branch('dev')
    ///
    """)
    assert "///" not in html
    start, end = html.index('<div class="gitsim"'), html.rindex("</div>")
    first_li, second_li = html.index("<li>"), html.index("<li>", html.index("<li>") + 1)
    check = html.index('data-check="commits() &gt;= 1"')
    error = html.index('data-error="!tracked(\'a.txt\')"')
    assert start < first_li < check < error < second_li < html.index('data-check="branch(\'dev\')"') < end
    assert "<code>a.txt</code>" in html and html.count('class="gs-step__error-msg"') == 1
