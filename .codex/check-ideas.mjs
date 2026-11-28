import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Local Vite :5179 and a test Chrome --remote-debugging-port=9239.
const tabs = await (await fetch('http://127.0.0.1:9239/json')).json()
const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true })
  socket.addEventListener('error', reject, { once: true })
})
let id = 0
const pending = new Map()
const errors = []
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  if (message.id) {
    const request = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) request.reject(message.error)
    else request.resolve(message.result)
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails)
})
const command = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, { resolve, reject })
  socket.send(JSON.stringify({ id, method, params }))
})
const evaluate = async expression => {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  assert.equal(result.exceptionDetails, undefined, JSON.stringify(result.exceptionDetails))
  return result.result.value
}
const timeout = setTimeout(() => { console.error('Browser test timed out'); process.exit(1) }, 90000)
try {
  await command('Runtime.enable')
  await command('Page.enable')
  await command('Emulation.setFocusEmulationEnabled', { enabled: true })
  await command('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__replyMode = 'ideas'; window.__requests = 0;
    const realFetch = window.fetch.bind(window);
    window.fetch = async (url, options) => {
      if (typeof url !== 'string' || !url.startsWith('/api/chat')) return realFetch(url, options);
      if (options?.method === 'DELETE') return new Response('{}', {status: 200});
      window.__requests++;
      const mode = window.__replyMode;
      if (mode === 'error') return new Response('unavailable', {status: 503});
      const events = mode === 'ideas'
        ? [{type:'ideas',ideas:[{id:'a',title:'Destination',description:'A weekend in Paris.'},{id:'b',title:'Comfort',description:'Space for four people.'},{id:'c',title:'Timing',description:'Friday to Sunday.'}]}]
        : [{type:'text',delta:'This is the real plain-text response.'}];
      return new Response(new ReadableStream({start(controller) {
        setTimeout(() => {
          for (const event of [...events,{type:'done'}]) controller.enqueue(new TextEncoder().encode('event: '+event.type+'\\ndata: '+JSON.stringify(event)+'\\n\\n'));
          controller.close();
        }, 1800);
      }}), {headers:{'Content-Type':'text/event-stream'}});
    };
    window.SpeechRecognition = class {
      start() { this.onstart?.(); }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    };
  ` })
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await command('Page.navigate', { url: 'http://127.0.0.1:5179' })
    await new Promise(resolve => setTimeout(resolve, 3000))
    const result = await evaluate(`(async () => {
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      const rect = el => { const r=el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; };
      const input = () => document.querySelector('.orbit-input');
      const activate = () => { input().dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); input().focus({preventScroll:true}); };
      const submit = text => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input(), text);
        input().dispatchEvent(new Event('input',{bubbles:true}));
      };
      activate(); await wait(900);
      const focused = {prompt:rect(document.querySelector('.orbit-prompt')),opacity:getComputedStyle(document.querySelector('.orbit-car-scene')).opacity,canvas:!!document.querySelector('.orbit-porsche')};
      submit('A weekend in Paris for four'); await wait(30);
      document.querySelector('form').requestSubmit(); await wait(240);
      const leaving = {opacity:Number(getComputedStyle(document.querySelector('.orbit-car-scene')).opacity),transform:getComputedStyle(document.querySelector('.orbit-car-scene')).transform,prompt:rect(document.querySelector('.orbit-prompt'))};
      await wait(1200);
      const loading = {busy:document.querySelector('.idea-cloud')?.getAttribute('aria-busy'),cards:document.querySelectorAll('.idea-cloud__card').length,canvas:!!document.querySelector('.orbit-porsche')};
      await wait(1400);
      const final = {text:document.querySelector('.idea-cloud').textContent,requests:window.__requests,cards:document.querySelectorAll('.idea-cloud__card').length,prompt:rect(document.querySelector('.orbit-prompt')),cloud:rect(document.querySelector('.idea-cloud')),path:location.pathname,overflow:document.documentElement.scrollWidth>innerWidth,removed:!document.querySelector('.journey-track')};
      return {focused,leaving,loading,final};
    })()`)
    console.log(width, JSON.stringify(result))
    assert.equal(result.focused.opacity, '1')
    assert.equal(result.focused.canvas, true)
    assert.ok(Math.abs(result.focused.prompt.y + result.focused.prompt.h / 2 - height / 2) < 2)
    assert.ok(result.leaving.opacity > 0 && result.leaving.opacity < 1)
    assert.notEqual(result.leaving.transform, 'none')
    assert.ok(Math.abs(result.leaving.prompt.y - result.focused.prompt.y) < 2, 'Car leaves before prompt descends')
    assert.equal(result.loading.busy, 'true')
    assert.equal(result.loading.cards, 0)
    assert.equal(result.loading.canvas, false)
    assert.equal(result.final.cards, 3)
    assert.equal(result.final.path, '/')
    assert.equal(result.final.overflow, false)
    assert.equal(result.final.removed, true)
    assert.ok(result.final.prompt.y > result.focused.prompt.y)
    assert.ok(result.final.cloud.y + result.final.cloud.h <= result.final.prompt.y)
    const screenshot = await command('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(tmpdir(), 'orbit-ideas-' + width + '.png'), Buffer.from(screenshot.data, 'base64'))
    const extra = await evaluate(`(async()=>{
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      const input=()=>document.querySelector('.orbit-input');
      const submit=async text=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input(),text);input().dispatchEvent(new Event('input',{bubbles:true}));await wait(20);document.querySelector('form').requestSubmit();};
      window.__replyMode='text'; await submit('Tell me more'); await wait(2200);
      const fallback=document.querySelectorAll('.idea-cloud__card').length===1 && document.querySelector('.idea-cloud').textContent.includes('real plain-text response');
      window.__replyMode='error'; await submit('Try an error'); await wait(200);
      const error=!!document.querySelector('.idea-cloud__error button');
      window.__replyMode='ideas';document.querySelector('.idea-cloud__error button').click();await wait(2200);
      const retry=document.querySelectorAll('.idea-cloud__card').length===3;
      document.querySelector('[aria-label="New conversation"]').click();await wait(1000);
      const reset=!document.querySelector('.orbit-page--engaged')&&!document.querySelector('.idea-cloud');
      const mic=()=>document.querySelector('.orbit-speak');
      mic().dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));mic().click();await wait(900);
      const firstMic=!!document.querySelector('.orbit-page--engaged')&&!document.querySelector('.orbit-page--exploring');
      const requests=window.__requests;
      mic().dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));mic().click();await wait(1500);
      const secondMic=!!document.querySelector('.idea-cloud')&&!document.querySelector('.orbit-porsche')&&window.__requests===requests;
      return {fallback,error,retry,reset,firstMic,secondMic};
    })()`)
    assert.ok(Object.values(extra).every(Boolean), JSON.stringify(extra))
    console.log('PASS', width, 'sequence, ideas, text fallback, error/retry, reset, two-stage microphone')
  }
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  assert.equal(await evaluate(`document.getAnimations().length`), 0)
  assert.deepEqual(errors, [])
  console.log('PASS reduced motion and no uncaught browser exceptions')
} finally {
  clearTimeout(timeout)
  socket.close()
}