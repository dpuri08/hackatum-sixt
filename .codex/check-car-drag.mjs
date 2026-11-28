import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tabs = await (await fetch('http://127.0.0.1:9239/json')).json()
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl)
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }))
let id = 0
const pending = new Map()
ws.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data)
  if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result) }
})
const command = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }))
})
const evaluate = async expression => {
  const r = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  assert.equal(r.exceptionDetails, undefined, JSON.stringify(r.exceptionDetails))
  return r.result.value
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const shot = async () => (await command('Page.captureScreenshot', { format: 'png', clip: { x: 800, y: 250, width: 600, height: 500, scale: 1 } })).data
const difference = async (a, b) => evaluate(`(async()=>{
  const pixels = async data => { const image = new Image(); image.src='data:image/png;base64,'+data; await image.decode(); const c=document.createElement('canvas'); c.width=image.width;c.height=image.height; const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,c.width,c.height).data; };
  const a=await pixels(${JSON.stringify(a)}), b=await pixels(${JSON.stringify(b)});let changed=0;
  for(let i=0;i<a.length;i+=4) if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>25) changed++;
  return changed/(a.length/4);
})()`)
const drag = async (dx, dy) => {
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100, y: 600 })
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1100, y: 600, button: 'left', clickCount: 1 })
  for (let i = 1; i <= 8; i++) {
    await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100 + dx * i / 8, y: 600 + dy * i / 8, buttons: 1 })
  }
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1100 + dx, y: 600 + dy, button: 'left', clickCount: 1 })
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 10, y: 10 })
  await wait(250)
}
const timer = setTimeout(() => process.exit(1), 45000)
try {
  await command('Page.enable')
  await command('Emulation.setFocusEmulationEnabled', { enabled: true })
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  // Disable decorative animation so pixel comparisons only measure dragging.
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await command('Page.navigate', { url: 'http://127.0.0.1:5179' })
  for (let i = 0; i < 30; i++) {
    if (await evaluate(`!!document.querySelector('.orbit-porsche.is-loaded')`)) break
    await wait(500)
  }
  await wait(1000)
  assert.equal(await evaluate(`document.elementFromPoint(1100,600)?.classList.contains('orbit-porsche')`), true, 'Car must receive pointer input')
  const before = await shot()
  await drag(150, 0)
  const right = await shot()
  assert.ok(await difference(right, before) > .01, 'Horizontal drag rotates the car')
  await drag(-220, 0)
  const left = await shot()
  assert.ok(await difference(left, right) > .01, 'Opposite drag rotates back')
  await drag(0, 100)
  const verticalDifference = await difference(await shot(), left)
  console.log('Vertical pixel difference:', verticalDifference)
  assert.ok(verticalDifference < .01, 'Vertical drag must not tilt the car')
  // Inspect the car from several sides, not just the initial studio angle.
  for (let angle = 0; angle < 4; angle++) {
    await drag(250, 0)
    const image = await shot()
    await writeFile(join(tmpdir(), `orbit-lighting-${angle}.png`), Buffer.from(image, 'base64'))
  }
  // Capture cloned lamp materials on remount, without production test hooks.
  await evaluate(`(async()=>{
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const original = THREE.MeshStandardMaterial.prototype.clone;
    window.__lampSamples = [];
    THREE.MeshStandardMaterial.prototype.clone = function() {
      const copy = original.call(this);
      if(this.name === 'tex_shiny') {
        const source = this;
        let intensity = copy.emissiveIntensity;
        Object.defineProperty(copy,'emissiveIntensity',{get:()=>intensity,set:value=>{
          intensity=value;window.__lampSamples.push({'bumper_front.009_0':value,'boot.003_0':source.emissiveIntensity});
        }});
      }
      return copy;
    };
    history.pushState({},'', '/orbit'); dispatchEvent(new PopStateEvent('popstate'));
    await new Promise(r=>setTimeout(r,100));
    history.pushState({},'', '/'); dispatchEvent(new PopStateEvent('popstate'));
  })()`)
  for (let i = 0; i < 30; i++) {
    if (await evaluate(`!!document.querySelector('.orbit-porsche.is-loaded')`)) break
    await wait(500)
  }
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await wait(100)
  await drag(60, 0)
  await wait(600)
  const flash = await evaluate(`({peak:Math.max(...window.__lampSamples.map(x=>x['bumper_front.009_0'])),last:window.__lampSamples.at(-1),rear:[...new Set(window.__lampSamples.map(x=>x['boot.003_0']))]})`)
  assert.ok(flash.peak > 3, JSON.stringify(flash))
  assert.equal(flash.last['bumper_front.009_0'], 1)
  assert.deepEqual(flash.rear, [1], 'Rear lights must not flash')
  await evaluate(`window.__lampSamples=[]`)
  await drag(60, 0)
  assert.equal(await evaluate(`Math.max(...window.__lampSamples.map(x=>x['bumper_front.009_0']))`), 1, 'Cooldown prevents repeated flashing')
  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await wait(500)
  await evaluate(`window.__lampSamples=[]`)
  await drag(60, 0)
  assert.equal(await evaluate(`Math.max(...window.__lampSamples.map(x=>x['bumper_front.009_0']))`), 1, 'Reduced motion suppresses flash')
  console.log('PASS: front-only flash, fade back, cooldown and reduced-motion suppression')
  await evaluate(`document.querySelector('.orbit-input').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`)
  await wait(500)
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.orbit-porsche')).pointerEvents`), 'none')
  const docked = await shot()
  await drag(150, 0)
  assert.ok(await difference(await shot(), docked) < .01, 'Drag disabled on centered-input view')
  console.log('PASS: left/right rotation, no vertical tilt, reduced-motion redraw, disabled after engagement')
} finally {
  clearTimeout(timer)
  ws.close()
}