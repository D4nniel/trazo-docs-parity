#!/usr/bin/env node
import { audit, describe, explain } from './lib/audit.mjs'
import { AuditError } from './lib/markdown.mjs'

const argv=process.argv.slice(2)
const json=argv.includes('--json')
const help=`node cli.mjs SOURCE.md TRANSLATION.md [MORE.md ...] [options]
  --blocks=shell|all|off     Fenced examples (default shell)
  --inline=commands|all|off  Inline code (default commands)
  --links=local|all|off      Markdown destinations (default local)
  --json                     Structured result with locations and counts
  --help                     Show these instructions
Use 1-24 translations and paths relative to the working directory.
Exit 0 for agreement, 1 for differences, 2 for an incomplete check.`

function run() {
  if (argv.length===1 && argv[0]==='--help') return console.log(help)
  const files=[], options={}
  for (const arg of argv) {
    if (arg==='--json') continue
    if (!arg.startsWith('-')) { files.push(arg); continue }
    const option=/^--(blocks|inline|links)=([a-z]+)$/.exec(arg)
    if (!option || Object.hasOwn(options,option[1])) throw new AuditError('usage')
    options[option[1]]=option[2]
  }
  const [source,...translations]=files
  const report=audit(process.cwd(),source,translations,options)
  process.exitCode=report.total ? 1 : 0
  if (json) return console.log(JSON.stringify(report))
  const c=report.counts
  console.log(`${source} | ${c.block} code lines | ${c.inline} inline items | ${c.link} links | ${c.marker} markers`)
  for (const {file,differences} of report.results) {
    console.log(`${file} | ${differences.length} differences`)
    for (const d of differences.slice(0,30)) console.log(`  L${d.line}  ${describe(d,source)}`)
    if (differences.length>30) console.log('  Showing the first 30. Use --json for all locations.')
  }
}
try { run() }
catch(error) {
  const issue=explain(error)
  if (json) console.log(JSON.stringify({error:issue}))
  else console.error((issue.file ? `${issue.file} L${issue.line}  ` : '')+issue.message)
  process.exitCode=2
}
