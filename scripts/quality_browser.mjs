import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';

export async function captureGuest({evaluate,command}) {
  await mkdir('docs/quality/screenshots',{recursive:true});
  for (const [name,width,height,mobile] of [['catalog',1440,980,false],['mobile',390,844,true]]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1.5,mobile});
    await evaluate("window.scrollTo(0,0);true");
    await delay(800);
    assert(await evaluate("document.querySelector('#clUserLabel').hidden && document.querySelector('#exploreGrid .webtoon-generated-cover')!==null && document.documentElement.scrollWidth<=innerWidth"));
    const {data}=await command('Page.captureScreenshot',{format:'png'});
    await writeFile('docs/quality/screenshots/'+name+'.png',Buffer.from(data,'base64'));
  }
}

export async function checkMember({evaluate,click,fill,wait,command}) {
  await click('#clFavorites');
  await wait("document.querySelector('#clFavoritesList [data-favorite-remove-key]')",'favorite action');
  await click('#clFavoritesList [data-favorite-remove-key]');
  await wait("!document.querySelector('#clFavoritesList [data-favorite-remove-key]')",'favorite deletion');
  await click('#clFavoritesModal');
  assert.equal(await evaluate("fetch('/api/favorites').then(r=>r.json()).then(v=>v.length)"),0);
  for (const [type,title,prefix] of [['movie','[가상 영화] 별빛 우체부','[가상 영화]'],['drama','[가상 드라마] 골목의 작은 서점','[가상 드라마]']]) {
    await click('#navAnalyze');
    await fill('contentType',type);
    await fill('liked',title);
    await click('#recommendButton');
    await wait("!document.querySelector('#results').hidden && [...document.querySelectorAll('#result .tile-title')].some(t=>t.textContent.startsWith("+JSON.stringify(prefix)+"))",type+' recommendation');
    assert(!await evaluate("Array.from(document.querySelectorAll('#result .tile-title'),e=>e.textContent).includes("+JSON.stringify(title)+")"));
  }
  await click('#navExplore');
  await fill('searchKeyword','');
  await fill('searchType','movie');
  await fill('searchSort','title');
  await wait("document.querySelectorAll('#exploreGrid .tile').length===6",'movie filter');
  assert(await evaluate(`(async()=>{
    const page=await (await fetch('/api/contents/search?type=movie&sort=title&page=0&size=20')).json();
    return JSON.stringify(page.content.map(x=>x.title))===JSON.stringify([...document.querySelectorAll('#exploreGrid .tile-title')].map(x=>x.textContent));
  })()`));
  await click('#exploreGrid .poster');
  await wait("!document.querySelector('#detailView').hidden && document.querySelectorAll('#detailContent .similar-grid .tile').length>0",'movie similar');
  await click('#detailBack');
  await fill('searchType','tv');
  await wait("document.querySelectorAll('#exploreGrid .tile').length===12",'tv filter');
  await click('#exploreGrid .poster');
  await wait("document.querySelectorAll('#detailContent .similar-grid .tile').length>0",'tv similar');
  await click('#detailBack');
  await fill('searchKeyword','zz-no-hit-888');
  await click('#searchForm button[type=submit]');
  await wait("document.querySelector('#searchStatus').textContent.includes('검색 결과가 없습니다')",'empty results');
  await evaluate("window.alert=()=>{};true");
  await click('#clLogout');
  await wait("document.querySelector('#clLogout').hidden",'logout');
  assert.equal(await evaluate("fetch('/api/me').then(r=>r.status)"),401);
  console.log('PASS quality');
}
