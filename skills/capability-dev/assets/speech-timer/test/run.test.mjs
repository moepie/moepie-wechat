import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { run } from '../src/index.js'

const spec = JSON.parse(readFileSync(new URL('../capability.json', import.meta.url), 'utf8'))
const {input,expected} = spec.examples[0]

test('三分钟中文稿，估算超时并给出精简字数', () => {
  assert.deepEqual(run(Object.freeze(input)), { status: 'ok', data: expected })
})
test('刚好讲完与不足一秒的取整', () => {
  assert.deepEqual(run({...input, characterCount:540}).data, { estimatedSeconds:180, excessCharacters:0 })
  assert.deepEqual(run({...input, characterCount:541}).data, { estimatedSeconds:181, excessCharacters:1 })
  assert.deepEqual(run({...input, characterCount:1}).data, { estimatedSeconds:1, excessCharacters:0 })
})
test('缺参或越界时不执行', () => {
  for (const n of [0,-1,null,180.5,'180',1201,undefined]) {
    assert.deepEqual(run({...input, charactersPerMinute:n}), { status: 'invalid_input' })
  }
  for (const payload of [null, [], {}, {characterCount:600, targetSeconds:180}]) {
    assert.deepEqual(run(payload), { status: 'invalid_input' })
  }
})
test('意外传入原稿或身份时拒绝', () => {
  for (const key of ['text','uid','articleRef','voiceKey','points']) {
    assert.deepEqual(run({...input, [key]:'fixture'}), { status: 'invalid_input' })
  }
})
test('相同输入结果一致，没有复用可变结果', () => {
  const one = run(input)
  one.data.excessCharacters = 0
  assert.deepEqual(run(input).data, expected)
})
