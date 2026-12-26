const { run } = require('../../src/index.js')
const keys = ['characterCount', 'charactersPerMinute', 'targetSeconds']

Page({
  data: {
    characterCount: '', charactersPerMinute: '180', targetSeconds: '180',
    result: null, error: ''
  },
  change(event) {
    const key = event.currentTarget.dataset.field
    if (keys.includes(key)) {
      this.setData({ [key]: event.detail.value, result: null, error: '' })
    }
  },
  // The host supplies the selected draft in memory. Never read a query string.
  loadDraft(input) {
    if (run(input).status !== 'ok') {
      this.setData({ result: null, error: '这份草稿无法使用，请重新输入。' })
      return
    }
    this.setData({
      characterCount: String(input.characterCount),
      charactersPerMinute: String(input.charactersPerMinute),
      targetSeconds: String(input.targetSeconds),
      result: null, error: ''
    })
  },
  calculate() {
    const values = {}
    for (const key of keys) {
      const raw = this.data[key]
      values[key] = /^[0-9]+$/.test(raw) ? Number(raw) : 0
    }
    const res = run(values)
    this.setData(res.status === 'ok' ?
      { result: res.data, error: '' } :
      { result: null, error: '请按提示的范围填写正整数。' })
  }
})
