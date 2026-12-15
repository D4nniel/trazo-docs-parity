import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { audit } from '../lib/audit.mjs'
const root=fileURLToPath(new URL('..',import.meta.url))

test('the demo finds exactly three issues, then none in the corrected version',()=>{
  const files=['examples/outdated.md','examples/README.es.md']
  const report=audit(root,'examples/README.md',files)
  assert.equal(report.total,3)
  assert.deepEqual(report.results[0].differences.map(d=>[d.kind,d.line]),
    [['block',8],['link',12],['inline',12]])
  assert.deepEqual(report.results[1].differences,[])
})
