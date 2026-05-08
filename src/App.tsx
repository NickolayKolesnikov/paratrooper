import { useEffect, useRef, useState } from 'react'
import './App.css'

type game_state_t = {
  elapsedSec: number
  fps: number
  isRunning: boolean
  isGameOver: boolean
  difficultyLevel: number
  maxDifficultyLevel: number
  cannonAngleDeg: number
  activeProjectiles: number
  activeDebris: number
  activePlanes: number
  activeParatroopers: number
  groundParatroopers: number
}

type projectile_t = {
  x: number
  y: number
  velocityX: number
  velocityY: number
}

type debris_piece_t = {
  x: number
  y: number
  velocityX: number
  velocityY: number
  size: number
  angleRad: number
  spinRadPerSec: number
  color: string
}

type plane_t = {
  x: number
  y: number
  velocityX: number
  wobblePhase: number
  wobbleAmp: number
  nextDropInSec: number
}

type paratrooper_t = {
  x: number
  y: number
  velocityX: number
  velocityY: number
  fallTimeSec: number
  openAfterSec: number
  isParachuteOpen: boolean
  canOpenParachute: boolean
  destroyOnGroundImpact: boolean
  isOnGround: boolean
}

type touch_input_t = {
  isLeftPressed: boolean
  isRightPressed: boolean
  isFireQueued: boolean
}

type canvas_size_t = {
  width: number
  height: number
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const touchInputRef = useRef<touch_input_t>({
    isLeftPressed: false,
    isRightPressed: false,
    isFireQueued: false,
  })
  const [restartSeed, setRestartSeed] = useState(0)
  const [gameState, setGameState] = useState<game_state_t>({
    elapsedSec: 0,
    fps: 0,
    isRunning: false,
    isGameOver: false,
    difficultyLevel: 1,
    maxDifficultyLevel: 1,
    cannonAngleDeg: 0,
    activeProjectiles: 0,
    activeDebris: 0,
    activePlanes: 0,
    activeParatroopers: 0,
    groundParatroopers: 0,
  })
  const [canvasSize, setCanvasSize] = useState<canvas_size_t>(() => ({
    width: Math.max(320, window.innerWidth),
    height: Math.max(240, window.innerHeight),
  }))

  const setTouchTurnPressed = (direction: 'left' | 'right', isPressed: boolean) => {
    if (direction === 'left') {
      touchInputRef.current.isLeftPressed = isPressed
      return
    }

    touchInputRef.current.isRightPressed = isPressed
  }

  const queueTouchFire = () => {
    touchInputRef.current.isFireQueued = true
  }

  useEffect(() => {
    const updateCanvasSize = () => {
      setCanvasSize({
        width: Math.max(320, window.innerWidth),
        height: Math.max(240, window.innerHeight),
      })
    }

    window.addEventListener('resize', updateCanvasSize)
    return () => {
      window.removeEventListener('resize', updateCanvasSize)
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }

    const horizonY = canvas.height * 0.8
    const skyLowerQuarterStartY = horizonY * 0.75

    let rafId = 0
    let isRunning = true
    let prevTime = performance.now()
    let elapsedSec = 0
    let fps = 0
    let smoothedDelta = 16.67
    let cannonAngleDeg = 0
    let projectiles: projectile_t[] = []
    let debrisPieces: debris_piece_t[] = []
    let planes: plane_t[] = []
    let paratroopers: paratrooper_t[] = []
    let nextPlaneSpawnAtSec = 0.25
    let isGameOver = false
    let isCannonDestroyed = false
    let cannonExplosionAgeSec = 0

    const minCannonAngleDeg = -90
    const maxCannonAngleDeg = 90
    const cannonTurnSpeedDegPerSec = 130
    const projectileSpeedPxPerSec = 560
    const projectileRadius = 5
    const gravityPxPerSec2 = 620
    const minDebrisCount = 6
    const maxDebrisCount = 14
    const debrisColors = ['#0f172a', '#1e293b', '#334155', '#475569']
    const planeHitRadius = 30
    const planeSpawnIntervalMinSec = 0.45
    const planeSpawnIntervalMaxSec = 1.15
    const minPlanesOnScreen = 3
    const maxPlanesOnScreen = 6
    const maxDifficultyLevel = maxPlanesOnScreen - minPlanesOnScreen + 1
    const planeDropIntervalMinSec = 1.1
    const planeDropIntervalMaxSec = 3.2
    const paratrooperOpenDelayMinSec = 0.6
    const paratrooperOpenDelayMaxSec = 2.2
    const paratrooperOpenFallSpeedPxPerSec = 54
    const paratrooperHitRadius = 7
    const groundAdvanceSpeedPxPerSec = 46
    const invasionGroundCountThreshold = 10
    const cannonDangerRadius = 18
    const restartDelayAfterGameOverSec = 3
    const cannonDebrisMinCount = 26
    const cannonDebrisMaxCount = 40

    let isArrowLeftPressed = false
    let isArrowRightPressed = false
    let isSpacePressed = false

    const clamp = (value: number, min: number, max: number) => {
      return Math.min(max, Math.max(min, value))
    }

    const randomInRange = (min: number, max: number) => {
      return min + Math.random() * (max - min)
    }

    const randomIntInRange = (min: number, max: number) => {
      return Math.floor(randomInRange(min, max + 1))
    }

    const spawnPlane = () => {
      const fromLeftEdge = Math.random() < 0.5
      const speedAbs = randomInRange(90, 220)
      const y = randomInRange(70, horizonY - 90)

      return {
        x: fromLeftEdge ? -50 : canvas.width + 50,
        y,
        velocityX: fromLeftEdge ? speedAbs : -speedAbs,
        wobblePhase: randomInRange(0, Math.PI * 2),
        wobbleAmp: randomInRange(4, 18),
        nextDropInSec: randomInRange(planeDropIntervalMinSec, planeDropIntervalMaxSec),
      }
    }

    const spawnParatrooper = (plane: plane_t) => {
      paratroopers.push({
        x: plane.x,
        y: plane.y + 10,
        velocityX: plane.velocityX * 0.35 + randomInRange(-14, 14),
        velocityY: randomInRange(10, 30),
        fallTimeSec: 0,
        openAfterSec: randomInRange(paratrooperOpenDelayMinSec, paratrooperOpenDelayMaxSec),
        isParachuteOpen: false,
        canOpenParachute: true,
        destroyOnGroundImpact: false,
        isOnGround: false,
      })
    }

    const spawnPlaneDebris = (hitPlane: plane_t) => {
      const debrisCount = randomIntInRange(minDebrisCount, maxDebrisCount)
      for (let i = 0; i < debrisCount; i += 1) {
        const dir = randomInRange(0, Math.PI * 2)
        const speed = randomInRange(110, 320)
        debrisPieces.push({
          x: hitPlane.x + randomInRange(-16, 16),
          y: hitPlane.y + randomInRange(-10, 10),
          velocityX: Math.cos(dir) * speed + hitPlane.velocityX * 0.5,
          velocityY: Math.sin(dir) * speed - 90,
          size: randomInRange(4, 10),
          angleRad: randomInRange(0, Math.PI * 2),
          spinRadPerSec: randomInRange(-7.5, 7.5),
          color: debrisColors[randomIntInRange(0, debrisColors.length - 1)],
        })
      }
    }

    const spawnCannonDebris = (originX: number, originY: number) => {
      const debrisCount = randomIntInRange(cannonDebrisMinCount, cannonDebrisMaxCount)
      for (let i = 0; i < debrisCount; i += 1) {
        const dir = randomInRange(-Math.PI, Math.PI)
        const speed = randomInRange(140, 360)
        debrisPieces.push({
          x: originX + randomInRange(-12, 12),
          y: originY + randomInRange(-12, 12),
          velocityX: Math.cos(dir) * speed,
          velocityY: Math.sin(dir) * speed - 80,
          size: randomInRange(3, 9),
          angleRad: randomInRange(0, Math.PI * 2),
          spinRadPerSec: randomInRange(-10, 10),
          color: debrisColors[randomIntInRange(0, debrisColors.length - 1)],
        })
      }
    }

    const tryEnterFullscreenLandscape = () => {
      const rootElement = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>
        msRequestFullscreen?: () => Promise<void>
      }

      const isAlreadyFullscreen = Boolean(document.fullscreenElement)
      if (!isAlreadyFullscreen) {
        const requestFullscreenFn =
          rootElement.requestFullscreen || rootElement.webkitRequestFullscreen || rootElement.msRequestFullscreen
        Promise.resolve(requestFullscreenFn?.call(rootElement)).catch(() => undefined)
      }

      const orientationApi = screen.orientation as ScreenOrientation & {
        lock?: (orientation: OrientationLockType) => Promise<void>
      }
      Promise.resolve(orientationApi.lock?.('landscape')).catch(() => undefined)
    }

    const fireProjectile = () => {
      if (isGameOver) {
        return
      }

      const cannonBaseX = canvas.width / 2
      const cannonBaseY = horizonY + 18
      const barrelLength = 84
      const angleRad = (cannonAngleDeg * Math.PI) / 180
      const barrelX = Math.sin(angleRad) * barrelLength
      const barrelY = -Math.cos(angleRad) * barrelLength

      projectiles.push({
        x: cannonBaseX + barrelX,
        y: cannonBaseY + barrelY,
        velocityX: Math.sin(angleRad) * projectileSpeedPxPerSec,
        velocityY: -Math.cos(angleRad) * projectileSpeedPxPerSec,
      })
    }

    const onKeyDown = (event: KeyboardEvent) => {
      tryEnterFullscreenLandscape()

      if (isGameOver) {
        if (cannonExplosionAgeSec >= restartDelayAfterGameOverSec) {
          setRestartSeed((oldSeed) => oldSeed + 1)
        }
        event.preventDefault()
        return
      }

      if (event.key === 'ArrowLeft') {
        isArrowLeftPressed = true
        event.preventDefault()
      }

      if (event.key === 'ArrowRight') {
        isArrowRightPressed = true
        event.preventDefault()
      }

      if (event.code === 'Space' && !isSpacePressed) {
        isSpacePressed = true
        event.preventDefault()
        fireProjectile()
      }
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        isArrowLeftPressed = false
        event.preventDefault()
      }

      if (event.key === 'ArrowRight') {
        isArrowRightPressed = false
        event.preventDefault()
      }

      if (event.code === 'Space') {
        isSpacePressed = false
        event.preventDefault()
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      tryEnterFullscreenLandscape()

      if (!isGameOver) {
        return
      }

      if (cannonExplosionAgeSec >= restartDelayAfterGameOverSec) {
        setRestartSeed((oldSeed) => oldSeed + 1)
      }
      event.preventDefault()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('pointerdown', onPointerDown)
    tryEnterFullscreenLandscape()

    const draw = (timeMs: number) => {
      if (!isRunning) {
        return
      }

      const deltaMs = Math.max(1, timeMs - prevTime)
      prevTime = timeMs
      elapsedSec += deltaMs / 1000
      smoothedDelta = smoothedDelta * 0.9 + deltaMs * 0.1
      fps = 1000 / smoothedDelta
      const deltaSec = deltaMs / 1000

      if (isCannonDestroyed) {
        cannonExplosionAgeSec += deltaSec
      }

      if (!isGameOver && touchInputRef.current.isFireQueued) {
        fireProjectile()
      }
      touchInputRef.current.isFireQueued = false

      const currentPlaneLimit = Math.min(maxPlanesOnScreen, minPlanesOnScreen + Math.floor(elapsedSec / 60))
      const difficultyLevel = currentPlaneLimit - minPlanesOnScreen + 1

      const touchTurnDirection =
        Number(touchInputRef.current.isRightPressed) - Number(touchInputRef.current.isLeftPressed)
      const rawTurnDirection = Number(isArrowRightPressed) - Number(isArrowLeftPressed) + touchTurnDirection
      const turnDirection = isGameOver ? 0 : Math.sign(rawTurnDirection)
      cannonAngleDeg = clamp(
        cannonAngleDeg + turnDirection * cannonTurnSpeedDegPerSec * deltaSec,
        minCannonAngleDeg,
        maxCannonAngleDeg,
      )

      if (!isGameOver) {
        projectiles = projectiles
          .map((projectile) => ({
            ...projectile,
            x: projectile.x + projectile.velocityX * deltaSec,
            y: projectile.y + projectile.velocityY * deltaSec,
          }))
          .filter(
            (projectile) =>
              projectile.x >= -20 &&
              projectile.x <= canvas.width + 20 &&
              projectile.y >= -20 &&
              projectile.y <= canvas.height + 20,
          )
      }

      if (!isGameOver && elapsedSec >= nextPlaneSpawnAtSec && planes.length < currentPlaneLimit) {
        planes.push(spawnPlane())
        nextPlaneSpawnAtSec = elapsedSec + randomInRange(planeSpawnIntervalMinSec, planeSpawnIntervalMaxSec)
      }

      if (!isGameOver) {
        planes = planes
        .map((plane) => {
          let nextDropInSec = plane.nextDropInSec - deltaSec
          if (nextDropInSec <= 0) {
            spawnParatrooper(plane)
            nextDropInSec = randomInRange(planeDropIntervalMinSec, planeDropIntervalMaxSec)
          }

          return {
            ...plane,
            nextDropInSec,
            x: plane.x + plane.velocityX * deltaSec,
            y: plane.y + Math.sin(elapsedSec * 2 + plane.wobblePhase) * plane.wobbleAmp * deltaSec,
          }
        })
        .filter((plane) => plane.x >= -90 && plane.x <= canvas.width + 90)
      }

      if (!isGameOver) {
        paratroopers = paratroopers
          .map((paratrooper) => {
            if (paratrooper.isOnGround) {
              return paratrooper
            }

            const nextFallTimeSec = paratrooper.fallTimeSec + deltaSec
            const gravityVelocityY = paratrooper.velocityY + gravityPxPerSec2 * deltaSec
            const predictedNextY = paratrooper.y + gravityVelocityY * deltaSec
            const shouldOpenParachute =
              paratrooper.isParachuteOpen ||
              (paratrooper.canOpenParachute &&
                (nextFallTimeSec >= paratrooper.openAfterSec || predictedNextY >= skyLowerQuarterStartY))

            let nextVelocityY = gravityVelocityY

            if (shouldOpenParachute) {
              nextVelocityY = paratrooperOpenFallSpeedPxPerSec
            }

            const nextY = paratrooper.y + nextVelocityY * deltaSec

            if (nextY >= horizonY) {
              if (shouldOpenParachute && !paratrooper.destroyOnGroundImpact) {
                return {
                  ...paratrooper,
                  y: horizonY,
                  velocityX: 0,
                  velocityY: 0,
                  fallTimeSec: nextFallTimeSec,
                  isParachuteOpen: false,
                  canOpenParachute: false,
                  isOnGround: true,
                }
              }

              return null
            }

            return {
              ...paratrooper,
              x: paratrooper.x + paratrooper.velocityX * deltaSec,
              y: nextY,
              velocityY: nextVelocityY,
              velocityX: shouldOpenParachute ? paratrooper.velocityX * 0.992 : paratrooper.velocityX,
              fallTimeSec: nextFallTimeSec,
              isParachuteOpen: shouldOpenParachute,
            }
          })
          .filter((paratrooper): paratrooper is paratrooper_t => paratrooper !== null)
          .map((paratrooper) => {
            if (
              paratrooper.canOpenParachute &&
              !paratrooper.isParachuteOpen &&
              paratrooper.y >= skyLowerQuarterStartY
            ) {
              return {
                ...paratrooper,
                isParachuteOpen: true,
                velocityY: paratrooperOpenFallSpeedPxPerSec,
              }
            }

            return paratrooper
          })
          .filter(
            (paratrooper) =>
              paratrooper.x >= -30 &&
              paratrooper.x <= canvas.width + 30 &&
              paratrooper.y <= canvas.height + 24,
          )
      }

      debrisPieces = debrisPieces
        .map((piece) => {
          const nextVelocityY = piece.velocityY + gravityPxPerSec2 * deltaSec
          return {
            ...piece,
            x: piece.x + piece.velocityX * deltaSec,
            y: piece.y + nextVelocityY * deltaSec,
            velocityY: nextVelocityY,
            angleRad: piece.angleRad + piece.spinRadPerSec * deltaSec,
          }
        })
        .filter(
          (piece) =>
            piece.x >= -40 &&
            piece.x <= canvas.width + 40 &&
            piece.y >= -40 &&
            piece.y <= canvas.height + 60,
        )

      const hitProjectileIndices = new Set<number>()
      const hitDebrisIndices = new Set<number>()

      if (!isGameOver) {
        planes = planes.filter((plane) => {
        let wasHit = false

        for (let projectileIndex = 0; projectileIndex < projectiles.length; projectileIndex += 1) {
          if (hitProjectileIndices.has(projectileIndex)) {
            continue
          }

          const projectile = projectiles[projectileIndex]
          const dx = projectile.x - plane.x
          const dy = projectile.y - plane.y
          const isHit = dx * dx + dy * dy <= (planeHitRadius + projectileRadius) ** 2
          if (isHit) {
            hitProjectileIndices.add(projectileIndex)
            wasHit = true
            break
          }
        }

        if (!wasHit) {
          for (let debrisIndex = 0; debrisIndex < debrisPieces.length; debrisIndex += 1) {
            if (hitDebrisIndices.has(debrisIndex)) {
              continue
            }

            const piece = debrisPieces[debrisIndex]
            const dx = piece.x - plane.x
            const dy = piece.y - plane.y
            const pieceHitRadius = piece.size * 0.75
            const isHit = dx * dx + dy * dy <= (planeHitRadius + pieceHitRadius) ** 2
            if (isHit) {
              hitDebrisIndices.add(debrisIndex)
              wasHit = true
              break
            }
          }
        }

        if (wasHit) {
          spawnPlaneDebris(plane)
        }

          return !wasHit
        })
      }

      if (!isGameOver) {
        paratroopers = paratroopers.filter((paratrooper) => {
          if (paratrooper.isOnGround) {
            return true
          }

          let wasHit = false

          for (let projectileIndex = 0; projectileIndex < projectiles.length; projectileIndex += 1) {
            if (hitProjectileIndices.has(projectileIndex)) {
              continue
            }

            const projectile = projectiles[projectileIndex]
            const dx = projectile.x - paratrooper.x
            const dy = projectile.y - paratrooper.y
            const isHit =
              dx * dx + dy * dy <=
              (paratrooperHitRadius + (paratrooper.isParachuteOpen ? 6 : 0) + projectileRadius) ** 2
            if (isHit) {
              hitProjectileIndices.add(projectileIndex)
              wasHit = true
              break
            }
          }

          if (!wasHit) {
            for (let debrisIndex = 0; debrisIndex < debrisPieces.length; debrisIndex += 1) {
              if (hitDebrisIndices.has(debrisIndex)) {
                continue
              }

              const piece = debrisPieces[debrisIndex]
              const dx = piece.x - paratrooper.x
              const dy = piece.y - paratrooper.y
              const pieceHitRadius = piece.size * 0.75
              const isHit =
                dx * dx + dy * dy <=
                (paratrooperHitRadius + (paratrooper.isParachuteOpen ? 6 : 0) + pieceHitRadius) ** 2
              if (isHit) {
                hitDebrisIndices.add(debrisIndex)
                wasHit = true
                break
              }
            }
          }

          if (!wasHit) {
            return true
          }

          if (!paratrooper.isParachuteOpen) {
            return false
          }

          paratrooper.isParachuteOpen = false
          paratrooper.canOpenParachute = false
          paratrooper.destroyOnGroundImpact = true
          paratrooper.velocityY = Math.max(paratrooper.velocityY, 180)
          return true
        })
      }

      if (hitProjectileIndices.size > 0) {
        projectiles = projectiles.filter((_, index) => !hitProjectileIndices.has(index))
      }

      if (hitDebrisIndices.size > 0) {
        debrisPieces = debrisPieces.filter((_, index) => !hitDebrisIndices.has(index))
      }

      let groundParatrooperCount = paratroopers.filter((paratrooper) => paratrooper.isOnGround).length
      if (!isGameOver && groundParatrooperCount > invasionGroundCountThreshold) {
        const cannonBaseX = canvas.width / 2
        paratroopers = paratroopers.map((paratrooper) => {
          if (!paratrooper.isOnGround) {
            return paratrooper
          }

          const direction = Math.sign(cannonBaseX - paratrooper.x)
          const step = Math.min(Math.abs(cannonBaseX - paratrooper.x), groundAdvanceSpeedPxPerSec * deltaSec)
          return {
            ...paratrooper,
            x: paratrooper.x + direction * step,
          }
        })

        const didReachCannon = paratroopers.some(
          (paratrooper) => paratrooper.isOnGround && Math.abs(paratrooper.x - cannonBaseX) <= cannonDangerRadius,
        )

        if (didReachCannon) {
          isGameOver = true
          isCannonDestroyed = true
          cannonExplosionAgeSec = 0
          spawnCannonDebris(cannonBaseX, horizonY + 18)
          planes = []
          projectiles = []
        }

        groundParatrooperCount = paratroopers.filter((paratrooper) => paratrooper.isOnGround).length
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const skyGradient = ctx.createLinearGradient(0, 0, 0, horizonY)
      skyGradient.addColorStop(0, '#9fd8ff')
      skyGradient.addColorStop(1, '#62b6ff')
      ctx.fillStyle = skyGradient
      ctx.fillRect(0, 0, canvas.width, horizonY)

      const groundGradient = ctx.createLinearGradient(0, horizonY, 0, canvas.height)
      groundGradient.addColorStop(0, '#4da857')
      groundGradient.addColorStop(1, '#2d7a35')
      ctx.fillStyle = groundGradient
      ctx.fillRect(0, horizonY, canvas.width, canvas.height - horizonY)

      for (const plane of planes) {
        ctx.save()
        ctx.translate(plane.x, plane.y)
        if (plane.velocityX < 0) {
          ctx.scale(-1, 1)
        }

        ctx.fillStyle = '#0f172a'
        ctx.fillRect(-24, -6, 48, 12)
        ctx.beginPath()
        ctx.moveTo(24, 0)
        ctx.lineTo(40, 6)
        ctx.lineTo(24, 12)
        ctx.closePath()
        ctx.fill()

        ctx.restore()
      }

      for (const projectile of projectiles) {
        ctx.fillStyle = '#111827'
        ctx.beginPath()
        ctx.arc(projectile.x, projectile.y, projectileRadius, 0, Math.PI * 2)
        ctx.fill()
      }

      for (const piece of debrisPieces) {
        ctx.save()
        ctx.translate(piece.x, piece.y)
        ctx.rotate(piece.angleRad)
        ctx.fillStyle = piece.color
        ctx.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size)
        ctx.restore()
      }

      for (const paratrooper of paratroopers) {
        if (paratrooper.isParachuteOpen) {
          ctx.strokeStyle = '#1f2937'
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.moveTo(paratrooper.x - 9, paratrooper.y - 12)
          ctx.quadraticCurveTo(paratrooper.x, paratrooper.y - 22, paratrooper.x + 9, paratrooper.y - 12)
          ctx.stroke()

          ctx.beginPath()
          ctx.moveTo(paratrooper.x - 6, paratrooper.y - 12)
          ctx.lineTo(paratrooper.x - 2, paratrooper.y - 2)
          ctx.moveTo(paratrooper.x + 6, paratrooper.y - 12)
          ctx.lineTo(paratrooper.x + 2, paratrooper.y - 2)
          ctx.stroke()
        }

        ctx.fillStyle = '#111827'
        ctx.fillRect(paratrooper.x - 2, paratrooper.y - 2, 4, 6)
      }

      const cannonBaseX = canvas.width / 2
      const cannonBaseY = horizonY + 18
      const barrelLength = 84
      const barrelThickness = 12
      const angleRad = (cannonAngleDeg * Math.PI) / 180
      const barrelX = Math.sin(angleRad) * barrelLength
      const barrelY = -Math.cos(angleRad) * barrelLength

      if (!isCannonDestroyed) {
        ctx.save()
        ctx.translate(cannonBaseX, cannonBaseY)
        ctx.fillStyle = '#334155'
        ctx.strokeStyle = '#0f172a'
        ctx.lineWidth = 2

        ctx.beginPath()
        ctx.arc(0, 0, 28, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()

        ctx.beginPath()
        ctx.lineCap = 'round'
        ctx.lineWidth = barrelThickness
        ctx.moveTo(0, 0)
        ctx.lineTo(barrelX, barrelY)
        ctx.stroke()

        ctx.fillStyle = '#475569'
        ctx.fillRect(-42, 22, 84, 18)
        ctx.restore()
      } else {
        const explosionPulse = Math.max(0, 1 - cannonExplosionAgeSec * 0.6)
        const explosionRadius = 48 + Math.sin(cannonExplosionAgeSec * 18) * 8

        ctx.fillStyle = `rgba(250, 120, 30, ${0.45 * explosionPulse})`
        ctx.beginPath()
        ctx.arc(cannonBaseX, cannonBaseY, explosionRadius, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = `rgba(255, 214, 87, ${0.75 * explosionPulse})`
        ctx.beginPath()
        ctx.arc(cannonBaseX, cannonBaseY, explosionRadius * 0.58, 0, Math.PI * 2)
        ctx.fill()
      }

      if (isGameOver) {
        ctx.fillStyle = 'rgba(14, 21, 32, 0.58)'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 46px Trebuchet MS, Segoe UI, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('GAME OVER', canvas.width / 2, canvas.height * 0.42)

        if (cannonExplosionAgeSec >= restartDelayAfterGameOverSec) {
          ctx.font = 'bold 24px Trebuchet MS, Segoe UI, sans-serif'
          ctx.fillText('Press any key to start again', canvas.width / 2, canvas.height * 0.52)
        }
      }

      setGameState({
        elapsedSec,
        fps,
        isRunning,
        isGameOver,
        difficultyLevel,
        maxDifficultyLevel,
        cannonAngleDeg,
        activeProjectiles: projectiles.length,
        activeDebris: debrisPieces.length,
        activePlanes: planes.length,
        activeParatroopers: paratroopers.length,
        groundParatroopers: groundParatrooperCount,
      })
      rafId = requestAnimationFrame(draw)
    }

    setGameState((oldState) => ({
      ...oldState,
      isRunning: true,
      isGameOver,
      difficultyLevel: 1,
      maxDifficultyLevel,
      cannonAngleDeg,
      activeProjectiles: projectiles.length,
      activeDebris: debrisPieces.length,
      activePlanes: planes.length,
      activeParatroopers: paratroopers.length,
      groundParatroopers: paratroopers.filter((paratrooper) => paratrooper.isOnGround).length,
    }))
    rafId = requestAnimationFrame(draw)

    return () => {
      isRunning = false
      cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('pointerdown', onPointerDown)
      touchInputRef.current.isLeftPressed = false
      touchInputRef.current.isRightPressed = false
      touchInputRef.current.isFireQueued = false
      setGameState((oldState) => ({
        ...oldState,
        isRunning: false,
        isGameOver,
        difficultyLevel: 1,
        maxDifficultyLevel,
        cannonAngleDeg,
        activeProjectiles: projectiles.length,
        activeDebris: debrisPieces.length,
        activePlanes: planes.length,
        activeParatroopers: paratroopers.length,
        groundParatroopers: paratroopers.filter((paratrooper) => paratrooper.isOnGround).length,
      }))
    }
  }, [canvasSize.height, canvasSize.width, restartSeed])

  return (
    <main className="app-shell">
      <section className="arena">
        <canvas
          ref={canvasRef}
          width={canvasSize.width}
          height={canvasSize.height}
          role="img"
          aria-label="Game canvas"
        />
        <div className="hud-overlay">
          <span>
            State: {gameState.isRunning ? (gameState.isGameOver ? 'game over' : 'running') : 'stopped'}
          </span>
          <span>Time: {gameState.elapsedSec.toFixed(1)}s</span>
          <span>FPS: {gameState.fps.toFixed(0)}</span>
          <span>
            Level: {gameState.difficultyLevel}/{gameState.maxDifficultyLevel}
          </span>
          <span>Angle: {gameState.cannonAngleDeg.toFixed(0)} deg</span>
          <span>Projectiles: {gameState.activeProjectiles}</span>
          <span>Debris: {gameState.activeDebris}</span>
          <span>Planes: {gameState.activePlanes}</span>
          <span>Paratroopers: {gameState.activeParatroopers}</span>
          <span>Ground: {gameState.groundParatroopers}</span>
        </div>
        <section className="touch-controls" aria-label="Touch controls">
          <button
            type="button"
            className="touch-btn"
            aria-label="Turn left"
            onPointerDown={(event) => {
              event.preventDefault()
              setTouchTurnPressed('left', true)
            }}
            onPointerUp={(event) => {
              event.preventDefault()
              setTouchTurnPressed('left', false)
            }}
            onPointerCancel={() => setTouchTurnPressed('left', false)}
            onPointerLeave={() => setTouchTurnPressed('left', false)}
          >
            Left
          </button>
          <button
            type="button"
            className="touch-btn"
            aria-label="Turn right"
            onPointerDown={(event) => {
              event.preventDefault()
              setTouchTurnPressed('right', true)
            }}
            onPointerUp={(event) => {
              event.preventDefault()
              setTouchTurnPressed('right', false)
            }}
            onPointerCancel={() => setTouchTurnPressed('right', false)}
            onPointerLeave={() => setTouchTurnPressed('right', false)}
          >
            Right
          </button>
          <button
            type="button"
            className="touch-btn touch-btn-fire"
            aria-label="Fire"
            onPointerDown={(event) => {
              event.preventDefault()
              queueTouchFire()
            }}
          >
            Fire
          </button>
        </section>
      </section>
    </main>
  )
}

export default App
