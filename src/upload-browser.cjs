const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({channel:process.env.GROUNDTRACK_CHROMIUM_CHANNEL || undefined,headless:true});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const networkWrites = [];
    const errors = [];
    page.on("request", request => {
      if (!["GET","HEAD"].includes(request.method())) networkWrites.push(request.url());
    });
    page.on("pageerror", error => errors.push(error.message));
    const response = await page.goto(process.argv[2] || "http://127.0.0.1:48743/");
    assert.equal(response.status(),200);
    await page.getByRole("button",{name:"Upload video"}).click();
    const file = page.locator("#uploadFile");
    const clip = path.resolve(__dirname,"../dataset/originals/people.webm");
    const analyze = page.getByRole("button",{name:"Analyze clip"});
    await file.setInputFiles({name:"invalid.mp4",mimeType:"video/mp4",buffer:Buffer.from("invalid video")});
    await analyze.click();
    await page.getByRole("status").filter({hasText:"could not be decoded"}).waitFor();
    await file.setInputFiles(clip);
    await analyze.click();
    await page.getByRole("status").filter({hasText:/\d+ frames analyzed/}).waitFor({timeout:160000});
    const result = await page.locator("#uploadStatus").innerText();
    assert.match(result,/16 frames analyzed · [1-9]\d* with detections/);
    assert.equal(await page.locator("#uploadRows button").count(),16);

    await page.locator("#uploadFilter").selectOption("person");
    const observation = page.locator("#uploadRows button").filter({hasText:"00:00:07"});
    assert.match(await observation.innerText(),/person|people/);
    await observation.click();
    await page.waitForFunction(() => document.querySelector("#uploadTime").textContent === "00:00:07");
    assert.ok(await page.locator("#uploadFrame").evaluate(canvas => {
      const {width,height} = canvas;
      const image = canvas.getContext("2d").getImageData(0,0,width,height).data;
      return image.some((value,index) => index%4===0 && value===255 && image[index+1]===171 && image[index+2]===115);
    }),"Evidence canvas should contain a detection box");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole("button",{name:"Ask the Investigator"}).click();
    assert.equal(await page.locator("#ivSource").inputValue(),"uploaded-video");
    assert.match(await page.locator("#ivSource option:checked").innerText(),/people\.webm/);
    const ask = async question => {
      await page.locator("#ivQuery").fill(question);
      await page.getByRole("button",{name:"Investigate",exact:true}).click();
    };
    await ask("When did a person or truck appear?");
    assert.match(await page.locator("#ivBody").innerText(),/Person detected in \d+ frames[\s\S]+Truck/);
    await ask("Was a person visible at 00:00:07?");
    assert.match(await page.locator("#ivBody").innerText(),/Person detected in 1 frame\. 00:00:07/);
    assert.equal(await page.locator("#atlasTime").innerText(),"00:00:07");
    assert.equal(await page.locator(".ivCard").count(),1);
    await page.locator(".ivCard").click();
    assert.match(await page.locator("#eTitle").innerText(),/00:00:07/);
    assert.ok(await page.locator("#eBody img").evaluate(image=>image.complete && image.naturalWidth>0));
    assert.ok(await page.locator("#eBody .recordBox").count()>0);
    assert.match(await page.locator("#eBody").innerText(),/person · model score/);
    await page.keyboard.press("Escape");
    await ask("Which frames contain no person at 00:00:07?");
    assert.match(await page.locator("#ivBody").innerText(),/Every checked frame/);
    assert.equal(await page.locator(".ivCard").count(),0);
    await ask("Was the truck visible after 50 seconds?");
    assert.match(await page.locator("#ivTitle").innerText(),/No samples/);
    await page.locator("#ivSource").selectOption("unlinked");
    assert.match(await page.locator("#ivTitle").innerText(),/Identity unresolved/);
    await page.locator("#ivSource").selectOption("uploaded-video");
    assert.match(await page.locator("#ivStatus").innerText(),/YOLO frame evidence/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await page.getByRole("button",{name:"Upload video"}).click();
    await file.setInputFiles({name:"replacement.mp4",mimeType:"video/mp4",buffer:Buffer.from("replacement")});
    assert.equal(await page.locator('#ivSource option[value="uploaded-video"]').count(),0);
    await file.setInputFiles(clip);
    await analyze.click();
    await page.getByRole("button",{name:"Stop analysis"}).click();
    await page.getByRole("status").filter({hasText:"Analysis stopped after"}).waitFor();
    assert.deepEqual(networkWrites,[]);
    assert.deepEqual(errors,[]);
    console.log(result, "Verified uploaded-clip questions, timestamped evidence, source switching, replacement, cancellation and mobile layout.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
