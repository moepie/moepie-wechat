'use strict'
// Shared by the public CLI and the reviewer. All submitted files are inert bytes.
// Never require a module, schema, hook or validator from the submitted tree.
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k)
const obj = o => !!o && typeof o==='object' && !Array.isArray(o)
const list = a => Array.isArray(a) ? a : []
const exact = (o,s) => obj(o) && Object.keys(o).sort().join(' ')===s.split(' ').sort().join(' ') && s.split(' ').every(k=>own(o,k))
const plain = (s,n) => typeof s==='string' && !!s.trim() && s.length<=n && !/[\p{Cc}\p{Cf}]/u.test(s)
const unique = a => Array.isArray(a) && a.length===new Set(a).size
const key = k => typeof k==='string' && /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(k) && !['constructor','prototype','__proto__'].includes(k)
const date = v => typeof v==='string' && /^20\d\d-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v
const bounded = f => obj(f) && (
  f.type==='integer' && Number.isSafeInteger(f.minimum) && Number.isSafeInteger(f.maximum) && f.minimum<=f.maximum ||
  f.type==='string' && (f.format==='date' && !own(f,'enum') || !own(f,'format') && unique(f.enum) && f.enum.length>0 && f.enum.every(v=>plain(v,99))))
function matches(f,v){
  if(f.type==='integer')return Number.isSafeInteger(v) && v>=f.minimum && v<=f.maximum
  return f.format==='date'?date(v):f.enum.includes(v)
}
// Structural checks only. Discard comments and quoted literals before matching hooks.
function codeOnly(text){
  return text.replace(/\/\/[^\n\r]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|\x60(?:\\[\s\S]|[^\x60\\])*(?:\x60|$)/g,' ')
}
function review(rows){
  const errors=[], add=x=>{if(errors.length<32&&!errors.includes(x))errors.push(x)}
  if(!Array.isArray(rows)||rows.length<8||rows.length>128)return ['请交 8 至 128 个源文件，含独立页、说明和测试']
  const files=new Map()
  for(const r of rows){
    if(!exact(r,'path base64')||typeof r.path!=='string'||typeof r.base64!=='string')return ['无法读取文件清单']
    const name=r.path, raw=Buffer.from(r.base64,'base64')
    if(!/\.(js|mjs|cjs|ts|json|wxml|wxss|md|txt|css|png|webp|jpe?g)$/i.test(name)||/\.(exe|dll|sh|zip|so|node|env|pem|key|wasm|tar|gz)\./i.test(name))add('移除不支持的文件 '+name)
    if(/\.(png|webp|jpe?g)$/i.test(name)){
      const ok=/\.png$/i.test(name)?raw.subarray(0,8).toString('hex')==='89504e470d0a1a0a':/\.webp$/i.test(name)?raw.subarray(0,4).toString()==='RIFF'&&raw.subarray(8,12).toString()==='WEBP':raw.subarray(0,3).toString('hex')==='ffd8ff'
      if(!ok)add(name+' 图片格式不符')
    }
    const text=raw.toString('utf8')
    if(/(^|\/)package\.json$/i.test(name)){
      const p=JSON.parse(text)
      if(!obj(p)||Object.keys(p.scripts||{}).some(s=>/^(pre|post)?(install|prepare|publish|pack)$/.test(s)))add(name+' 移除自动执行脚本')
    }
    files.set(name,text)
  }
  const m=JSON.parse(files.get('capability.json')||'null')
  if(!exact(m,'protocol id version title purpose entry mode effect requires data input output page presentation costs examples'))return ['capability.json 字段不完整或未声明，请按内置清单格式填写']
  const check=(ok,msg)=>{if(!ok)add(msg)}
  const read=m.effect==='read'
  check(m.protocol==='moepie.capability/0.1','protocol 请使用 moepie.capability/0.1，Skill 版本与清单协议独立')
  check(plain(m.id,70)&&/^[a-z][a-z0-9-]*\.[a-z][a-z0-9_]*$/.test(m.id)&&!/^meng(qian|qing|ji|du|bo|xue|sheng)\./.test(m.id),'id 须为非保留命名空间.动作')
  check(plain(m.version,30)&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(m.version),'version 应为三段数字')
  check(plain(m.title,32)&&plain(m.purpose,250),'title 或 purpose 为空、过长或含控制字符')
  check(m.mode==='sync' && (read||m.effect==='compute'),'当前接收同步 compute 和本人只读 read 联调稿，其他能力请先约定')
  check(unique(m.requires)&&(read?m.requires.length===1&&plain(m.requires[0],80)&&/^[a-z][a-z0-9_-]*\.read$/.test(m.requires[0]):!m.requires.length),'requires 纯计算留空，本人只读声明一项业务域.read')
  check(exact(m.costs,'modelCalls storageBytes')&&m.costs.modelCalls===0&&m.costs.storageBytes===0,'本期仅接收无独立模型调用、无自有存储的模块')
  const props={}, validated=new Set()
  for(const side of ['input','output']){
    const io=m[side]
    if(!exact(io,'type properties required additionalProperties')||io.type!=='object'||io.additionalProperties!==false||
       !obj(io.properties)||!unique(io.required)||!io.required.every(k=>key(k)&&own(io.properties,k))){
      add(side+' 应列出 properties、required 并关闭额外字段');continue
    }
    props[side]=io.properties
    for(const [k,f] of Object.entries(io.properties)){
      if(!key(k)||!obj(f))add(side+' 的字段名或定义无效')
      else if(side==='input'&&bounded(f))validated.add(k)
      else if(side==='input')add('input.'+k+' 不是有界整数、日期或短字符串枚举。本人数据应走 read，快照不能作为对话参数')
    }
  }
  const input=props.input||{},output=props.output||{}
  check(unique(m.data)&&m.data.length<=64&&m.data.length===Object.keys(input).length&&m.data.every(k=>key(k)&&own(input,k)),'data 必须与 input.properties 键完全一致')
  check(exact(m.presentation,'kind fields')&&['summary','list','preview','progress'].includes(m.presentation.kind)&&list(m.presentation.fields).length>0&&m.presentation.fields.every(f=>obj(f)&&Object.keys(f).every(k=>['field','label','unit'].includes(k))&&key(f.field)&&own(output,f.field)&&plain(f.label,20)&&(!own(f,'unit')||plain(f.unit,12))),'presentation.fields 请引用已声明的输出字段并填写标签')
  check(list(m.examples).length>0 && m.examples.length<=64,'examples 请交 1 至 64 组虚构输入与预期')
  list(m.examples).slice(0,64).forEach((ex,i)=>{
    const valid=(side,v)=>obj(v)&&list(m[side]?.required).every(k=>own(v,k))&&Object.keys(v).every(k=>own(props[side]||{},k))
    check(exact(ex,'utterance input expected')&&plain(ex.utterance,250)&&valid('input',ex.input)&&valid('output',ex.expected)&&
      Object.entries(ex.input).every(([k,v])=>validated.has(k)&&matches(input[k],v)),'examples['+i+'] 缺必填、含越界输入或未声明字段')
  })
  const path='pages/index/index', page=files.get(path+'.js')||'',entry=files.get('src/index.js')||''
  check(exact(m.page,'path title summary icon')&&m.page.path===path&&plain(m.page.title,20)&&plain(m.page.summary,40)&&plain(m.page.icon,60)&&/^[a-z][a-z0-9-]*$/.test(m.page.icon),'page 请使用 pages/index/index 和有效的标题、说明、图标名')
  const body=codeOnly(page), main=codeOnly(entry)
  check(m.entry==='src/index.js'&&!!entry.trim()&&/\b(?:exports\s*\.\s*run\s*=|module\s*\.\s*exports\s*=\s*\{[^{}]*?\brun\b)/.test(main),'入口须为 src/index.js 并用 CommonJS 导出 run')
  check(['js','json','wxml','wxss'].every(ext=>files.get(path+'.'+ext)?.trim())&&!files.has(path+'.ts')&&obj(JSON.parse(files.get(path+'.json')||'null')),'独立页面须交齐 index.js、json、wxml 和 wxss，TS 请先转换')
  check((body.match(/\bPage\s*\(\s*\{/g)||[]).length===1,'pages/index/index.js 需且只能注册一次 Page({ ... })')
  for(const [name,text] of [['src/index.js',entry],[path+'.js',page]]){
    // Conservative checks for obvious runtime dependencies. Review remains mandatory.
    if(/\b(?:fetch|eval|Function)\s*\(|\bwx\s*\.\s*(?:request|downloadFile|uploadFile|connectSocket|requestPayment|requestVirtualPayment)\s*\(/.test(text))
      add(name+' 不得直接联网、动态执行或收款。请由宿主提供授权后的能力')
    if(/\b(?:setStorageSync|setStorage)\s*\(/.test(text))add(name+' 本期不接受工具自行持久化数据')
    const code=read||name==='src/index.js'?text:text.replace(/require\((["'])\.\.\/\.\.\/src\/index.js\1\)/g,'')
    if(/\brequire\s*\(|\bimport\b\s*(?:[({*"']|[\w$]+\s+from\b)/.test(code))
      add(name+' 有未装配的依赖。仅计算页能直接引入 ../../src/index.js，其余请交自包含 JS，源码和许可另附')
  }
  check(!Object.keys(input).some(k=>/^(uid|openid|unionid|owner|userId|accountId|token|paymentQrs?)$/i.test(k)),'身份、个人快照及收款码不进入对话参数')
  if(read){
    for(const hook of ['loadDraft','clearPrivate','readSnapshot','discussSelection']){
      const prefix=['readSnapshot','discussSelection'].includes(hook)?'\\bthis\\s*\\.\\s*bridge\\s*\\.\\s*':'\\b'
      check(new RegExp(prefix+hook+'\\s*\\(').test(body),'只读页缺 '+hook+'，请按本人只读契约接入并用虚构宿主验证')
    }
  }else{
    check(/\bloadDraft\s*\(/.test(body),'计算页缺少 loadDraft 对话预填入口')
    check(!/\b(?:readSnapshot|discussSelection)\s*\(/.test(body),'本人数据请声明 read，不能以 compute 接收快照')
  }
  check(!/<(?:import|include|wxs)\b|\b(?:src|poster)\s*=\s*["'](?:\/|\.)/i.test(files.get(path+'.wxml')||'')&&
    !/@import\b|url\s*\(/i.test(files.get(path+'.wxss')||'')&&
    !Object.keys(JSON.parse(files.get(path+'.json')||'{}')?.usingComponents||{}).length,
    '独立页引用了未装配的模板、样式、组件或资源。请交自包含页面，另附原始素材与授权')
  check(!!files.get('SUBMISSION.md')?.trim()&&[...files.keys()].some(k=>/^test\/.+\.(?:[cm]?js|ts)$/.test(k)),'请附交付说明及可复验测试')
  return errors
}
function check(rows){
  try{return review(rows)}catch{return ['请检查文件编码、JSON 及字段结构']}
}
module.exports=check
if(require.main===module){
  const rows=JSON.parse(require('node:fs').readFileSync(0,'utf8')).files
  process.stdout.write(JSON.stringify(check(rows)))
}
