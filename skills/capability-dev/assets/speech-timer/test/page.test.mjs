import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from '../src/index.js'

let definition
globalThis.Page = config => { definition = config }
try { await import('../pages/index/index.js') } finally { delete globalThis.Page }
function openPage() {
  return {...definition, data:structuredClone(definition.data),
    setData(patch) { Object.assign(this.data,patch) }}
}
function type(page,field,value) {
  page.change({currentTarget:{dataset:{field}},detail:{value}})
}
const example = {characterCount:600,charactersPerMinute:180,targetSeconds:180}

test('广场冷启动无会话和隐私信息也可完成操作', () => {
  const page = openPage()
  page.calculate()
  assert.equal(page.data.result,null)
  assert.ok(page.data.error)
  type(page,'characterCount','600')
  page.calculate()
  assert.deepEqual(page.data.result,run(example).data)
})
test('模拟对话带入，允许改稿，历史结果失效', () => {
  const page = openPage()
  page.loadDraft(example)
  assert.equal(page.data.result,null)
  page.calculate()
  assert.deepEqual(page.data.result,run(example).data)
  type(page,'targetSeconds','200')
  assert.equal(page.data.result,null)
  page.calculate()
  assert.deepEqual(page.data.result,{estimatedSeconds:200,excessCharacters:0})
})
test('拒收越界草稿，拒绝非数字和未登记字段', () => {
  const page = openPage()
  page.loadDraft({...example,uid:'fixture'})
  assert.equal(page.data.characterCount,'')
  assert.ok(page.data.error)
  type(page,'uid','fixture')
  assert.equal(page.data.uid, undefined)
  type(page,'characterCount','1e2')
  page.calculate()
  assert.equal(page.data.result,null)
  assert.ok(page.data.error)
})
