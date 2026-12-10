const { chromium } = require('/Users/kartikns/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const path = require('node:path');
const fs = require('node:fs/promises');
const root = path.resolve(__dirname, '../dataset');
(async () => {
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    for (const id of ['cars','people']) {
      const page = await browser.newPage();
      await page.setContent('<input type="file"><video muted preload="auto"></video>');
      await page.locator('input').setInputFiles(path.join(root,'originals',id+'.webm'));
      const duration = await page.evaluate(async () => {
        const video = document.querySelector('video');
        await new Promise((resolve,reject) => {
          video.onloadeddata=resolve;video.onerror=reject;
          video.src=URL.createObjectURL(document.querySelector('input').files[0]);
        });
        return video.duration;
      });
      if (duration < 15) throw Error('Source too short');
      const directory=path.join(root,'clips',id);
      await fs.mkdir(directory,{recursive:true});
      for(let second=0;second<15;second++){
        const jpeg = await page.evaluate(async t => {
          const video=document.querySelector('video');
          await new Promise(resolve=>{video.onseeked=resolve;video.currentTime=t+0.001;});
          const canvas=document.createElement('canvas');canvas.width=384;canvas.height=216;
          canvas.getContext('2d').drawImage(video,0,0,384,216);
          return canvas.toDataURL('image/jpeg',0.80).split(',')[1];
        },second);
        await fs.writeFile(path.join(directory,String(second).padStart(2,'0')+'.jpg'),Buffer.from(jpeg,'base64'));
      }
      console.log(id, duration, 'seconds; sampled first 15 s at 1 Hz');
      await page.close();
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
