import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

type PorscheModelProps = {
  docked: boolean
  bodyColor: string
}

const STUDIO_MESHES = new Set(['Plane.002_0', 'Plane.003_0', 'Cube.001_0'])

function loadPorsche() {
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  return loader.loadAsync('/models/porsche-911.glb').then((gltf) => gltf.scene)
}

function disposeModel(root: THREE.Object3D, additionalTextures: Iterable<THREE.Texture> = []) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set(additionalTextures)

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    geometries.add(object.geometry)
    const meshMaterials = Array.isArray(object.material) ? object.material : [object.material]
    meshMaterials.forEach((material) => {
      materials.add(material)
      Object.values(material).forEach((value) => {
        if (value instanceof THREE.Texture) textures.add(value)
      })
    })
  })

  textures.forEach((texture) => texture.dispose())
  materials.forEach((material) => material.dispose())
  geometries.forEach((geometry) => geometry.dispose())
}

export default function PorscheModel({ docked, bodyColor }: PorscheModelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dockedRef = useRef(docked)
  const bodyColorRef = useRef(bodyColor)
  const paintMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([])
  const renderNowRef = useRef<() => void>(() => {})
  const controlsRef = useRef<OrbitControls | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    dockedRef.current = docked
    if (controlsRef.current) controlsRef.current.enabled = !docked
    renderNowRef.current()
  }, [docked])

  useEffect(() => {
    bodyColorRef.current = bodyColor
    paintMaterialsRef.current.forEach((material) => material.color.set(bodyColor))
    renderNowRef.current()
  }, [bodyColor])

  useEffect(() => {
    const canvas = canvasRef.current
    const host = canvas?.parentElement
    if (!canvas || !host) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch (error) {
      console.error('Unable to create the Porsche WebGL renderer.', error)
      return
    }

    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

    let disposed = false
    const scene = new THREE.Scene()

    const keyLight = new THREE.SpotLight(0xfff1e3, 500, 28, Math.PI / 3, 0.82, 2)
    keyLight.position.set(5, 8, 4)
    keyLight.target.position.set(0, 1, 0)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(2048, 2048)
    keyLight.shadow.camera.near = 0.5
    keyLight.shadow.camera.far = 28
    keyLight.shadow.bias = -0.0001
    keyLight.shadow.normalBias = 0.02
    keyLight.shadow.radius = 4
    scene.add(keyLight, keyLight.target)

    // Soft studio bounce keeps the unlit panels readable without flattening
    // the key light's real-time shadows. Only the key allocates a shadow map.
    const ambientFill = new THREE.HemisphereLight(0xdce9ff, 0x30231c, 0.85)
    const fillLight = new THREE.DirectionalLight(0xdbe9ff, 1.4)
    const rimLight = new THREE.DirectionalLight(0xffdcc0, 1.8)
    fillLight.target.position.set(0, 1, 0)
    rimLight.target.position.set(0, 1, 0)
    scene.add(ambientFill, fillLight, fillLight.target, rimLight, rimLight.target)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.ShadowMaterial({ color: 0xff6a20, opacity: 0.12 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.02
    ground.receiveShadow = true
    scene.add(ground)

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
    const controls = new OrbitControls(camera, canvas)
    controlsRef.current = controls
    controls.enabled = !dockedRef.current
    controls.enableDamping = true
    controls.dampingFactor = 0.065
    controls.enablePan = false
    controls.enableZoom = false
    controls.autoRotate = false
    controls.autoRotateSpeed = 0.35
    controls.rotateSpeed = 0.65
    const pivot = new THREE.Group()
    const modelSize = new THREE.Vector3()
    const cameraDirection = new THREE.Vector3(0.32, 0.2, 0.92).normalize()
    const initialAzimuth = Math.atan2(cameraDirection.x, cameraDirection.z)
    const lightAxis = new THREE.Vector3(0, 1, 0)
    const keyPosition = new THREE.Vector3(5, 8, 4)
    const fillPosition = new THREE.Vector3(-5, 3, 5)
    const rimPosition = new THREE.Vector3(2, 5, -6)
    const updateLighting = () => {
      // Rotate the rig around the vehicle, not with camera distance or height.
      // This also runs for manual dragging with reduced motion enabled.
      const angle = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z) - initialAzimuth
      keyLight.position.copy(keyPosition).applyAxisAngle(lightAxis, angle)
      fillLight.position.copy(fillPosition).applyAxisAngle(lightAxis, angle)
      rimLight.position.copy(rimPosition).applyAxisAngle(lightAxis, angle)
    }
    // Only orbit left/right: keep the studio's original camera elevation.
    const polarAngle = Math.acos(cameraDirection.y)
    controls.minPolarAngle = polarAngle
    controls.maxPolarAngle = polarAngle
    const headlights: { material: THREE.MeshStandardMaterial; intensity: number }[] = []
    let flashStarted = -Infinity
    let dragAzimuth = 0
    let flashArmed = false
    let dragging = false
    const onDragStart = () => {
      dragging = true
      dragAzimuth = controls.getAzimuthalAngle()
      flashArmed = !dockedRef.current
    }
    const onDragEnd = () => { dragging = false; flashArmed = false }
    controls.addEventListener('start', onDragStart)
    controls.addEventListener('end', onDragEnd)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateHeadlights = () => {
      const elapsed = performance.now() - flashStarted
      const active = !dockedRef.current && !reducedMotion.matches && elapsed >= 0 && elapsed < 500
      // One soft pulse, with a quick rise and a longer fade. No extra lights,
      // shadow maps, timers or post-processing are needed.
      const strength = active ? Math.sin(Math.PI * (elapsed / 500)) ** 2 : 0
      for (const light of headlights) light.material.emissiveIntensity = light.intensity + strength * 5
    }
    // Docked (prompt focused): the car sits under the prompt bar, a little further away so the whole
    // car stays in frame from every angle while it turns.
    const DOCKED_TARGET_Y = 1.3
    const DOCKED_ZOOM = 1.45
    controls.target.y = dockedRef.current ? DOCKED_TARGET_Y : 1.05
    let fittedDistance = 0
    const easedOffset = new THREE.Vector3()
    const updateTarget = (amount: number) => {
      const targetY = dockedRef.current ? DOCKED_TARGET_Y : 1.05
      const remaining = targetY - controls.target.y
      const offset = Math.abs(remaining) < 0.001 ? remaining : remaining * amount
      controls.target.y += offset
      camera.position.y += offset
      if (!fittedDistance) return
      const wanted = fittedDistance * (dockedRef.current ? DOCKED_ZOOM : 1)
      easedOffset.copy(camera.position).sub(controls.target)
      const length = easedOffset.length()
      const gap = wanted - length
      if (Math.abs(gap) < 0.001) return
      easedOffset.setLength(length + (Math.abs(gap) < 0.01 ? gap : gap * amount))
      camera.position.copy(controls.target).add(easedOffset)
    }
    scene.add(pivot)
    let inView = true
    let frameId = 0
    let resizeTimer = 0
    let bufferWidth = 0
    let bufferHeight = 0
    const cameraOffset = new THREE.Vector3()
    const renderScene = (delta = 0) => {
      // Read the current CSS size in the same frame as the draw, not in a
      // ResizeObserver callback after the animation frame has already rendered.
      const { width, height } = host.getBoundingClientRect()
      if (!width || !height) return
      const aspect = width / height
      if (camera.aspect !== aspect || (!fittedDistance && modelSize.lengthSq() > 0)) {
        camera.aspect = aspect
        camera.updateProjectionMatrix()
        if (modelSize.lengthSq() > 0) {
          const horizontalSpan = Math.hypot(modelSize.x, modelSize.z)
          const verticalSpan = modelSize.y + horizontalSpan * 0.2
          const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
          const distance = Math.max(horizontalSpan / (2 * halfFov * aspect), verticalSpan / (2 * halfFov)) * 1.16
          // Resize the orbit radius without resetting the user's viewing angle
          // or fighting the residual damping in OrbitControls.
          if (fittedDistance) cameraOffset.copy(camera.position).sub(controls.target).multiplyScalar(distance / fittedDistance)
          else cameraOffset.copy(cameraDirection).multiplyScalar(distance)
          camera.position.copy(controls.target).add(cameraOffset)
          fittedDistance = distance
        }
      }
      controls.update(delta)
      updateLighting()
      updateHeadlights()
      renderer.render(scene, camera)
    }
    renderNowRef.current = () => {
      if (reducedMotion.matches) updateTarget(1)
      if (!frameId) renderScene()
    }
    // With reduced motion the RAF loop is stopped, but explicit dragging
    // must still redraw. Do not call controls.update from its change handler.
    const onControlsChange = () => {
      if (dragging && flashArmed && !dockedRef.current && !reducedMotion.matches
        && Math.abs(controls.getAzimuthalAngle() - dragAzimuth) > 0.025) {
        flashArmed = false
        if (headlights.length && performance.now() - flashStarted > 2000) flashStarted = performance.now()
      }
      if (reducedMotion.matches && !disposed) {
        updateLighting()
        updateHeadlights()
        renderer.render(scene, camera)
      }
    }
    controls.addEventListener('change', onControlsChange)

    const resize = () => {
      // Fractional dimensions avoid one-pixel camera steps as easing settles.
      const { width, height } = host.getBoundingClientRect()
      if (!width || !height) return

      // Keep the existing drawing buffer during CSS motion. Updating the camera
      // aspect preserves proportions; only allocate a new buffer once size settles.
      window.clearTimeout(resizeTimer)
      const commitSize = () => {
        const nextWidth = Math.round(width)
        const nextHeight = Math.round(height)
        if (disposed || (bufferWidth === nextWidth && bufferHeight === nextHeight)) return
        bufferWidth = nextWidth
        bufferHeight = nextHeight
        renderer.setSize(nextWidth, nextHeight, false)
        // setSize clears the buffer: refill it in the same task, not next frame.
        renderScene()
      }

      if (!bufferWidth || reducedMotion.matches) commitSize()
      else {
        resizeTimer = window.setTimeout(commitSize, 160)
        renderNowRef.current()
      }
    }

    let lastFrame = 0
    let model: THREE.Group | null = null
    const detachedPaintTextures = new Set<THREE.Texture>()

    const renderFrame = (now: number) => {
      frameId = 0
      if (disposed || !inView || document.hidden || reducedMotion.matches) return
      const delta = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0
      lastFrame = now
      updateTarget(1 - Math.exp(-delta * 7))
      if (!dragging || dockedRef.current) pivot.rotation.y += delta * 0.035
      renderScene(delta)
      frameId = requestAnimationFrame(renderFrame)
    }

    const syncAnimation = () => {
      cancelAnimationFrame(frameId)
      frameId = 0
      lastFrame = 0
      controls.autoRotate = false
      controls.enableDamping = !reducedMotion.matches
      if (!disposed && inView && !document.hidden && !reducedMotion.matches) {
        frameId = requestAnimationFrame(renderFrame)
      } else {
        if (reducedMotion.matches) updateTarget(1)
        renderScene()
      }
    }

    const resizeObserver = new ResizeObserver(resize)
    const visibilityObserver = new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting)
      syncAnimation()
    })
    const onVisibilityChange = () => syncAnimation()
    const onMotionChange = () => syncAnimation()

    resizeObserver.observe(host)
    visibilityObserver.observe(host)
    document.addEventListener('visibilitychange', onVisibilityChange)
    reducedMotion.addEventListener('change', onMotionChange)
    resize()

    void loadPorsche().then((sourceModel) => {
      if (disposed) {
        disposeModel(sourceModel)
        return
      }

      model = sourceModel
      model.rotation.y = Math.PI / 2
      model.updateMatrixWorld(true)
      const paintMaterials = new Set<THREE.MeshPhysicalMaterial>()
      const paintMaterialCopies = new Map<THREE.MeshStandardMaterial, THREE.MeshPhysicalMaterial>()
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return

        const bounds = new THREE.Box3().setFromObject(object)
        const dimensions = bounds.getSize(new THREE.Vector3())
        if (STUDIO_MESHES.has(object.name) || Math.max(dimensions.x, dimensions.y, dimensions.z) > 15) {
          object.visible = false
          return
        }

        object.castShadow = true
        object.receiveShadow = true
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material]
        const applyPaintFinish = (material: THREE.Material) => {
          // This GLB's front light strip shares tex_shiny with the rear lamps.
          // Clone only the front mesh's material; keep its emissive texture mask.
          if (object.name === 'bumper_front.009_0' && material.name === 'tex_shiny'
            && material instanceof THREE.MeshStandardMaterial) {
            const headlight = material.clone()
            headlights.push({ material: headlight, intensity: headlight.emissiveIntensity })
            return headlight
          }
          if (material.name !== 'paint' || !(material instanceof THREE.MeshStandardMaterial)) return material

          let paintMaterial = paintMaterialCopies.get(material)
          if (!paintMaterial) {
            if (material.metalnessMap) detachedPaintTextures.add(material.metalnessMap)
            if (material.roughnessMap) detachedPaintTextures.add(material.roughnessMap)
            paintMaterial = new THREE.MeshPhysicalMaterial({
              color: bodyColorRef.current,
              metalness: 0.22,
              roughness: 0.42,
              clearcoat: 0.4,
              clearcoatRoughness: 0.35,
              map: material.map,
              normalMap: material.normalMap,
              normalScale: material.normalScale,
              side: material.side,
              transparent: material.transparent,
              opacity: material.opacity,
              alphaMap: material.alphaMap,
              alphaTest: material.alphaTest,
            })
            paintMaterial.name = material.name
            paintMaterialCopies.set(material, paintMaterial)
            material.dispose()
          }

          paintMaterial.color.set(bodyColorRef.current)
          paintMaterials.add(paintMaterial)
          return paintMaterial
        }
        object.material = Array.isArray(object.material)
          ? meshMaterials.map(applyPaintFinish)
          : applyPaintFinish(meshMaterials[0])
      })
      paintMaterialsRef.current = [...paintMaterials]

      const bounds = new THREE.Box3().setFromObject(model)
      if (bounds.isEmpty()) {
        console.error('The Porsche GLB contains no visible vehicle meshes.')
        return
      }

      const center = bounds.getCenter(new THREE.Vector3())
      const size = bounds.getSize(modelSize)
      const scale = 5.2 / Math.max(size.x, size.z)
      model.scale.setScalar(scale)
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale)
      pivot.add(model)
      resize()
      syncAnimation()
      setLoaded(true)
    }).catch((error: unknown) => {
      if (!disposed) console.error('Unable to load the Porsche GLB.', error)
    })

    return () => {
      disposed = true
      cancelAnimationFrame(frameId)
      window.clearTimeout(resizeTimer)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      reducedMotion.removeEventListener('change', onMotionChange)
      renderNowRef.current = () => {}
      paintMaterialsRef.current = []
      controlsRef.current = null
      controls.removeEventListener('start', onDragStart)
      controls.removeEventListener('end', onDragEnd)
      controls.removeEventListener('change', onControlsChange)
      controls.dispose()
      keyLight.shadow.map?.dispose()
      if (model) {
        pivot.remove(model)
        disposeModel(model, detachedPaintTextures)
      }
      ground.geometry.dispose()
      if (Array.isArray(ground.material)) {
        ground.material.forEach((material) => material.dispose())
      } else {
        ground.material.dispose()
      }
      renderer.dispose()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      title={docked ? undefined : 'Drag left or right to rotate the car'}
      className={`orbit-porsche${loaded ? ' is-loaded' : ''}`}
    />
  )
}
