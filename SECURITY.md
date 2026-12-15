# Security and privacy

Use fixed paths to documents whose **filenames can appear in public logs**. Keep credentials, personal data and confidential material out of filenames, flags, workflow inputs and examples. GitHub Actions can log workflow inputs independently of this program.

## What the check does

- Reads the configured Markdown documents inside one checkout and compares selected strings in memory.
- Reports configured paths, line numbers, item types and aggregate counts. It omits document contents, resolved URLs and exception details.
- Writes only to the two designated GitHub runner files for outputs and the step summary. The CLI writes to standard output and standard error.
- Never executes examples, loads project scripts, downloads links or invokes translation services. It has no runtime dependencies beyond Node.js.

The parser handles a subset of Markdown. It cannot establish that a command is safe, detect all secrets, verify information or certify a translation. Review changes before running commands. A trusted reference and a clean, isolated checkout are important. Avoid running concurrently with processes that can change files, links, runner paths or the checkout.

## Workflow permissions

Give the job read access to repository contents. Disable credential persistence in checkout. Review and pin a trusted revision of the action. Avoid running code from a proposed change with credentials or write permissions. Use disposable runners for untrusted changes. Keep the runner environment and its output files under the runner's control.

## Reporting

For sensitive findings, use GitHub private vulnerability reporting if available. Otherwise request a private channel without posting the details publicly. Use a minimal fictional example and include the revision and the expected and actual results. Never send credentials, production logs, access links or private documents.
