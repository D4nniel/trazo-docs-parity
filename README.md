# Trazo Docs Parity

[English](README.md) · [Español](README.es.md) · [MIT](LICENSE) · [Security](SECURITY.md)

Catch an outdated install command before it reaches readers in another language. Check a reference Markdown file against up to 24 translations. Run the same checks locally and in GitHub Actions. The tool uses Node.js 24 with no packages, API keys or network requests.

<!-- check: demo -->
## Try it in a minute

Run each command separately from this folder. The first comparison intentionally fails. Its three findings are a command on line 8, an inline instruction and a link on line 12. The second uses the corrected Spanish guide.

~~~sh
node cli.mjs examples/README.md examples/outdated.md
node cli.mjs examples/README.md examples/README.es.md
node --test
~~~

The [original](examples/README.md), [stale translation](examples/outdated.md) and [corrected translation](examples/README.es.md) use fictional commands. You only need to run the checks above.

<!-- check: use -->
## Check your project

From your repository root, run the CLI with paths relative to that root. Adjust the path to `cli.mjs` if the tool lives elsewhere. Use your own translation filenames. The second example assumes you have a Portuguese translation.

~~~sh
node cli.mjs README.md README.es.md
node cli.mjs README.md README.es.md README.pt-BR.md --links=all --json
~~~

Exit codes are `0` for agreement, `1` for differences and `2` if the check could not finish. A missing item points near where to insert it. The report gives the line in the source when available. JSON includes all locations and omits file contents.

<!-- check: ci -->
## Run on GitHub

For a local action, copy `action.yml`, `action.mjs` and the `lib` directory from a reviewed copy into `.github/actions/trazo-docs-parity/`. Save this workflow in `.github/workflows/docs.yml`. Review changes to the action itself. Keep this job free of secrets. For a remote action, use the full commit hash of a trusted published revision.

~~~yaml
name: Check translated guides
on: [push, pull_request]
permissions:
  contents: read
jobs:
  docs:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: ./.github/actions/trazo-docs-parity
        with:
          source: README.md
          translations: README.es.md
          blocks: shell
          inline: commands
          links: local
~~~

List several translation files one per line under `translations: |`. The action reports `checked` and `differences`, adds a table to the job summary and annotates up to ten findings. Any difference fails the step. No issue or comment is posted.

<!-- check: controls -->
## Choose what should match

| Input | Default | Other modes |
| --- | --- | --- |
| `blocks` | `shell` checks labeled shell fences. It ignores simple unquoted comments in common Unix shells. | `all` checks nonblank lines and language tags in all fences, including comments. `off` skips blocks. |
| `inline` | `commands` recognizes common tools, flags, scripts and relative commands in single-line code spans. | `all` checks other inline code too. `off` skips spans. |
| `links` | `local` compares relative destinations, including images, accounting for nested guides and reciprocal language links. | `all` includes external destinations and compares language links strictly. `off` skips links. |

Use the same options on the CLI with `--blocks`, `--inline` or `--links` followed by an equals sign and a mode. Optional markers such as `<!-- check: setup -->` on their own line let you move sections while checking each independently. Use each marker once in each file. Without markers the check follows the order of each item type throughout the document.

## Limits

Use simple relative paths with letters A–Z, digits, dots, underscores, forward slashes and hyphens. Avoid hidden folders, reserved device names, spaces, symlinks and hard links. Files must be UTF-8 Markdown with a `.md` extension. The limits per document are 512 KiB, 16,000 lines, 8,192 characters per line and 1,200 extracted items. A source with no selected items stops the check.

The parser covers ordinary inline Markdown links and top-level code fences. It skips local heading fragments, reference-style links and HTML links. It does not open destinations. It treats shell examples as text, including output in console fences. Check multiline syntax, localized output, summaries and prose manually. A difference means the selected items need review. For a guide intentionally shorter than its reference, compare the equivalent sections in separate files.
