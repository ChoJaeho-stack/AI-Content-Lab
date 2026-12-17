import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const origin = process.argv[2];
const chrome = process.argv[3] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
assert.equal(origin,'http://127.0.0.1:18087','Use only the isolated deployment QA site');
const expectedCount = 30;
assert(Number.isInteger(expectedCount) && expectedCount >= 10 && expectedCount <= 30);
const health = await fetch(`${origin}/api/webtoons?page=1&size=50`);
assert.equal(health.status, 200);
const catalog = await health.json();
assert.equal(catalog.length, expectedCount);
assert(catalog.every(item => item.poster_url == null));
assert(catalog.every(item => item.sourceProvider === 'contentlab_demo_fictional'));

const tempRoot = resolve(tmpdir());
const profile = await mkdtemp(join(tempRoot, 'contentlab-webtoon-demo-chrome-'));
const browser = spawn(chrome, ['--headless','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
  '--remote-allow-origins=*',
  `--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--disable-background-networking',
  '--disable-component-update','--disable-sync','--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','about:blank'],
  {stdio:'ignore',windowsHide:true});
let socket, sessionId;
const errors = [];
let successfulRecommendations = 0;
let sequence = 0;
const pending = new Map();
function command(method, params={}, session=sessionId) {
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},30000);
    pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject});
    socket.send(JSON.stringify({id,method,params,...(session?{sessionId:session}:{})}));
  });
}

try {
  let endpoint;
  for (let attempt=0;attempt<150;attempt++) {
    try {
      const active=await readFile(join(profile,'DevToolsActivePort'),'utf8');
      const [port,path]=active.trim().split(/\r?\n/);
      const ready=await fetch(`http://127.0.0.1:${port}/json/version`,{signal:AbortSignal.timeout(500)});
      if(!ready.ok)throw new Error('DevTools endpoint not ready');
      endpoint=`ws://127.0.0.1:${port}${path}`; break;
    } catch { if (browser.exitCode!==null) throw new Error('Chromium exited before startup'); await delay(100); }
  }
  assert(endpoint,'Chromium debugging endpoint unavailable');
  socket=new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const item=pending.get(message.id); pending.delete(message.id);
      if(message.error)item.reject(new Error('CDP command failed'));else item.resolve(message.result);
      return;
    }
    if(message.method==='Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if(message.method==='Runtime.consoleAPICalled' && message.params.type==='error') errors.push('browser console error');
    if(message.method==='Network.responseReceived') {
      const url=new URL(message.params.response.url);
      if(url.origin===origin && url.pathname==='/api/recommend' && message.params.response.status===200)
        successfulRecommendations++;
    }
  });
  const {targetId}=await command('Target.createTarget',{url:'about:blank'},null);
  ({sessionId}=await command('Target.attachToTarget',{targetId,flatten:true},null));
  await command('Runtime.enable'); await command('Page.enable'); await command('Network.enable');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await command('Page.navigate',{url:origin});
  const evaluate=async expression=>{
    const reply=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    assert(!reply.exceptionDetails,'Browser page action threw an exception'); return reply.result.value;
  };
  const wait=async(expression,label)=>{
    for(let i=0;i<250;i++){if(await evaluate(expression))return;await delay(100);}
    throw new Error(`Browser check timed out: ${label}`);
  };
  const click=async selector=>{
    const result=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)return false;e.click();return true})()`);
    assert(result,`Missing browser control: ${selector}`);
  };
  const fill=async(id,value)=>evaluate(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await wait("document.readyState==='complete' && document.querySelector('#navExplore')",'page load');

  await click('#navExplore'); await fill('searchType','webtoon');
  await click('#searchForm button[type=submit]');
  const firstPageCount = Math.min(20, expectedCount);
  await wait(`document.querySelectorAll('#exploreGrid .tile').length===${firstPageCount}`,'first demo catalog page');
  assert((await evaluate("document.querySelector('#webtoonCatalogNotice')?.textContent"))?.includes('시연용 가상 작품'),'fictional catalog notice is visible');
  async function checkCovers(count) {
    await wait(`document.querySelectorAll('#exploreGrid .webtoon-generated-cover').length===${count}`,'rendered webtoon covers');
    const visible=await evaluate(`[...document.querySelectorAll('#exploreGrid .tile')].every(tile=>{
      const cover=tile.querySelector('.webtoon-generated-cover[role=img]');
      return cover?.offsetWidth>0 && cover.offsetHeight>0 && cover.dataset.theme &&
        cover.getAttribute('aria-label').includes(tile.querySelector('.tile-title').textContent);
    })`);
    assert(visible,'cover layout and accessible title');
  }
  await checkCovers(firstPageCount);
  if (process.env.LAB_QUALITY_CAPTURE === '1') {
    const {captureGuest} = await import('./quality_browser.mjs');
    await captureGuest({evaluate, command});
  }
  if(expectedCount>firstPageCount) {
    await click('#nextPage');
    await checkCovers(expectedCount-firstPageCount);
  }
  await fill('searchKeyword','달빛 우체국'); await click('#searchForm button[type=submit]');
  await wait("document.querySelectorAll('#exploreGrid .tile').length===1",'search first demo work');
  const openFirstDetail = await evaluate(`(()=>{const tile=[...document.querySelectorAll('#exploreGrid .tile')].find(item=>item.querySelector('.tile-title')?.textContent==='[가상 웹툰] 달빛 우체국');if(!tile)return false;tile.querySelector('.poster')?.click();return true})()`);
  assert(openFirstDetail,'first demo work must be present on the first catalog page');
  await wait("!document.querySelector('#detailView').hidden && document.querySelector('#detailContent .webtoon-generated-cover')?.offsetWidth>0",'first webtoon detail');
  assert(await evaluate("document.querySelector('#detailContent .webtoon-cover-title')?.textContent.includes('달빛 우체국')"));
  await click('#detailBack'); await wait("document.querySelector('#detailView').hidden",'return to catalog');

  const email=`webtoon-browser-${randomBytes(8).toString('hex')}@example.invalid`;
  const password=randomBytes(20).toString('base64url');
  await click('#clRegister'); await fill('clRegisterNickname','웹툰 브라우저 QA');
  await fill('clRegisterEmail',email); await fill('clRegisterPassword',password);
  await click('#clRegisterForm button[type=submit]');
  await wait("!document.querySelector('#clLoginForm').hidden",'registration');
  await fill('clLoginPassword',password); await click('#clLoginForm button[type=submit]');
  await wait("!document.querySelector('#clFavorites').hidden",'login');
  await click('#navAnalyze'); await fill('contentType','webtoon');
  const legacyTypes = await evaluate(`({recommendation:[...document.querySelector('#contentType').options].map(option=>option.value),search:[...document.querySelector('#searchType').options].map(option=>option.value)})`);
  assert(['movie','drama','variety'].every(type=>legacyTypes.recommendation.includes(type)),'legacy recommendation categories remain available');
  assert(['movie','tv'].every(type=>legacyTypes.search.includes(type)),'legacy movie and TV search filters remain available');
  for (const type of ['movie','drama','variety']) {
    await fill('contentType',type);
    assert(await evaluate("document.querySelector('#webtoonSurvey').hidden"),`${type} must not show the webtoon-only survey`);
  }
  await fill('contentType','webtoon');
  assert(await evaluate("!document.querySelector('#webtoonSurvey').hidden"),'webtoon survey returns when webtoon is selected');
  await fill('tasteGenres','판타지'); await fill('tasteStory','모험');
  await fill('tasteMood','희망'); await fill('tastePacing','빠름');
  await click('#recommendButton');
  await wait("!document.querySelector('#results').hidden && document.querySelectorAll('#result .tile').length===5",'webtoon TOP 5');
  const cards=await evaluate(`(async()=>{
    const values=[];
    for(const card of document.querySelectorAll('#result .tile')){
      const image=card.querySelector('.webtoon-generated-cover');
      values.push({title:card.querySelector('h3')?.textContent,reason:card.querySelector('.reason')?.textContent,
        score:card.querySelector('.score')?.textContent,width:image.offsetWidth});
    }
    return {heading:document.querySelector('#result h2')?.textContent,cards:values};
  })()`);
  assert.equal(cards.heading,'웹툰 추천 TOP 5');
  assert.equal(cards.cards.length,5); assert(cards.cards.every(card=>card.title.startsWith('[가상 웹툰]')&&card.reason&&/(%|미산정)/.test(card.score)&&card.width>0));
  assert(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'mobile layout overflows');
  await click('#result .recommendation-detail');
  await wait("document.querySelector('#detailContent .detail-card .webtoon-generated-cover')?.offsetWidth>0",'detail poster');
  assert((await evaluate("document.querySelector('#detailContent .webtoon-demo-notice')?.textContent"))?.includes('실제 네이버웹툰 작품이 아닙니다'),'fictional detail notice is visible');
  const pickedTitle = cards.cards[0].title;
  await click('#detailContent .cl-favorite-btn');
  await wait("document.querySelector('#detailContent .cl-favorite-btn')?.textContent.includes('찜 취소')",'favorite saved');
  await click('#detailContent [data-webtoon-rating-key][data-rating="1"]');
  await wait("document.querySelector('#detailContent [data-webtoon-rating-key][data-rating=\"1\"]')?.getAttribute('aria-pressed')==='true'",'rating saved');
  await click('#detailBack');
  await wait("document.querySelector('#detailView').hidden",'back to recommendations');
  await click('#clFavorites');
  await wait("!document.querySelector('#clFavoritesModal').hidden && document.querySelector('#clFavoritesList').textContent.includes("+JSON.stringify(pickedTitle)+")",'favorite displayed');
  await click('#clFavoritesModal');
  await click('#clHistory');
  await wait("document.querySelector('#clHistoryList').textContent.includes("+JSON.stringify(pickedTitle)+")",'recommendation history displayed');
  await click('#clCloseHistory');
  await command('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  assert(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'desktop layout overflows');
  assert.equal(errors.length,0,`Browser console or runtime errors: ${errors.join(', ')}`);
  assert(successfulRecommendations>0,'Spring recommendation response');
  if (process.env.LAB_QUALITY === '1') {
    const {checkMember} = await import('./quality_browser.mjs');
    await checkMember({evaluate, click, fill, wait, command});
  }
  console.log(JSON.stringify({catalogCovers:expectedCount,
    recommendations:cards.cards.length,recommendationPosters:cards.cards.length,detail:'pass',favorite:'pass',rating:'pass',history:'pass',responsive:'pass',browserErrors:errors.length}));
} finally {
  if(socket){await command('Browser.close',{},null).catch(()=>{});socket.close();}
  if(browser.exitCode===null)browser.kill();
  const resolvedProfile = resolve(profile);
  assert.equal(dirname(resolvedProfile),tempRoot,'Refusing to remove a browser profile outside the temporary directory');
  assert.match(basename(resolvedProfile),/^contentlab-webtoon-demo-chrome-/,'Refusing to remove an unexpected browser profile');
  await rm(resolvedProfile,{recursive:true,force:true}).catch(()=>{});
}
