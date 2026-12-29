"""Pack one complete, local source tree. Does not import or send the source."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import shutil
import sys

def require(ok, message):
    if not ok:
        raise ValueError(message)

def unique(pairs):
    value = dict(pairs)
    require(len(value) == len(pairs), 'JSON 字段重复')
    return value

def preflight(data):
    # Run only the installed checker. Never execute source, plugins or the project's npm hooks.
    node=shutil.which('node')
    require(node is not None, '本机未检测到 Node.js，请准备 Node.js 22 或更新版本')
    rule=Path(__file__).resolve().with_name('preflight.cjs')
    try:
        job=subprocess.run([node,'--no-addons','--max-old-space-size=80',str(rule)],
            input=data,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=12,
            cwd=rule.parent,env={'LANG':'C','TZ':'UTC'},check=True)
        issues=json.loads(job.stdout)
    except (OSError,subprocess.SubprocessError,ValueError):
        raise ValueError('无法运行本机检查，请核对 Node.js 和完整 Skill 目录')
    require(isinstance(issues,list),'检查器响应不完整')
    if issues:
        raise ValueError('投稿前检查未通过，未发起配对或发送文件。\n'+'\n'.join('- '+i for i in issues))

def pack(root):
    require(root.is_dir() and not root.is_symlink(), '需要独立源码目录')
    todo = [root]
    files, names = {}, set()
    count = size = 0
    while todo:
        for path in todo.pop().iterdir():
            count += 1
            name = path.relative_to(root).as_posix()
            st = path.lstat()
            require(count <= 512 and len(name) <= 180, '目录或路径过大')
            require(not re.search(r'(^|/)(node_modules|dist|vendor-bin)(/|$)',name,re.I), '请移除安装和构建目录')
            if stat.S_ISDIR(st.st_mode):
                require(re.fullmatch('[a-zA-Z0-9_-]+',path.name), '只打包干净的源码目录')
                todo.append(path)
                continue
            require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1, '不支持链接或特殊文件')
            require(re.fullmatch(r'(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+', name)
                    and not re.search(r'\.(exe|so|pem|key|env|zip|node|wasm)$', name,re.I)
                    and name.lower() not in names, '文件名重复或含不支持的路径')
            names.add(name.lower())
            require(0 < st.st_size <= 655360-size and len(names) <= 128, '文件不能为空，最多 128 个，共 640 KiB')
            data = path.read_bytes()
            require(len(data) == st.st_size, '打包期间文件发生变化')
            size += len(data)
            if not re.search(r'\.(png|jpe?g|webp)$',name,re.I):
                text = data.decode('utf-8')
                require('\x00' not in text and not re.search(r'BEGIN [A-Z ]*PRIVATE KEY|(?:sk-|AKID)[a-zA-Z0-9]{22,}',text), '请移除疑似凭据或二进制内容')
                if name.endswith('.json'):
                    json.loads(text,object_pairs_hook=unique)
            files[name] = data
    require('capability.json' in files and 'SUBMISSION.md' in files and
            any(re.fullmatch(r'test/.+\.(?:[cm]?js|ts)',name) for name in files), '请补充清单、交付说明、测试')
    manifest = json.loads(files['capability.json'])
    page = manifest['page']['path']
    require(manifest['protocol']=='moepie.capability/0.1' and manifest['entry'] in files and
            re.fullmatch(r'pages/[a-z0-9-]+/index',page) and
            all(page+'.'+ext in files for ext in ('json','wxml','wxss')) and
            sum(page+'.'+ext in files for ext in ('js','ts'))==1, '请核对协议、入口与页面文件')
    digest = hashlib.sha256()
    rows = []
    for name, data in sorted(files.items()):
        for record in (name.encode(),data):
            digest.update(len(record).to_bytes(8,'big'))
            digest.update(record)
        rows.append({'path':name,'base64':base64.b64encode(data).decode('ascii')})
    data=json.dumps({'files':rows},separators=(',',':')).encode('ascii')
    require(len(data)<=950000,'超出接收上限')
    preflight(data)
    return data,digest.hexdigest()

def main(args):
    require(len(args)==2,'用法 package.py 源码目录 输出.moepie.json')
    source,target = map(Path,args)
    require(target.name.endswith('.moepie.json') and source.resolve() not in target.resolve().parents,
            '请在源码目录外指定新的 .moepie.json 文件')
    data,digest = pack(source)
    require(len(data)<=950000,'超出接收上限')
    with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:
        f.write(data)
    print('已在本机打包，未发送。SHA-256',digest)

if __name__=='__main__':
    try:
        main(sys.argv[1:])
    except (OSError,ValueError,TypeError,KeyError,RecursionError) as error:
        sys.exit(str(error) if type(error) is ValueError else '打包失败，请核对源码、JSON 结构、输出文件名及权限。')
