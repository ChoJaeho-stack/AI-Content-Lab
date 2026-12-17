"""Isolated production Compose rehearsal, run from the repository root on Windows."""
import base64
import hashlib
import json
import os
import re
import secrets
import socket
import subprocess
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import ProxyHandler, build_opener

from dotenv import dotenv_values

project='lab7qa'+secrets.token_hex(6)
origin='http://127.0.0.1:18087'
docker=['docker','--context','desktop-linux']
client=build_opener(ProxyHandler({}))
env={k:v for k,v in os.environ.items() if k.upper() in (
    'PATH','USERPROFILE','SYSTEMROOT','LOCALAPPDATA','APPDATA','TEMP','TMP','WINDIR','COMSPEC','PROGRAMDATA','PROGRAMFILES')}
jwt=os.environ.get('JWT_SECRET') or dotenv_values('.env',interpolate=False).get('JWT_SECRET')
if not jwt or len(base64.b64decode(jwt,validate=True))<32:
    raise SystemExit('Existing JWT signing key required')
env.update(LAB_DB_PASSWORD=secrets.token_hex(25),LAB_ROOT_PASSWORD=secrets.token_hex(25),
           LAB_JWT_SECRET=jwt,LAB_WEB_IMAGE=os.environ.get('LAB_WEB_IMAGE','lab-public9-web:final'),
           LAB_AI_IMAGE=os.environ.get('LAB_AI_IMAGE','lab-public9-ai:final'),
           LAB_PORT='18087',COMPOSE_DISABLE_ENV_FILE='1')
base=docker+['compose','-p',project,'-f','compose.production.yaml']
stack=base+['-f','compose.production-qa.yaml']

def call(args,timeout=180):
    p=subprocess.run(args,env=env,capture_output=True,timeout=timeout)
    if p.returncode:
        hints=re.findall(rb'(?i)unhealthy|timeout|port is already allocated|not found|permission denied|access denied|failed to start|exited|invalid|missing|unavailable|refused|unknown flag',p.stderr)
        raise RuntimeError('Docker operation failed '+str(hints[-5:]))
    return p.stdout.decode('utf8','replace').strip()

def compose(*args,timeout=180):
    return call(stack+list(args),timeout)

def sql(statement):
    assert statement.startswith('SELECT ')
    return compose('exec','-T','db','sh','-ec',
        'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -N -B -u catalog_app -h127.0.0.1 contentlab -e "$1"',
        'query',statement)

def redis(*args):
    return compose('exec','-T','redis','redis-cli','--raw',*args)

def api(path):
    with client.open(origin+path,timeout=30) as res:
        assert res.status==200
        return json.load(res)

def statuses():
    states={}
    for line in compose('ps','-a','--format','json').splitlines():
        obj=json.loads(line)
        states[obj['Service']]=obj.get('Health') or obj['State']
    return states

def healthy():
    deadline=time.monotonic()+420
    previous=None
    while time.monotonic()<deadline:
        states=statuses()
        if previous!=states:
            print('states',states,flush=True)
            previous=states
        if len(states)==4 and all(x=='healthy' for x in states.values()):
            return
        if 'exited' in states.values():
            break
        time.sleep(6)
    raise RuntimeError('Missing healthy service')

def check():
    for route in ['/actuator/prometheus','/actuator/env','/api/me']:
        try:
            api(route)
            raise RuntimeError('Unexpected access')
        except HTTPError as e:
            assert e.code in (401,403,404)
    expected=sql('SELECT id FROM contents WHERE is_excluded=0 ORDER BY popularity DESC,id,type LIMIT 20')
    page=api('/api/contents/search?page=0&size=20&sort=popularity')
    assert page['totalElements']==30
    assert [x['id'] for x in page['content']]==list(map(int,expected.split()))
    assert all(x['type']=='webtoon' for x in page['content'])
    assert len(api('/api/webtoons?page=1&size=50'))==30
    key='contentlab:catalog:v1:search:all:all:popularity:0:20:'
    for _ in range(20):
        assert api('/api/contents/search')==page
        ttl=int(redis('TTL',key))
        if ttl>0:
            break
        time.sleep(1)
    assert 0<ttl<=60
    print('catalog 30, SQL order 20, protected routes, Redis TTL',ttl,flush=True)
    return hashlib.sha256(json.dumps(page,sort_keys=True).encode()).digest()

def records():
    tables=['members','favorites','recommendation_history','member_content_feedback']
    return list(map(int,sql('SELECT '+','.join('(SELECT COUNT(*) FROM '+t+')' for t in tables)).split()))

def browser():
    p=subprocess.run(['node','scripts/deployment_stage7_browser.mjs',origin],
                     env={**env,'CONTENTLAB_DEMO_EXPECTED_COUNT':'30','LAB_JWT_SECRET':'','LAB_ROOT_PASSWORD':'','LAB_DB_PASSWORD':''},
                     capture_output=True,timeout=300)
    if p.returncode:
        print('Chrome check',re.findall(rb'Browser check timed out: [A-Za-z0-9 ]+|AssertionError|CDP timeout|Error: [A-Za-z ]+|mjs:\d+:\d+',p.stderr)[-6:],flush=True)
        raise RuntimeError('Chrome check failed')
    print('Chrome OK',flush=True)

def main():
    if not Path('compose.production-qa.yaml').exists():
        raise SystemExit('Run in repository root')
    with socket.socket() as s:
        s.bind(('127.0.0.1',18087))
    if call(docker+['volume','ls','--quiet','--filter','name='+project]) or call(docker+['ps','-aq','--filter','label=com.docker.compose.project='+project]):
        raise RuntimeError('Namespace already exists')
    call(base+['config','--quiet'])
    compose('config','--quiet')
    print('project',project,'configs OK',flush=True)
    try:
        compose('up','-d','--no-build','--pull','never',timeout=480)
        healthy()
        assert records()==[0,0,0,0]
        first=check()
        browser()
        before=records()
        print('rows',before,flush=True)
        assert before==[1,1,1,1]
        compose('restart','db','redis','ai','web',timeout=300)
        healthy()
        assert redis('DBSIZE')=='0'
        print('Redis cold after restart',flush=True)
        assert records()==before and check()==first
        browser()
        after=records()
        print('rows after restart + second browser',after,flush=True)
        assert after==[2,2,2,2] and check()==first
        calls=compose('logs','--no-color','ai').count('POST /recommend HTTP/1.1" 200')
        print('FastAPI 200 recommendations',calls,flush=True)
        assert calls>=2
    except Exception:
        print(statuses(),flush=True)
        for service in ['web','ai','db']:
            raw=compose('logs','--no-color','--tail','150',service)
            print(service,re.findall(r'\w+Exception|ERROR \d+|OutOfMemoryError|Permission denied|Unknown column|Access denied|Read-only file system|POST /recommend HTTP/1.1" \d+',raw)[-8:],flush=True)
        raise
    finally:
        compose('down',timeout=240)
        print('QA stopped. Named volume retained.',flush=True)

if __name__=='__main__':
    main()
