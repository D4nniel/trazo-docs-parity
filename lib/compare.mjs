import { AuditError, parse } from './markdown.mjs'

export const defaults = {blocks:'shell', inline:'commands', links:'local'}
const modes = {blocks:['shell','all','off'], inline:['commands','all','off'], links:['local','all','off']}

export function settings(values = {}) {
  const options = {...defaults,...values}
  for (const [key,value] of Object.entries(options)) {
    if (!Object.hasOwn(modes,key) || !modes[key].includes(value)) throw new AuditError('mode')
  }
  if (Object.values(options).every(v=>v === 'off')) throw new AuditError('mode')
  return options
}

function groups(doc) {
  const result = new Map()
  for (const item of doc.items) {
    const key = item.kind + '/' + item.section
    if (!result.has(key)) result.set(key, [])
    result.get(key).push(item)
  }
  return result
}

// Align each kind independently. One extra instruction should not shift every
// later line. The hard parser limit bounds each table to 1201 x 1201 cells.
function align(a, b, finish, differences, equal) {
  const n=a.length, m=b.length
  const cost = new Uint16Array((n+1)*(m+1))
  const row = m+1
  for (let i=n; i>=0; i--) {
    for (let j=m; j>=0; j--) {
      const k = i*row+j
      if (i===n) cost[k]=m-j
      else if (j===m) cost[k]=n-i
      else if (equal(a[i],b[j])) cost[k]=cost[k+row+1]
      else cost[k]=1+Math.min(cost[k+1],cost[k+row],cost[k+row+1])
    }
  }
  let i=0, j=0
  while (i<n || j<m) {
    if (i<n && j<m && equal(a[i],b[j])) { i++; j++; continue }
    const k=i*row+j
    let change
    if (i<n && j<m && cost[k]===cost[k+row+1]+1) change='changed'
    else if (j===m || (i<n && cost[k]===cost[k+row]+1)) change='missing'
    else change='extra'
    const kind = (a[i] || b[j]).kind
    const line = b[j]?.line ?? b[j-1]?.line ?? finish
    const sourceLine = change === 'extra' ? null : a[i].line
    differences.push({kind,change,line,sourceLine})
    if (change!=='extra') i++
    if (change!=='missing') j++
  }
}

export function compare(source, translation) {
  const left=groups(source), right=groups(translation), differences=[]
  // Reciprocal language selectors legitimately point at different files.
  const equal=(a,b)=>a.value===b.value || (source.localLinks && a.kind==='link' &&
    a.value===translation.file && b.value===source.file)
  for (const key of new Set([...left.keys(),...right.keys()])) {
    const section=key.split('/')[1]
    // A missing section has one actionable finding, not a cascade of missing lines.
    if (!key.startsWith('marker/') && section &&
        (!source.sections.has(section) || !translation.sections.has(section))) continue
    align(left.get(key) || [], right.get(key) || [], translation.sections.get(section) || translation.end, differences, equal)
  }
  return differences.sort((a,b)=>a.line-b.line || (a.sourceLine||0)-(b.sourceLine||0))
}

export function document(text, file, options, isSource=false) {
  const data=parse(text,file,options)
  const counts={block:0,inline:0,link:0,marker:0}
  for (const item of data.items) counts[item.kind]++
  if (isSource && !counts.block && !counts.link && !counts.inline) throw new AuditError('empty')
  return {...data,counts,file,localLinks:options.links==='local'}
}
