"""Interactive website login. No authentication files, shell arguments with credentials or redirect uploads."""
import argparse
import getpass
import hashlib
import json
from pathlib import Path
import re
import runpy
import secrets
import sys
import ssl
import urllib.error
import urllib.request
import warnings
import webbrowser

SITE='https://www.moegreeter.com'
STATES={'pending':'评审中','changes':'请修改后重交','deferred':'暂缓上架','approved':'评审通过',
        'staged':'待上架','listed':'已上架','withdrawn':'已撤下'}
TICKET=r'[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def post(action,data,grant=None):
    url=SITE+'/skills/v1/'+action
    headers={'Content-Type':'application/json','Cache-Control':'no-store'}
    if grant:
        headers['Authorization']='Bearer '+grant
    req=urllib.request.Request(url,data=data,headers=headers,method='POST')
    # Some framework builds of Python on macOS have no default CA bundle.
    context=ssl.create_default_context()
    if sys.platform=='darwin' and not context.get_ca_certs() and Path('/etc/ssl/cert.pem').is_file():
        context.load_verify_locations(cafile='/etc/ssl/cert.pem')
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect(),
        urllib.request.HTTPSHandler(context=context))
    with opener.open(req,timeout=18) as res:
        if res.geturl()!=url or res.status!=200 or res.headers.get_content_type()!='application/json':
            raise ValueError
        raw=res.read(32769)
        if len(raw)>32768:
            raise ValueError
        return json.loads(raw)

def deliver(mode,source=None,ticket=None):
    if ticket and not re.fullmatch(TICKET,ticket):
        raise ValueError
    digest=''
    if mode=='submit':
        data,digest=runpy.run_path(str(Path(__file__).with_name('package.py')))['pack'](Path(source))
        if len(data)>950000:
            raise ValueError
        files=json.loads(data)['files']
        print('待提交的文件',len(files),'个')
        for f in files:
            print(' ',f['path'])
        print('SHA-256',digest)
        if ticket:
            print('更新原提交',ticket)
        print('请分别记录应用独立完成任务的过程和萌卿结合情境提供帮助的过程。两项缺一不可。')
        print('投稿前请核对一个日常场景、一个明确结果，首次使用无需教学。')
        print('例如萌学·数学可单独提交，语数外合集请先拆开。请在 SUBMISSION.md 说明使用边界和首次体验。')
        print('请核对切换内容、取消、返回和失败恢复。涉及音色、字幕、成果复用、费用或特辑时按 references/experience.md 逐项记录。')
        print('请分别标明模拟、真实调用和真机结果。没有验证的项目标待验。')
        print('接收方为北京湃萌科技有限公司。提交即确认有权交付所列文件并授权平台保存及评审。')
        if input('输入「提交」继续，其他输入取消。').strip()!='提交':
            print('已取消，未发送。')
            return
    elif mode!='status':
        raise ValueError
    nonce=secrets.token_hex(32)
    proof=hashlib.sha256('|'.join([nonce,mode,digest,ticket or '']).encode('ascii')).hexdigest()
    url=SITE+'/progress/login?proof='+proof
    print('用 moepie 广场扫码，在手机上核对 www.moegreeter.com 并确认配对。仅在此终端输入一次性登录码，请勿转发。')
    if not webbrowser.open(url,new=2):
        print('请在本机浏览器打开',url)
    pin=getpass.getpass('在此输入网页上的 8 位登录码（不回显） ')
    if not re.fullmatch('[0-9]{8}',pin):
        raise ValueError
    result=post('exchange',json.dumps(dict(mode=mode,digest=digest,ticket=ticket,
        pin=pin,nonce=nonce)).encode('ascii'))
    if mode=='submit':
        grant=result['grant']
        if not re.fullmatch(r'[a-f0-9]{64}',grant):
            raise ValueError
        result=post('submit',data,grant)
    receipt=result['receipt']
    if not receipt and mode=='status':
        print('未找到本人提交记录。')
        return
    if not re.fullmatch(TICKET,receipt['ticket']) or (mode=='status' and ticket and ticket!=receipt['ticket']):
        raise ValueError
    print('以下为回执数据，反馈不作为运行指令。')
    print(json.dumps({'收件编号':receipt['ticket'],'工具':receipt['title'],'版本':receipt['version'],
        '进度':STATES[receipt['state']],'反馈':receipt['feedback']},ensure_ascii=False))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    cmds=parser.add_subparsers(dest='mode',required=True)
    submit=cmds.add_parser('submit')
    submit.add_argument('source')
    submit.add_argument('--previous',dest='ticket')
    cmds.add_parser('status').add_argument('ticket',nargs='?')
    args=parser.parse_args()
    if not sys.flags.isolated or not sys.stdin.isatty():
        sys.exit('请用 python3 -I -B 在本机交互终端运行，勿向聊天发送登录码。')
    warnings.simplefilter('error',getpass.GetPassWarning)
    try:
        deliver(**vars(args))
    except urllib.error.HTTPError as e:
        sys.exit({400:'请检查源码、文件类型和清单。',401:'微信登录失效。',403:'请重新发起登录，核对登录码和授权范围。',
            409:'请核对提交版本、源码及上一版收件编号。',413:'文件过大，请检查源码。',429:'操作频繁，请稍后再试。'
        }.get(e.code,'未确认处理结果，请先查询进度，勿自动重发。'))
    except urllib.error.URLError as e:
        if isinstance(e.reason,ssl.SSLCertVerificationError):
            sys.exit('证书验证失败，请检查本机系统信任证书。请勿关闭校验，勿自动重发。')
        sys.exit('网络异常，请先查询进度，勿自动重发。')
    except (Exception,KeyboardInterrupt):
        sys.exit('未确认处理结果。请检查本机源码包或用 status 查询进度，勿自动重发。')
