import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {mkdtempSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {audit} from './i18n55.mjs'
test('reject duplicate keys, broken JSON, incomplete plurals and variables',()=>{
 const dir=mkdtempSync(join(tmpdir(),'i18n55-'))
 for(const lang of ['en-US','ko-KR']){
 const base=join(dir,'locales',lang)
 mkdirSync(base,{recursive:true})
 writeFileSync(join(dir,lang.slice(0,2)+'.json'),'{}')
 writeFileSync(join(base,'bad.json'),'{')
 writeFileSync(join(base,'broken.json'),lang==='en-US'?'{"a":"a","a":"{{x}}","b":"","c_one":"{{count}}","d":35}':'{"a":"{{y}}","b":"b"}')
 }
 const {totals}=audit(dir)
 for(const key of ['missing','variables','empty','duplicates','plural','structure','json'])assert.ok(totals[key]>0,key)
})