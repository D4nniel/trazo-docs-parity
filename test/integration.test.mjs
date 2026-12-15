import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, linkSync, rmSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { audit } from '../lib/audit.mjs'

const tool=fileURLToPath(new URL('..',import.meta.url))
const read=p=>readFileSync(p,'utf8')
const source='README.md', target='README.es.md'
const text='~~~sh\nnpm ci\n~~~'
function sample(t) {
  const tmp=mkdtempSync(join(tmpdir(),'trazo-docs-'))
  const cwd=join(tmp,'project')
  mkdirSync(cwd)
  t.after(()=>{
    if (dirname(tmp)===tmpdir()) rmSync(tmp,{recursive:true,force:true})
  })
  const write=(p,data)=>writeFileSync(join(cwd,p),data)
  write(source,text)
  write(target,text)
  const output=join(tmp,'out'), summary=join(tmp,'summary')
  writeFileSync(output,'')
  writeFileSync(summary,'')
  const run=(program,args,vars={})=>{
    const env={...vars}
    if (process.platform==='win32') env.SystemRoot=process.env.SystemRoot
    const r=spawnSync(process.execPath,[join(tool,program),...args],{env,cwd,encoding:'utf8',timeout:10000})
    assert.equal(r.error,undefined)
    return {status:r.status,body:r.stdout+r.stderr}
  }
  const cli=(...args)=>run('cli.mjs',args)
  const action=(vars={})=>run('action.mjs',[],{
    GITHUB_ACTIONS:'true',GITHUB_WORKSPACE:cwd,GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary,...vars
  })
  return {cwd,tmp,write,cli,action,output,summary}
}

test('CLI passes, detects changes and fails incomplete checks separately',t=>{
  const {cli,write}=sample(t)
  assert.equal(cli(source,target).status,0)
  write(target,text.replace('ci','install'))
  const r=cli('--json',source,target)
  assert.equal(r.status,1)
  assert.equal(JSON.parse(r.body).total,1)
  assert.equal(cli(source,'not-found.md').status,2)
  assert.equal(cli(source,target,'--oops').status,2)
  assert.equal(cli(source,target,'--links=all','--links=local').status,2)
})
test('no output contains the document text, command payload or link',t=>{
  const {cwd,write,action,cli,summary,output}=sample(t)
  const canary='FICTIONAL_PRIVATE_MARKER'
  const dangerous='~~~sh\n::warning::'+canary+'\necho '+canary+' > unexpected-file\n~~~\n[link](https://example.org/'+canary+')'
  write(target,dangerous)
  const r=action({INPUT_LINKS:'all'})
  assert.equal(r.status,1)
  assert.match(r.body,/::error file=README.es.md,line=\d+,title=Trazo Docs Parity::/)
  assert.equal(read(output),'checked=1\ndifferences=3\n')
  assert.match(read(summary),/README.es.md/)
  for(const s of [r.body,read(output),read(summary),cli(source,target,'--json','--links=all').body]) {
    assert.ok(!s.includes(canary) && !s.includes('::warning') && !s.includes('example.org'))
  }
  assert.deepEqual(readdirSync(cwd).sort(),[target,source])
  assert.equal(read(join(cwd,target)),dangerous)
})
test('action handles multiple files and writes the two expected output lines',t=>{
  const {action,output,write}=sample(t)
  write('README.pt-BR.md',text)
  assert.equal(action({INPUT_TRANSLATIONS:'README.es.md\r\nREADME.pt-BR.md\n'}).status,0)
  assert.equal(read(output),'checked=2\ndifferences=0\n')
})
test('safe file selection, no silent second copy, empty or excessive list',t=>{
  const {cwd}=sample(t)
  for(const path of ['../x.md','/abs.md','C:/test.md','README.md','readme.md','a/.git/b.md',
       'bad\nmore.md','con.md','x.env','x,evil.md','-f.md','a\\b.md','a.md:Zone.Identifier']) {
    assert.throws(()=>audit(cwd,source,[path]))
  }
  assert.throws(()=>audit(cwd,source,[]),{code:'count'})
  assert.throws(()=>audit(cwd,source,Array(25).fill(target)),{code:'count'})
})
test('disallowed paths never appear in diagnostics',t=>{
  const {cli,action,summary,output}=sample(t)
  for (const r of [cli(source,'../SHOULD_STAY_PRIVATE.md'),action({INPUT_SOURCE:'x,SHOULD_STAY_PRIVATE.md'})]) {
    assert.equal(r.status,2)
    assert.ok(!r.body.includes('SHOULD_STAY_PRIVATE'))
  }
  assert.equal(read(summary)+read(output),'')
})
test('blocks directory links and hardlinks without following them',t=>{
  const {tmp,cwd}=sample(t)
  const external=join(tmp,'outside')
  mkdirSync(external)
  writeFileSync(join(external,'test.md'),text)
  symlinkSync(external,join(cwd,'elsewhere'),process.platform==='win32'?'junction':'dir')
  assert.throws(()=>audit(cwd,source,['elsewhere/test.md']),{code:'file'})
  linkSync(join(external,'test.md'),join(cwd,'copy.md'))
  assert.throws(()=>audit(cwd,source,['copy.md']),{code:'file'})
})
test('refuses oversized or malformed files and names the input line only',t=>{
  const {write,cli}=sample(t)
  for (const bytes of [Buffer.alloc(524289),Buffer.of(0xff,0xfe),'\n~~~bash\nprintf hello']) {
    write(target,bytes)
    const r=cli(source,target,'--json')
    assert.equal(r.status,2)
    assert.equal(JSON.parse(r.body).error.file,target)
    if (typeof bytes==='string') assert.equal(JSON.parse(r.body).error.line,2)
  }
})
test('refuses runner destinations in the repository',t=>{
  const {action,cwd}=sample(t)
  assert.equal(action({GITHUB_OUTPUT:join(cwd,source)}).status,2)
  assert.equal(read(join(cwd,source)),text)
})
test('limits annotations but keeps accurate totals',t=>{
  const {action,write,output,summary}=sample(t)
  write(target,'~~~sh\n'+'npm run build\n'.repeat(40)+'~~~')
  const r=action()
  assert.equal(r.status,1)
  assert.equal(r.body.match(/::error /g).length,10)
  assert.match(read(output),/differences=40\n/)
  assert.match(read(summary),/first 10/)
})
