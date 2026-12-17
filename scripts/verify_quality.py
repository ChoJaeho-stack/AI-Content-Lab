"""Fresh local Docker project. Never uses a pre-existing member database."""
import re
import socket
import subprocess
from urllib.error import HTTPError
import verify_deployment_stage7 as qa

qa.stack.extend(['-f','compose.quality.yaml'])
qa.env.update(LAB_WEB_IMAGE='lab-public9-web:final', LAB_AI_IMAGE='lab-public9-ai:final')

def catalog():
    for kind,size in [('movie',6),('tv',12),('webtoon',30)]:
        page=qa.api('/api/contents/search?sort=title&type='+kind)
        assert page['totalElements']==size
        ids=qa.sql("SELECT id FROM contents WHERE type='"+kind+"' ORDER BY title, id, type LIMIT 20")
        assert [x['id'] for x in page['content']]==list(map(int,ids.split()))
        first=page['content'][0]
        path=f"/api/contents/{kind}/{first['id']}"
        assert qa.api(path)['title']==first['title']
        related=qa.api(path+'/similar')
        assert related and len(related)<=6
        assert all((x['type'],x['id'])!=(kind,first['id']) for x in related)
    assert qa.api('/api/contents/search?keyword=zz-no-hit-888')['totalElements']==0
    for route,status in [('/api/contents/search?page=bad',400),('/api/contents/movie/999999999999',404),('/api/me',401),('/api/history',401)]:
        try:
            qa.api(route)
        except HTTPError as error:
            assert error.code==status,(route,error.code)
        else:
            raise AssertionError('Unexpected access')
    print('catalog + errors OK',flush=True)

def one_pass(capture):
    catalog()
    before=qa.records()
    revoked=int(qa.sql('SELECT COUNT(*) FROM revoked_auth_tokens'))
    child={k:v for k,v in qa.env.items() if not k.startswith('LAB_')}
    child.update(LAB_QUALITY='1',LAB_QUALITY_CAPTURE=str(int(capture)))
    p=subprocess.run(['node','scripts/deployment_stage7_browser.mjs',qa.origin],env=child,
                     capture_output=True,timeout=360)
    if p.returncode or b'PASS quality' not in p.stdout:
        print('Chrome failed',re.findall(rb'Browser check timed out: [A-Za-z0-9 ]+|AssertionError|CDP timeout|Error: [A-Za-z ]+|mjs:\d+:\d+',p.stderr)[-8:],qa.records(),flush=True)
        raise RuntimeError('Chrome failed')
    after=qa.records()
    assert [a-b for a,b in zip(after,before)]==[1,0,3,1],after
    assert int(qa.sql('SELECT COUNT(*) FROM revoked_auth_tokens'))==revoked+1
    assert qa.sql('SELECT COUNT(*) FROM recommendation_history WHERE member_id=(SELECT MAX(id) FROM members)')=='3'
    assert int(qa.redis('DBSIZE'))>0
    print('Chrome + DB OK',after,flush=True)

def main():
    with socket.socket() as s:
        s.bind(('127.0.0.1',18087))
    if qa.call(qa.docker+['volume','ls','--quiet','--filter','name='+qa.project]) or qa.call(qa.docker+['ps','-aq','--filter','label=com.docker.compose.project='+qa.project]):
        raise RuntimeError('Namespace already exists')
    qa.compose('config','--quiet')
    print('project',qa.project,flush=True)
    try:
        qa.compose('up','-d','--no-build','--pull','never',timeout=480)
        qa.healthy()
        assert qa.records()==[0,0,0,0]
        one_pass(capture=True)
        one_pass(capture=False)
        calls=qa.compose('logs','--no-color','ai').count('POST /recommend HTTP/1.1" 200')
        print('AI successes',calls,flush=True)
        assert calls>=6
    finally:
        qa.compose('down',timeout=240)
        print('QA stopped, volume retained',flush=True)

if __name__=='__main__':
    main()
