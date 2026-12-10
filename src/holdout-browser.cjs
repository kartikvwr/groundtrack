const {chromium} = require("playwright");
const assert = require("node:assert/strict");

async function main() {
  const [url, clip] = process.argv.slice(2);
  assert.ok(url && clip, "Supply the app URL and the MDN flower.mp4 fixture path.");
  const browser = await chromium.launch({channel:process.env.GROUNDTRACK_CHROMIUM_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error=>errors.push(error.message));
    await page.goto(url);
    await page.locator("#workspace").waitFor();
    await page.getByRole("button",{name:"Upload video"}).click();
    await page.locator("#uploadFile").setInputFiles(clip);
    const started = Date.now();
    await page.getByRole("button",{name:"Analyze clip"}).click();
    await page.getByRole("status").filter({hasText:/6 frames analyzed/}).waitFor({timeout:160000});
    const elapsed = (Date.now()-started)/1000;
    console.log(await page.locator("#uploadSummary").innerText(), "Analysis wall time",elapsed,"s");
    const rows = await page.locator("#uploadRows button").allTextContents();
    assert.equal(rows.length,6);
    await page.getByRole("button",{name:"Ask the Investigator"}).click();
    async function ask(question) {
      await page.locator("#ivQuery").fill(question);
      await page.getByRole("button",{name:"Investigate",exact:true}).click();
      if(await page.locator("#ivMore").isVisible()) await page.locator("#ivMore").click();
      return page.locator(".ivCard .stripId").allTextContents();
    }
    const ids = indices=>indices.map(i=>"Upload · F"+String(i+1).padStart(3,"0"));
    const negative = rows.map((row,i)=>/person|people/i.test(row)?null:i).filter(i=>i!==null);
    for(const [question,seconds] of [
      ["Which frames show no person during the last 5 seconds?",[1,2,3,4,5]],
      ["Show me frames without pedestrians from 2s to 5s.",[2,3,4,5]],
      ["Which frames contain no person in seconds 2-5?",[2,3,4,5]]
    ]) {
      assert.deepEqual(await ask(question),ids(seconds.filter(i=>negative.includes(i))),question);
    }
    const scoped=await ask("What did the camera see from 2s to 5s?");
    assert.ok(scoped.length>0 && scoped.every(id=>ids([2,3,4,5]).includes(id)));
    await page.locator(".ivCard").first().click();
    assert.ok(await page.locator("#eBody img").evaluate(img=>img.complete && img.naturalWidth>0));
    await page.keyboard.press("Escape");
    assert.deepEqual(await ask("Which objects were visible at 00:00:02.5?"),[]);
    assert.match(await page.locator("#ivTitle").innerText(),/clarify the time window/);
    assert.deepEqual(errors,[]);
    console.log("Unseen flower upload passed five free-text questions and evidence inspection.");
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
