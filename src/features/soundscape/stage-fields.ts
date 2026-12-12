import { vertex, fragment } from "./stage-forms"

export type Frame = {
  mix: Float32Array
  time: number
  pointer: Float32Array
  drops: Float32Array
  signal: Float32Array
  pulses: Float32Array
}

export function createFields(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  })
  if (!gl) return
  const program = gl.createProgram()
  if (!program) return
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) continue
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Stage shader could not link", gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const weights = uniform("weights"),
    time = uniform("time"),
    signal = uniform("signal[0]"),
    pointer = uniform("pointer"),
    drops = uniform("drops[0]"),
    pulses = uniform("pulses[0]")
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  gl.clearColor(9 / 255, 10 / 255, 14 / 255, 1)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (const [name, count, offset] of [
    ["grid", 2, 0],
    ["seed", 3, 8],
  ] as const) {
    const location = gl.getAttribLocation(program, name)
    gl.vertexAttribPointer(location, count, gl.FLOAT, false, 20, offset)
    gl.enableVertexAttribArray(location)
  }
  let points = 0
  return {
    resize(width: number, height: number) {
      const ratio = Math.min(devicePixelRatio, 2.25, Math.sqrt(3300000 / (width * height)))
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uniform("size"), width, height)
      gl.uniform1f(uniform("scale"), ratio)
      const cols = Math.max(112, Math.min(480, Math.ceil(width / 4)))
      const rows = Math.max(96, Math.min(234, 2 * Math.ceil(height / 8)))
      const cells = cols * rows
      // Add 96 spare points per drop so a splash never borrows moving particles.
      points = cells + 4 * 96
      gl.uniform2f(uniform("cells"), cols, rows)
      const data = new Float32Array(points * 5)
      let random = 1337
      for (let i = 0; i < points; i++) {
        data[i * 5] = i < cells ? ((i % cols) + 0.5) / cols : 1 + Math.floor((i - cells) / 96)
        data[i * 5 + 1] = (Math.floor(i / cols) + 0.5) / rows
        for (let j = 2; j < 5; j++) {
          random = (Math.imul(random, 1664525) + 1013904223) >>> 0
          data[i * 5 + j] = random / 4294967296
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    },
    draw(frame: Frame) {
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(time, frame.time)
      gl.uniform4fv(pulses, frame.pulses)
      gl.uniform3fv(signal, frame.signal)
      gl.uniform3fv(pointer, frame.pointer)
      gl.uniform4fv(drops, frame.drops)
      gl.uniform3fv(weights, frame.mix)
      gl.drawArrays(gl.POINTS, 0, points)
    },
    dispose() {
      gl.deleteProgram(program)
      gl.deleteBuffer(buffer)
    },
  }
}
