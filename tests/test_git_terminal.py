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
