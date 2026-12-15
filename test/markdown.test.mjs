import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, document, settings } from '../lib/compare.mjs'

const code=(text,lang='sh')=>'~~~'+lang+'\n'+text+'\n~~~'
const change=(from,to,values={},file='README.es.md')=>{
  const opts=settings(values)
  return compare(document(from,'README.md',opts,true),document(to,file,opts))
}

test('translated prose, CRLF, BOM, reciprocal links and shell comments',()=>{
  const a='\uFEFF# Help\n[Español](README.es.md)\n'+code('npm ci  # setup')
  const b='# Ayuda\n[English](README.md)\n'+code('npm ci  # instalar','bash')
  assert.deepEqual(change(a,b.replaceAll('\n','\r\n')),[])
  assert.equal(change(a,b,{links:'all'}).length,1)
  assert.equal(change(a,b,{blocks:'all'}).length,1)
})
test('an inline instruction changes at the correct pair of lines',()=>{
  const a='Use `setup.sh` for installation.'
  const b='# Instalar\n\nUsa `bash setup.sh` primero.'
  assert.deepEqual(change(a,b),[{kind:'inline',change:'changed',sourceLine:1,line:3}])
  assert.deepEqual(change(a,b.replace('bash ','')),[])
})
test('one inserted command does not shift the next three',()=>{
  assert.deepEqual(change(code('a\nb\nc'),code('a\nx\nb\nc')),
    [{kind:'block',change:'extra',line:3,sourceLine:null}])
})
test('missing and reordered instructions and duplicate lines are detected',()=>{
  assert.deepEqual(change(code('a\na\nb'),code('a\nb')),
    [{kind:'block',change:'missing',sourceLine:3,line:3}])
  assert.ok(change(code('a\nb'),code('b\na')).length)
  assert.equal(change(code('a'),'' ).length,1)
})
test('keeps literal hashes, escaped and quoted even when comments vary',()=>{
  for (const arg of ["' # one'",'" # one"','a#one','\\# one','file#fragment-one']) {
    const x='echo '+arg+' # output'
    assert.equal(change(code(x),code(x.replace('one','two'))).length,1)
  }
  assert.equal(change(code('# hi\nnpm ci'),code('# hola\nnpm ci')).length,0)
  assert.equal(change(code('echo ok # hi'),code('echo ok # hola'),{blocks:'all'}).length,1)
})
test('only shell fences by default, optional strict mode and longer fences',()=>{
  const a='````js\n```\nprint(1)\n````\n'+code('npm ci')
  const b=a.replace('print(1)','print(2)')
  assert.deepEqual(change(a,b),[])
  assert.equal(change(a,b,{blocks:'all'})[0].line,3)
  assert.throws(()=>change(code('ok'),'~~~sh\njust text'),{code:'fence'})
})
test('inline commands and flags, optional term coverage',()=>{
  const a='`npm ci`, `--offline`, `./setup` and `Save`'
  assert.equal(change(a,'`npm i`, `--online`, `./run` y `Guardar`').length,3)
  assert.equal(change(a,a.replace('Save','Guardar'),{inline:'all'}).length,1)
})
test('handles escaped brackets, inline code, comments and link titles',()=>{
  const a='[help](guides/a(1).md#open "tip")\n`[sample](other.md)`\n<!-- [text](x) -->\n\\[demo](x)'
  const b='[ayuda](<../guides/a%281%29.md#abrir>)'
  assert.deepEqual(change(a,b,{},'es/README.md'),[])
  assert.equal(change(a,'[link](wrong.md)').length,1)
})
test('image paths, fragments, external links and query strings',()=>{
  const a='![icon](x.png) [more](#overview) [manual](https://example.org/v1)'
  const b=a.replace('overview','resumen').replace('v1','v2')
  assert.deepEqual(change(a,b),[])
  assert.equal(change(a,b,{links:'all'})[0].kind,'link')
  assert.equal(change(a,a.replace('x.png','x.png?size=42')).length,1)
  assert.equal(change(a,a.replace('x.png','x.svg')).length,1)
})
test('section markers pin comparisons across renamed and reordered sections',()=>{
  const x='<!-- check: prep -->\n'+code('prepare')+'\n'
  const y='<!-- check: run -->\n'+code('run')+'\n'
  assert.deepEqual(change(x+y,y+x),[])
  assert.deepEqual(change(x+y,x).map(i=>[i.kind,i.change]),[['marker','missing']])
  assert.throws(()=>change(x+y,x+x),{code:'duplicate'})
})
test('fail clearly on uncheckable inputs and invalid modes',()=>{
  assert.throws(()=>change('# Prose only',''),{code:'empty'})
  assert.throws(()=>change(code('abc'),'<!-- unclosed'),{code:'comment'})
  assert.throws(()=>change(code('abc'),'\0'),{code:'format'})
  assert.throws(()=>settings({links:'unknown'}),{code:'mode'})
  assert.throws(()=>settings({links:'off',inline:'off',blocks:'off'}),{code:'mode'})
})
test('limits bound line lengths and comparison memory',()=>{
  assert.throws(()=>change(code('x'.repeat(8193)),''),{code:'limit'})
  assert.throws(()=>change(code('a\n'.repeat(1201)),''),{code:'limit'})
  assert.throws(()=>change('\n'.repeat(16001),''),{code:'format'})
  assert.equal(change(code('one\n'.repeat(1200)),code('two\n'.repeat(1200))).length,1200)
})
