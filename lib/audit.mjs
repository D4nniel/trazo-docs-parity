import { lstatSync, realpathSync, openSync, fstatSync, readSync, closeSync, constants } from 'node:fs'
import { join, relative, isAbsolute, sep } from 'node:path'
import { document, compare, settings } from './compare.mjs'
import { AuditError } from './markdown.mjs'

const maxBytes=512*1024
const reserved=/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i

function validate(name) {
  if (typeof name!=='string' || name.length>200 || !/\.md$/i.test(name) ||
      name.split('/').some(part=>!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/.test(part)
        || part.endsWith('.') || reserved.test(part))) throw new AuditError('path')
}

function read(root,name) {
  let entry=root
  for (const part of name.split('/')) {
    entry=join(entry,part)
    if (lstatSync(entry).isSymbolicLink()) throw new AuditError('file')
  }
  const local=relative(root,realpathSync.native(entry))
  const info=lstatSync(entry)
  if (isAbsolute(local) || local.startsWith('..'+sep) || !info.isFile() ||
      info.nlink!==1 || info.size>maxBytes) throw new AuditError('file')
  const fd=openSync(entry, constants.O_RDONLY | (constants.O_NOFOLLOW||0) | (constants.O_NONBLOCK||0))
  try {
    const actual=fstatSync(fd)
    if (!actual.isFile() || actual.nlink!==1 || actual.size!==info.size ||
        actual.ino!==info.ino || actual.dev!==info.dev) throw new AuditError('file')
    const data=Buffer.alloc(actual.size)
    for (let start=0; start<data.length;) {
      const size=readSync(fd,data,start,data.length-start,start)
      if (!size) throw new AuditError('file')
      start+=size
    }
    if (fstatSync(fd).size!==actual.size) throw new AuditError('file')
    try {
      return new TextDecoder('utf-8',{fatal:true}).decode(data)
    } catch {
      throw new AuditError('format')
    }
  } finally {
    closeSync(fd)
  }
}

function load(root,name,options,primary) {
  try {
    return document(read(root,name),name,options,primary)
  } catch(error) {
    const problem=error instanceof AuditError ? error : new AuditError('file')
    problem.file=name
    throw problem
  }
}

export function audit(rootPath, source, translations, values={}) {
  const options=settings(values)
  if (!Array.isArray(translations) || translations.length<1 || translations.length>24) {
    throw new AuditError('count')
  }
  const files=[source,...translations]
  files.forEach(validate)
  if (new Set(files.map(p=>p.toLowerCase())).size!==files.length) throw new AuditError('repeated')
  let root
  try { root=realpathSync.native(rootPath) } catch { throw new AuditError('file') }
  const reference=load(root,source,options,true)
  let total=0
  const results=translations.map(file=>{
    const target=load(root,file,options,false)
    const differences=compare(reference,target)
    total+=differences.length
    return {file,counts:target.counts,differences}
  })
  return {source,counts:reference.counts,options,results,total}
}

const errors = {
  mode:'Choose a valid mode for each check and keep at least one check enabled.',
  count:'Provide between 1 and 24 translations.',
  file:'Use a regular, readable Markdown file inside the workspace, up to 512 KiB. Links are disallowed.',
  path:'Use simple relative .md paths with forward slashes, without dot segments or spaces.',
  repeated:'List each document once. Check its spelling and case.',
  format:'Use valid UTF-8 Markdown with at most 16000 lines and no null bytes.',
  limit:'Use at most 1200 items per document and 8192 characters per line.',
  duplicate:'Use each check marker once per file.',
  empty:'No selected items in the source. Check the paths and enable a relevant mode.',
  fence:'Close this code fence before comparing.',
  comment:'Close the unfinished HTML comment.',
  runner:'Check the runner configuration and its output files.',
  usage:'Check the CLI arguments. Run with --help for supported options.'
}

export function explain(error) {
  if (!(error instanceof AuditError) || !Object.hasOwn(errors,error.code)) {
    return {code:'runner',message:errors.runner}
  }
  const issue={code:error.code,message:errors[error.code]}
  if (error.file) Object.assign(issue,{file:error.file,line:error.line})
  return issue
}

export function describe(difference,source) {
  const {kind,change,sourceLine}=difference
  const label={block:'Code line',inline:'Inline code',link:'Link destination',marker:'Section marker'}[kind]
  if (change==='extra') return 'Extra item in this translation. Review the '+label.toLowerCase()+'.'
  const where=change==='missing' ? 'missing near this line' : 'differs'
  return `${label} ${where}. Compare ${source} line ${sourceLine}.`
}
