import { vertex, fragment } from "./stage-forms"

export type Frame = {
  mix: Float32Array
  time: number
  pointer: Float32Array
  drops: Float32Array
  signal: Float32Array
  center: number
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
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const mode = uniform("mode"),
    opacity = uniform("opacity"),
    time = uniform("time"),
    signal = uniform("signal"),
    pointer = uniform("pointer"),
    drops = uniform("drops[0]"),
    center = uniform("center")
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
      const cols = Math.max(164, Math.min(530, Math.ceil(width / 3.3)))
      const rows = Math.max(96, Math.min(140, Math.ceil(Math.min(height, width * 1.35) / 6.7)))
      points = cols * rows
      gl.uniform1f(uniform("density"), Math.max(1, width / (cols * 3.3)))
      const data = new Float32Array(points * 5)
      let random = 1337
      for (let i = 0; i < points; i++) {
        data[i * 5] = ((i % cols) + 0.5) / cols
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
      gl.uniform1f(center, frame.center)
      gl.uniform3fv(signal, frame.signal)
      gl.uniform3fv(pointer, frame.pointer)
      gl.uniform4fv(drops, frame.drops)
      for (let i = 0; i < 3; i++) {
        if (frame.mix[i] < 0.001) continue
        gl.uniform1i(mode, i)
        gl.uniform1f(opacity, frame.mix[i])
        gl.drawArrays(gl.POINTS, 0, points)
      }
    },
    dispose() {
      gl.deleteProgram(program)
      gl.deleteBuffer(buffer)
    },
  }
}
