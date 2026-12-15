import { appendFileSync, lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'
import { audit, describe, explain } from './lib/audit.mjs'
import { AuditError } from './lib/markdown.mjs'
import { defaults } from './lib/compare.mjs'

const env=process.env
function annotate(file,line,message) {
  // The paths have a strict character allowlist. All messages come from the
  // program. Raw Markdown, link destinations and thrown exceptions stay private.
  const location=file ? `file=${file},line=${line},` : ''
  console.log(`::error ${location}title=Trazo Docs Parity::${message}`)
}

function runnerFile(requested,root) {
  if (!requested || !isAbsolute(requested)) throw new AuditError('runner')
  const stat=lstatSync(requested)
  const resolved=realpathSync.native(requested)
  const rel=relative(root,resolved)
  if (!stat.isFile() || stat.nlink!==1 || !(isAbsolute(rel) || rel.startsWith('..'+sep))) {
    throw new AuditError('runner')
  }
  return resolved
}

function run() {
  if (env.GITHUB_ACTIONS!=='true' || !env.GITHUB_WORKSPACE) throw new AuditError('runner')
  const root=realpathSync.native(env.GITHUB_WORKSPACE)
  const out=runnerFile(env.GITHUB_OUTPUT,root)
  const summary=runnerFile(env.GITHUB_STEP_SUMMARY,root)
  if (summary===out) throw new AuditError('runner')
  const source=(env.INPUT_SOURCE ?? 'README.md').trim()
  const translations=(env.INPUT_TRANSLATIONS ?? 'README.es.md').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  const options={blocks:env.INPUT_BLOCKS ?? defaults.blocks, inline:env.INPUT_INLINE ?? defaults.inline, links:env.INPUT_LINKS ?? defaults.links}
  const report=audit(root,source,translations,options)
  const table=['## Trazo Docs Parity','',`Reference · \`${source}\``,'',
    '| Translation | Code lines | Inline items | Links | Differences |',
    '| --- | ---: | ---: | ---: | ---: |']
  let shown=0
  for (const {file,counts,differences} of report.results) {
    table.push(`| \`${file}\` | ${counts.block} | ${counts.inline} | ${counts.link} | ${differences.length} |`)
    for (const d of differences) {
      if (shown>=10) break
      annotate(file,d.line,describe(d,source))
      shown++
    }
  }
  table.push('',`Compared ${translations.length} translation(s). Found ${report.total} difference(s).`)
  if (shown<report.total) table.push('Only the first 10 locations are annotated. Run the CLI with `--json` for all locations.')
  table.push('Only configured paths and counts appear here. Review the documents locally.','')
  appendFileSync(summary,table.join('\n'))
  appendFileSync(out,`checked=${translations.length}\ndifferences=${report.total}\n`)
  console.log(`Trazo Docs Parity | ${translations.length} translation(s) | ${report.total} difference(s)`)
  process.exitCode=report.total ? 1 : 0
}
try { run() }
catch(error) {
  const problem=explain(error)
  annotate(problem.file,problem.line,problem.message)
  process.exitCode=2
}
