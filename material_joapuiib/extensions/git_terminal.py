"""``/// git-terminal`` block: Git simulator that runs in the browser.

The simulator (``javascript/gitsim.js``) is a terminal with a Git implementation on top of
isomorphic-git. Each step of the exercise is a list item with an inline marker whose
``data-check`` expression is evaluated against the repository state::

    /// git-terminal | Exercici: Branques
        id: branques
        repo: ~/bloc2_exercici

    1. Crea el repositori. <i data-check="repo()"></i>
    2. Crea la branca `develop`. <i data-check="branch('develop')"></i>
    ///

Block options:

- ``id``: identifier of the progress saved in the browser. Defaults to the page path (page
  mode) or the page path and the position of the block (inline mode).
- ``fs``: identifier of the file system, history and working directory. Defaults to ``id``:
  chained exercises use the same ``fs`` to keep working on the same repository.
  ``~/.gitconfig`` is shared by every terminal of the site.
- ``repo``: directory where the steps are checked (``~/name``).
- ``repos``: other repositories the checks use, as ``name=path;name=path``.
- ``files``: files copied to the home directory, as ``~/dest=url;~/dest=url``.
- ``mode``: ``page`` (default) shows a card and a terminal panel fixed at the bottom of the
  window, and checks every step of the page. ``inline`` shows the terminal inside the block
  and only checks the steps inside the block.
- ``hide_checks``: evaluate the steps without showing the result (exams).

Steps can also be marked with the ``/// check`` and ``/// error`` blocks, nested in the list
item. ``check`` takes the expression as its argument and has no content. Each ``error`` takes
a condition as its argument and a markdown message as its content: while the step is the
current one, the first error whose condition holds marks it as failed and shows its message::

    1. Fes un _commit_ que només incloga `musica.txt`.

        /// check | commitOnly('HEAD', 'musica.txt')
        ///

        /// error | !tracked('musica.txt')
        Has fet el _commit_ sense afegir `musica.txt`.
        ///

Each block needs a blank line before it: otherwise the first one is read as part of the step
text and, inside a ``/// git-terminal`` block, the next ones end up outside the step.
With the ``inline_blocks`` extension, each block fits in one line::

    1. Fes un _commit_ que només incloga `musica.txt`.

        ///> check | commitOnly('HEAD', 'musica.txt')

        ///# error | !tracked('musica.txt') # Has fet el _commit_ sense afegir `musica.txt`.

The theme loads ``javascript/gitsim-loader.js`` on every page; it downloads the simulator only
when the page contains a ``/// git-terminal`` block.
"""
from __future__ import annotations

import xml.etree.ElementTree as etree

from pymdownx.blocks import BlocksExtension
from pymdownx.blocks.block import Block, type_boolean, type_string, type_string_in

OPTIONS = {
    "id": ["", type_string],
    "repo": ["", type_string],
    "repos": ["", type_string],
    "files": ["", type_string],
    "hide_checks": [False, type_boolean],
}


def gitsim_element(parent: etree.Element, options: dict, title: str = "", mode: str = "page") -> etree.Element:
    """Append the ``div.gitsim`` anchor that ``gitsim.js`` turns into a simulator."""
    anchor = etree.SubElement(parent, "div", {"class": "gitsim"})
    if mode == "inline":
        anchor.set("data-mode", "inline")
    for name in ("id", "fs", "repo", "repos", "files"):
        if options.get(name):
            anchor.set(f"data-{name}", options[name])
    if title:
        anchor.set("data-title", title)
    if options.get("hide_checks"):
        anchor.set("data-hide-checks", "")
    return anchor


class GitTerminalBlock(Block):
    NAME = "git-terminal"
    ARGUMENT = None
    OPTIONS = {**OPTIONS, "fs": ["", type_string], "mode": ["page", type_string_in(["page", "inline"])]}

    def on_create(self, parent: etree.Element) -> etree.Element:
        return gitsim_element(parent, self.options, self.argument or "", self.options["mode"])


class CheckBlock(Block):
    """Marks the list item that contains it as a step checked with the argument."""

    NAME = "check"
    ARGUMENT = True

    def on_markdown(self) -> str:
        return "raw"

    def on_create(self, parent: etree.Element) -> etree.Element:
        return etree.SubElement(parent, "i", {"data-check": self.argument})

    def on_end(self, block: etree.Element) -> None:
        # The expression is the argument: any content is ignored.
        block.text = None


class ErrorBlock(Block):
    """Message shown when the step is the current one and the argument holds."""

    NAME = "error"
    ARGUMENT = True

    def on_create(self, parent: etree.Element) -> etree.Element:
        return etree.SubElement(parent, "div", {"class": "gs-step__error-msg", "data-error": self.argument, "hidden": "hidden"})


class GitTerminalExtension(BlocksExtension):
    def extendMarkdownBlocks(self, md, block_mgr):  # noqa: N802 (markdown API)
        block_mgr.register(GitTerminalBlock, self.getConfigs())
        block_mgr.register(CheckBlock, {})
        block_mgr.register(ErrorBlock, {})


def makeExtension(*args, **kwargs):  # noqa: N802 (markdown API)
    return GitTerminalExtension(*args, **kwargs)
