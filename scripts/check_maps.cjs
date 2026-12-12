// Hosted atlas smoke test. Supply a site root ending in /, including any repository prefix.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')

async function check(browser, base) {
  const page = await browser.newPage({viewport:{width:1440,height:900}})
  const errors = []
  const root = new URL(base)
  const fail = text => { console.error(text); errors.push(text) }
  let blocked = false
  page.on('pageerror', e => fail(e.stack || e.message))
  page.on('console', m => { if (m.type()==='error' && !blocked) fail(m.text().slice(0,220)) })
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(root.href)) fail(r.url())
  })
  page.on('response', r => { if (r.status()>=400) fail(r.url()) })
  const shot = async name => {
    if (process.env.ATLAS_SHOTS) await page.screenshot({path:process.env.ATLAS_SHOTS + name + '.png'})
  }
  const ready = () => page.waitForFunction(() => typeof hits!=='undefined' && hits.length && !frame && marble.naturalWidth)
  page.setDefaultTimeout(18000)
  await page.goto(root.href)
  await page.locator('.site-nav a', {hasText:/^Maps$/}).click()
  for (const code of ['wa','or','id','nw']) {
    if (code !== 'wa') await page.locator('#atlas-view nav a[data-state="'+code+'"]').click()
    await ready()
    assert.equal(await page.evaluate(()=>state),code)
    assert.equal(await page.locator('.site-nav a[aria-current]').textContent(),'Maps')
    console.log(code,await page.innerText('#count'),await page.innerText('#nrecords'))
    if (code === 'wa') await shot('wide')
    await page.selectOption('#type','Gas generation')
    await page.selectOption('#status','Operating')
    await page.locator('#list button').first().click()
    assert.match(await page.innerText('#card'),/Since \d{4}/)
    assert.match(await page.getAttribute('#card a','href'),/^https:\/\//)
    await page.click('#reset')
    await page.click('#home')
    await page.click('#tribal')
    assert.equal(await page.getAttribute('#tribal','aria-pressed'),'false')
    await page.click('#tribal')
    await page.click('[data-tab=areas]')
    await page.fill('#areaSearch', {wa:'4690R',or:'4545R',id:'2445R',nw:'4405T'}[code])
    await page.locator('#areaList [data-area]').first().click()
    assert.match(await page.innerText('#card'),/GEOID/)
    await page.click('#home')
    await page.click('[data-tab=sites]')
    await page.click('#mode')
    await page.waitForFunction(()=>!$('mode').disabled)
    console.log(code,await page.innerText('#msg'))
    assert.match(await page.innerText('#msg'),/Regional DEM/)
    await page.waitForFunction(()=>viewer.scene.globe.tilesLoaded && sat.ready && globeLayer.ready &&
      viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(...rows[0][3]))>0 && hits.length,null,{timeout:45000})
    const pos = await page.evaluate(()=>{
      const p=hits.find(h=>h.records[0][1]==='Campus' && h.y>90 && h.y<H-110)
      const b=$('map').getBoundingClientRect()
      return [b.left+p.x,b.top+p.y]
    })
    if (code === 'wa') await shot('globe')
    if (code === 'nw') await shot('region-globe')
    await page.mouse.click(...pos)
    assert.match(await page.innerText('#card'),/Campus/)
    await page.click('#close')
    await page.click('#mode')
    assert(await page.isVisible('#flat'))
    assert.deepEqual(errors,[])
  }
  await page.locator('#atlas-view nav a[href="./"]').click()
  await ready()
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>W<400 && !frame)
  await shot('phone')
  assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth && $('map').clientHeight>260))
  await page.goto(new URL('maps/credits.html',root).href)
  assert.match(await page.innerText('main'),/Tribal/)
  assert.deepEqual(errors,[])
  await page.goto(new URL('maps/',root).href)
  await ready()
  await page.route('**/height.json', route => route.abort())
  blocked = true
  await page.click('#mode')
  await page.waitForFunction(()=>$('msg').textContent.includes('unavailable'))
  assert(await page.isVisible('#flat'))
  assert.deepEqual(errors,[])
  console.log('State switching, cards, filters, terrain, imagery, mobile, guide and flat fallback passed.')
}

;(async()=>{
  const browser = await chromium.launch({channel:process.env.MAP_BROWSER || 'msedge',headless:true,
    args:['--enable-unsafe-swiftshader']})
  try { await check(browser, process.argv[2]) }
  finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
