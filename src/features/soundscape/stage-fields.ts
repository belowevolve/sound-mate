import { fabricMesh, fabricVertex, stageFragment } from "./fabric-mesh"

function createProgram(gl: WebGLRenderingContext, fragment: string) {
  const program = gl.createProgram()
  if (!program) return
  for (const [type, source] of [
    [gl.VERTEX_SHADER, fabricVertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) continue
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.bindAttribLocation(program, 0, "a")
  gl.linkProgram(program)
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
  gl.deleteProgram(program)
}

const historySize = 64
const historyStep = 1 / 40

export function createFields(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    depth: false,
    stencil: false,
  })
  if (!gl) return

  const mesh = createProgram(gl, fabricMesh)
  const stage = createProgram(gl, stageFragment)
  const buffer = gl.createBuffer()
  const colors = gl.createTexture()
  const target = gl.createFramebuffer()
  const rhythm = gl.createTexture()
  function dispose() {
    if (!gl) return
    if (mesh) gl.deleteProgram(mesh)
    if (stage) gl.deleteProgram(stage)
    gl.deleteTexture(colors)
    gl.deleteTexture(rhythm)
    gl.deleteFramebuffer(target)
    gl.deleteBuffer(buffer)
  }
  if (!mesh || !stage || !buffer || !colors || !target || !rhythm) {
    dispose()
    return
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, colors)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, rhythm)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    historySize,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(historySize * 4),
  )
  gl.activeTexture(gl.TEXTURE0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colors, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  const meshRes = gl.getUniformLocation(mesh, "uRes")
  const meshTime = gl.getUniformLocation(mesh, "uT")
  const meshPointer = gl.getUniformLocation(mesh, "uPtr")
  const meshSound = gl.getUniformLocation(mesh, "uSignal")
  const stageRes = gl.getUniformLocation(stage, "uRes")
  const meshMix = gl.getUniformLocation(mesh, "uMix")
  const body = gl.getUniformLocation(mesh, "uVoices")
  const meshDrops = gl.getUniformLocation(mesh, "uDrops[0]")
  const meshHead = gl.getUniformLocation(mesh, "uHead")
  const palette = getComputedStyle(canvas)
  const colorsByName = {
    uBase: "--studio-base-rgb",
    uInk: "--studio-ink-rgb",
    uLofi: "--studio-lofi-rgb",
    uWaterLight: "--studio-water-rgb",
    uSleep: "--studio-sleep-rgb",
  }
  for (const [name, token] of Object.entries(colorsByName)) {
    const channels = palette
      .getPropertyValue(token)
      .trim()
      .split(/\s+/)
      .map((value) => Number(value) / 255)
    for (const program of [mesh, stage]) {
      const location = gl.getUniformLocation(program, name)
      if (!location) continue
      gl.useProgram(program)
      gl.uniform3fv(location, channels)
    }
  }
  gl.useProgram(mesh)
  gl.uniform1i(gl.getUniformLocation(mesh, "uRhythm"), 1)
  const stageWater = gl.getUniformLocation(stage, "uWater")
  const stageDrops = gl.getUniformLocation(stage, "uDrops[0]")
  const stageCell = gl.getUniformLocation(stage, "uCell")
  let fieldWidth = 0
  let fieldHeight = 0
  let pixelRatio = 1
  let historyHead = 0
  let sampledAt = 0
  const sample = new Uint8Array(4)

  return {
    resize(width: number, height: number) {
      pixelRatio = Math.min(
        window.devicePixelRatio || 1,
        3,
        Math.sqrt(7_500_000 / (width * height)),
      )
      canvas.width = Math.max(1, Math.round(width * pixelRatio))
      canvas.height = Math.max(1, Math.round(height * pixelRatio))
      fieldWidth = Math.max(1, Math.ceil(width / 5))
      fieldHeight = Math.max(1, Math.ceil(height / 5))
      gl.bindTexture(gl.TEXTURE_2D, colors)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        fieldWidth,
        fieldHeight,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      )
    },
    draw(
      seconds: number,
      mix: Float32Array,
      pointer: { x: number; y: number; strength: number },
      sound: {
        kick: number
        bass: number
        snare: number
        keys: number
        piano: number
        room: number
        water: number
      },
      drops: Float32Array,
    ) {
      if (seconds - sampledAt >= historyStep) {
        sampledAt = Math.max(sampledAt + historyStep, seconds - historyStep)
        historyHead = (historyHead + 1) % historySize
        sample[0] = sound.kick * 255
        sample[1] = sound.snare * 255
        sample[2] = sound.keys * 255
        gl.activeTexture(gl.TEXTURE1)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, historyHead, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample)
        gl.activeTexture(gl.TEXTURE0)
      }
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.viewport(0, 0, fieldWidth, fieldHeight)
      gl.useProgram(mesh)
      gl.uniform2f(meshRes, fieldWidth, fieldHeight)
      gl.uniform1f(meshTime, seconds)
      gl.uniform3f(meshPointer, pointer.x, pointer.y, pointer.strength)
      gl.uniform2f(meshSound, sound.piano, sound.room)
      gl.uniform3fv(meshMix, mix)
      gl.uniform2f(body, sound.bass, sound.water)
      gl.uniform2f(
        meshHead,
        (historyHead + 0.5) / historySize,
        Math.max(0, seconds - sampledAt) / historyStep / historySize,
      )
      gl.uniform4fv(meshDrops, drops)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindTexture(gl.TEXTURE_2D, colors)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(stage)
      gl.uniform2f(stageRes, canvas.width, canvas.height)
      gl.uniform1f(stageWater, mix[1])
      gl.uniform4fv(stageDrops, drops)
      gl.uniform1f(stageCell, pixelRatio * 4.0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose,
  }
}
