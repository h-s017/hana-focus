import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium,request} from 'playwright';
const cfg=JSON.parse(await readFile('/tmp/hana-hq-local-env.json','utf8'));
const user=JSON.parse(await readFile('/tmp/hana-relationship-browser-owner.json','utf8'));
const transport=await request.newContext(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{});
const browser=await chromium.launch({headless:true,executablePath:process.env.HANA_TEST_CHROMIUM||undefined});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const cache=new Map();
  await page.route('https://cdn.jsdelivr.net/**',async route=>{
    const url=route.request().url();
    if(!cache.has(url)){
      const r=await transport.get(url);assert.equal(r.status(),200);
      cache.set(url,{body:await r.body(),headers:r.headers(),status:r.status()});
    }
    await route.fulfill(cache.get(url));
  });
  const root=page.locator('.relationship-intelligence');
  const path='/workspace.html#relationship-intelligence';
  const signIn=()=>page.evaluate(async ({email,password})=>{
    const {db}=await import('/js/office-client.mjs');
    const {error}=await db.auth.signInWithPassword({email,password});
    if(error)throw Error('Isolated Auth browser login failed');
  },user);
  await page.goto(cfg.url+'/index.html#relationship-intelligence',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'登入以開啟人物情報'}).waitFor();
  assert.equal(await root.isVisible(),false);
  await page.goto(cfg.url+path,{waitUntil:'domcontentloaded'});
  await page.locator('nav.tiles [data-view=relationship-intelligence]').click();
  await signIn();
  const daily=page.locator('#hana-daily-agenda');
  if(await daily.isVisible())await daily.getByRole('button',{name:'關閉今日待辦',exact:true}).click();
  await root.getByRole('heading',{name:'保存接觸資料'}).waitFor();
  assert.equal(await root.getByText('這個工作區目前沒有接觸資料。').isVisible(),true);
  await root.getByRole('button',{name:'新增人物',exact:true}).click();
  await root.getByLabel('人物名稱').fill('合成｜企業採購窗口');
  await root.getByLabel('產業',{exact:true}).fill('生活香氛');
  await root.getByLabel('潛在企業客戶',{exact:true}).check();
  await root.getByRole('button',{name:'保存人物'}).click();
  await root.getByRole('heading',{name:'人物與企業資料庫'}).waitFor();
  await root.getByRole('button',{name:'核定戰略',exact:true}).click();
  await root.getByLabel('版本名稱').fill('合成核定戰略');
  await root.getByLabel('核定的經營重點').fill('合成測試情境：優先核對樣品測試及供貨週期。');
  await root.getByLabel('本人確認此版本可作為 HQ 商務分析基準').check();
  await root.getByRole('button',{name:'核定新版本'}).click();
  await root.getByText(/使用中｜合成核定戰略/).waitFor();
  await root.getByRole('button',{name:'快速投餵',exact:true}).click();
  await root.getByLabel('紀錄名稱').fill('合成｜企業香氛開發初談');
  await root.getByLabel('來源文字').fill('合成紀錄：企業買家詢問香氛商品試樣和每季補貨。');
  await root.locator('input[type=file]').setInputFiles([
    {name:'合成對話.txt',mimeType:'text/plain',buffer:Buffer.from('合成對話：安排試樣會議。')},
    {name:'合成名片.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXxkAAAAASUVORK5CYII=','base64')},
  ]);
  await root.getByRole('button',{name:'保存，稍後分析'}).click();
  await root.getByRole('heading',{name:'確認人物或企業'}).waitFor();
  await root.getByRole('combobox',{name:'人物',exact:true}).selectOption({label:'合成｜企業採購窗口'});
  await root.getByRole('button',{name:'確認歸屬',exact:true}).click();
  await root.getByText(/已確認歸屬/).first().waitFor();
  await root.getByLabel('核准將經遮蔽的商務內容傳給已啟用的 OpenAI 模型').check();
  await root.getByLabel('若有 PDF 或圖片，核准原檔傳給 OpenAI 辨識').check();
  await root.getByRole('button',{name:'執行商務關係分析'}).click();
  await root.getByRole('heading',{name:'分析版本'}).waitFor();
  await root.getByText(/商務關係分析 · 20/).click();
  const summary=root.getByText('人物及企業摘要',{exact:true});
  await summary.click();
  const section=summary.locator('..');
  await section.getByText(/原始文字 · 段落/).click();
  await section.locator('blockquote').filter({hasText:'合成紀錄'}).waitFor();
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:950});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
  }
  await page.screenshot({path:'test-artifacts/relationship-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await root.getByRole('button',{name:'管理看板'}).click();
  await root.getByText(/待審核合作建議/).click();
  await page.screenshot({path:'test-artifacts/relationship-mobile.png',fullPage:true});
  await page.reload({waitUntil:'domcontentloaded'});
  await root.getByRole('button',{name:'人物與企業',exact:true}).click();
  await root.getByText('合成｜企業採購窗口 · 待整理',{exact:true}).click();
  await root.getByText('接觸時間軸',{exact:true}).click();
  await root.getByRole('button',{name:'合成｜企業香氛開發初談',exact:true}).click();
  await root.getByRole('heading',{name:'分析版本'}).waitFor();
  await page.locator('nav.tiles [data-view=church]').click();
  await root.waitFor({state:'hidden'});
  assert.equal(await root.getByText('合成｜企業香氛開發初談',{exact:true}).count(),0);
  await page.locator('nav.tiles [data-view=relationship-intelligence]').click();
  await root.getByRole('heading',{name:'人物情報',exact:true}).waitFor();
  await page.locator('#office-logout').click();
  await page.locator('#office-private').waitFor({state:'hidden'});
  assert.equal(await page.getByText('合成｜企業香氛開發初談',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  await writeFile('test-artifacts/relationship-browser.json',JSON.stringify({
    passed:true,viewports:[320,390,1280],auth:'real isolated Supabase',storage:'real isolated Supabase',
    model:'synthetic contract fixture',scenarios:['anonymous gate','phone multi-attachment intake','manual assignment',
      'saved report and evidence','directory timeline reload','church isolation','sign out and DOM cleanup'],
  },null,2));
  console.log('PASS isolated browser evidence: mobile intake, desktop report, evidence, reload and logout');
}finally{await browser.close();await transport.dispose();}
