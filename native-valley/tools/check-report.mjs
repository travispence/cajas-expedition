import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {access,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const url=pathToFileURL(resolve(process.argv[2]??'dist/Comparison','index.html')).href;
const folder=process.argv[3]??'runs/report-qa';
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const [width,height] of [[1440,900],[390,844],[320,640],[1024,768]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const problems=[];
    page.on('pageerror',e=>problems.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))problems.push(r.url())});
    page.on('console',m=>{if(m.type()==='error')problems.push(m.text())});
    await page.goto(url);
    const shot=async state=>{
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
      assert.equal(await page.locator('#missing').isVisible(),false);
      const layout=await page.evaluate(()=>{
        const {width:w,height:h,top}=document.getElementById('stage').getBoundingClientRect();
        const small=[...document.querySelectorAll('button,select,a')].filter(el=>el.getBoundingClientRect().height&&el.getBoundingClientRect().height<43);
        return {overflow:document.documentElement.scrollWidth-innerWidth,
          share:Math.round(100*w*Math.min(h,innerHeight-top)/(innerWidth*innerHeight)),top,
          clipped:document.querySelector('#tablewrap').scrollWidth>document.querySelector('#tablewrap').clientWidth+1,
          small:small.map(a=>a.textContent)};
      });
      console.log(width,state,JSON.stringify(layout));
      assert.equal(layout.overflow,0);assert.equal(layout.clipped,false);assert.deepEqual(layout.small,[]);
      await page.screenshot({path:folder+'/'+width+'-'+state+'.png'});
    };
    await shot('initial');
    assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('#stationRows button').count(),7);
    const bounds=await page.locator('#stage').boundingBox();
    await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);
    await page.mouse.down();
    await page.mouse.move(bounds.x+bounds.width*.24,bounds.y+bounds.height*.5,{steps:6});
    await page.mouse.up();
    assert(Math.abs(Number(await page.inputValue('#wipe'))-24)<2);
    await page.locator('#wipe').focus();
    await page.keyboard.press('End');
    assert.equal(await page.inputValue('#wipe'),'100');
    assert.equal(await page.locator('#webTag').isVisible(),false);
    await page.keyboard.press('Home');
    assert.equal(await page.inputValue('#wipe'),'0');
    assert.equal(await page.locator('#rustTag').isVisible(),false);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.inputValue('#wipe'),'1');
    await page.evaluate(()=>{const w=document.querySelector('#wipe');w.value=50;w.dispatchEvent(new Event('input'));});
    await page.click('#prev');
    assert.equal(await page.innerText('#station'),'Laguna Llaviucu');
    await page.click('#next');
    assert.equal(await page.innerText('#station'),'Laguna Mamamag');
    for(let i=0;i<7;i++){
      await page.selectOption('#choice',{index:i});
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
      assert.equal(await page.innerText('#station'),await page.locator('#stationRows button').nth(i).innerText());
      if(i===4){
        await page.evaluate(()=>window.scrollTo(0,0));
        await shot('forest');
      }
    }
    await page.click('summary');
    const links=await page.locator('a').evaluateAll(list=>list.map(a=>a.href));
    for(const url of links){
      assert(url.startsWith('file:')&&!url.endsWith('#'),url);
      await access(new URL(url));
    }
    await page.locator('#comparison').scrollIntoViewIfNeeded();
    await page.locator('#comparison').screenshot({path:folder+'/'+width+'-method.png'});
    await page.locator('#stationRows button').nth(3).click();
    assert.equal(await page.innerText('#station'),'The descent');
    assert.equal(await page.locator('#stationRows tr[aria-current=true]').count(),1);
    assert.deepEqual(problems,[]);
    await page.close();
  }
}finally{await browser.close()}
