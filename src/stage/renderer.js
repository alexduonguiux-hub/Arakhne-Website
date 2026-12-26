import { qrot } from './math.js'

// Everything is projected in pixels around an object's own centre, with a long
// lens, so a pose can be placed on the layout exactly where the design puts it.
const common = `precision highp float;
uniform vec4 uScreen;   // width, height, focal length, minimum mark radius (px)
uniform vec3 uObject;   // centre x, centre y (px from top left), scale (px per metre)
vec3 rot(vec4 q, vec3 p){ return p + 2.*cross(q.xyz, cross(q.xyz, p) + q.w*p); }
vec4 place(vec3 p, float z){
  float w = 1. - p.z*uObject.z/uScreen.z;
  vec2 ndc = vec2(uObject.x*2./uScreen.x - 1., 1. - uObject.y*2./uScreen.y);
  return vec4(ndc*w + p.xy*uObject.z*2./uScreen.xy, z*w, w);
}`

const spiderVertex = bones => `${common}
uniform float uUnit;
uniform vec4 uBones[${bones * 2}];
attribute vec4 aPosition;
attribute vec4 aNormal;
attribute vec4 aInk;
uniform bool uMarks;
uniform vec3 uFine;      // marks: their size, how far they are moved over the skin (metres), and a turn
uniform float uNight;
varying vec4 vStroke;
void main(){
  int slot = int((uMarks ? aInk.y : aPosition.w) + .5)*2;
  vec4 q = uBones[slot];
  vec3 n = normalize(aNormal.xyz), at = aPosition.xyz*uUnit;
  if (uMarks && uFine.y > 0.) {
    vec3 u = normalize(cross(n, abs(n.z) < .8 ? vec3(0., 0., 1.) : vec3(1., 0., 0.)));
    float way = 6.283*fract(sin(dot(aPosition.xyz, vec3(.0129, .0782, .0377)))*437.585) + uFine.z;
    at += (cos(way)*u + sin(way)*cross(n, u))*min(uFine.y, aInk.w*1e-5);
  }
  vec3 p = rot(q, at) + uBones[slot+1].xyz;
  float nz = rot(q, n).z;
  float r = uMarks ? aPosition.w*uUnit*uFine.x : 0.;
  gl_Position = place(p, -(p.z + 1.08*r)*4.2);
  // Some marks are there by day only, some by night only.
  float seen = !uMarks || aInk.z < .5 ? 1. : aInk.z < 1.5 ? 1. - uNight : uNight;
  float radius = max(uScreen.w, 1.01*r*uObject.z/gl_Position.w)*seen;
  float extent = ceil(radius + 1.)*2.;
  gl_PointSize = extent;
  float shade = uMarks ? aInk.x/255. : aNormal.w/127.*(1. - .25*pow(max(0., 1. - abs(nz)), 3.));
  vStroke = vec4(shade, extent, radius, clamp((.64 + nz)*2.6, 0., 1.)*seen);
}`

const spiderFragment = `precision highp float;
varying vec4 vStroke;
uniform bool uMarks;
uniform float uNight;
void main(){
  float a = 1.;
  if (uMarks) a = vStroke.w*clamp(vStroke.z + .53 - length((gl_PointCoord - .5)*vStroke.y*vec2(1.05, .95)), 0., 1.);
  float t = mix(vStroke.x, .99 - vStroke.x*.93, uNight);
  gl_FragColor = vec4(clamp(vec3(t) + vec3(.004, 0., -.012), 0., 1.)*a, a);
}`

const silkVertex = `${common}
uniform float uUnit;
uniform vec4 uTurn;
uniform float uOpen[12];
uniform vec2 uFit;       // horizontal and vertical gather of the outer rings
uniform float uAlpha;
uniform vec4 uClip;      // left, top, right, bottom of where it may be seen
uniform float uSoft;     // how far inside of that it begins to thin out
attribute vec4 aPosition;
attribute vec4 aInk;
attribute vec2 aShift;   // how far this mark has been pulled, metres
varying vec3 vDot;
float gather(float x, float k){ return abs(x) <= .155 ? x : sign(x)*(.155 + (abs(x) - .155)*k); }
void main(){
  int g = int(aInk.y + .5);
  float f = uOpen[g];
  vec3 p = aPosition.xyz*uUnit*f;
  p.xy = vec2(gather(p.x, uFit.x), gather(p.y, uFit.y));
  p.xy += aShift*min(1., f*f);
  p = rot(uTurn, p);
  gl_Position = f < .009 ? vec4(2., 2., 2., 1.) : place(p, 0.);
  float r = aPosition.w*uUnit/16.*f*uObject.z/gl_Position.w;
  float radius = sqrt(r*r + uScreen.w*uScreen.w);
  float extent = ceil(radius + 1.)*2.;
  gl_PointSize = extent;
  float facing = .38 + .62*sqrt(abs(rot(uTurn, vec3(0., 0., 1.)).z));
  float a = aInk.x/255.*min(1., f*3.)*facing*uAlpha;
  if (aPosition.w > 0.) a *= min(1., (r + .007)/(.71*radius));
  vec2 seen = vec2(gl_Position.x/gl_Position.w + 1., 1. - gl_Position.y/gl_Position.w)*.5*uScreen.xy, near = min(seen - uClip.xy, uClip.zw - seen);
  a *= smoothstep(0., uSoft, min(near.x, near.y));
  vDot = vec3(a, extent, radius);
}`

// Strokes of silk that appear one mark after another: the hero title and the prices.
const strokeVertex = `precision highp float;
uniform vec4 uScreen;    // width, height, minimum radius, pixel ratio
uniform vec4 uStroke4;   // corner x, y, time, radius
attribute vec4 aMark;    // x, y, when it is laid, when it is absorbed
varying vec3 vDot;
void main(){
  vec2 at = uStroke4.xy + aMark.xy;
  gl_Position = vec4(at.x*2./uScreen.x - 1., 1. - at.y*2./uScreen.y, 0., 1.);
  float age = uStroke4.z - aMark.z;
  float radius = sqrt(pow(uStroke4.w*(1. + 1.3*exp(-max(age, 0.)*9.))*uScreen.w, 2.) + uScreen.z*uScreen.z);
  float extent = ceil(radius + 1.)*2.;
  gl_PointSize = extent;
  float a = step(0., age)*(1. - smoothstep(aMark.w, aMark.w + .5, uStroke4.z));
  vDot = vec3(a, extent, radius);
}`

const threadVertex = `precision highp float;
uniform vec4 uScreen;
attribute vec4 aDot;     // x, y, radius, alpha
varying vec3 vDot;
void main(){
  gl_Position = vec4(aDot.x*2./uScreen.x - 1., 1. - aDot.y*2./uScreen.y, 0., 1.);
  float radius = sqrt(aDot.z*aDot.z + uScreen.w*uScreen.w);
  float extent = ceil(radius + 1.)*2.;
  gl_PointSize = extent;
  vDot = vec3(aDot.w, extent, radius);
}`

const inkFragment = `precision highp float;
varying vec3 vDot;
uniform vec3 uInk;
uniform bool uStroke;
void main(){
  float a = vDot.x;
  if (!uStroke) a *= clamp(vDot.z + .5 - length((gl_PointCoord - .5)*vDot.y), 0., 1.);
  gl_FragColor = vec4(uInk*a, a);
}`

export function createRenderer(gl, model, web) {
  const { header, data } = model
  const build = (vertex, fragment) => {
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const uniforms = {}
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(program, i)
      uniforms[name.replace('[0]', '')] = gl.getUniformLocation(program, name)
    }
    return { program, u: uniforms, at: name => gl.getAttribLocation(program, name) }
  }
  const buffer = (array, target = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) => {
    const b = gl.createBuffer()
    gl.bindBuffer(target, b)
    gl.bufferData(target, array, usage)
    return b
  }
  const enabled = new Set()
  const bind = attributes => {
    const next = new Set()
    for (const [location, b, type, size = 4] of attributes) {
      if (location < 0) continue
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      if (!enabled.has(location)) { gl.enableVertexAttribArray(location); enabled.add(location) }
      gl.vertexAttribPointer(location, size, type, false, 0, 0)
      next.add(location)
    }
    for (const l of [...enabled]) if (!next.has(l)) { gl.disableVertexAttribArray(l); enabled.delete(l) }
  }

  const spider = build(spiderVertex(header.slots.length), spiderFragment)
  const silk = build(silkVertex, inkFragment)
  const thread = build(threadVertex, inkFragment)
  const stroke = build(strokeVertex, inkFragment)

  const surface = { p: buffer(data.surfacePosition), n: buffer(data.surfaceNormal), i: buffer(data.surfaceIndex, gl.ELEMENT_ARRAY_BUFFER), count: data.surfaceIndex.length }
  const marks = { p: buffer(data.dotPosition), n: buffer(data.dotNormal), k: buffer(data.dotInk), count: data.dotInk.length / 4 }
  const dots = { p: buffer(data.silkPosition), k: buffer(data.silkInk), count: data.silkInk.length / 4 }

  // A faint continuous line under the stippled silk.
  const lines = { p: buffer(web.lineP), k: buffer(web.lineK), count: web.lineK.length / 4 }
  const pulled = { dots: gl.createBuffer(), lines: gl.createBuffer() }
  const scripts = {}
  const upload = (b, array) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, array, gl.DYNAMIC_DRAW) }
  const threadBuffer = gl.createBuffer(), threadLine = gl.createBuffer(), strandBuffer = gl.createBuffer()

  const bones = new Float32Array(header.slots.length * 8)
  gl.enable(gl.CULL_FACE)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, 0)

  return {
    /** Keeps a text as marks [x, y, laid, absorbed] and the pairs of marks a line joins. */
    setScript(name, { marks, joins }) {
      const script = (scripts[name] ??= { marks: gl.createBuffer(), joins: gl.createBuffer() })
      upload(script.marks, marks)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, script.joins)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, joins, gl.STATIC_DRAW)
      Object.assign(script, { points: marks.length / 4, count: joins.length })
    },
    /** width and height in device pixels; every length in `scene` is in CSS pixels. */
    render(width, height, dpr, scene) {
      const { night } = scene
      const ink = [18 + 220 * night, 18 + 217 * night, 18 + 212 * night].map(v => v / 255)
      gl.viewport(0, gl.drawingBufferHeight - height, width, height)
      gl.depthMask(true)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)

      const { web, line, body } = scene
      if (web && web.alpha > 0.002) {
        const hub = qrot(web.turn, [0, 0, header.center[2]])
        gl.useProgram(silk.program)
        gl.uniform4f(silk.u.uScreen, width, height, web.focal * dpr, 0.42 * Math.max(1, dpr * 0.75))
        gl.uniform3f(silk.u.uObject, (web.x + hub[0] * web.size) * dpr, (web.y - hub[1] * web.size) * dpr, web.size * dpr)
        gl.uniform1f(silk.u.uUnit, header.silkScale)
        gl.uniform4fv(silk.u.uTurn, web.turn)
        gl.uniform1fv(silk.u.uOpen, web.open)
        gl.uniform2fv(silk.u.uFit, web.fit)
        gl.uniform1f(silk.u.uAlpha, web.alpha)
        gl.uniform4fv(silk.u.uClip, (web.clip ?? [-1e5, -1e5, 1e5, 1e5]).map(v => v * dpr))
        gl.uniform1f(silk.u.uSoft, (web.soft ?? 1) * dpr)
        const moving = web.motion?.awake
        if (moving) { upload(pulled.dots, web.motion.dots); upload(pulled.lines, web.motion.lines) }
        gl.vertexAttrib2f(silk.at('aShift'), 0, 0) // read when nothing is pulled
        gl.uniform3fv(silk.u.uInk, ink)
        gl.uniform1i(silk.u.uStroke, 1)
        bind([[silk.at('aPosition'), lines.p, gl.SHORT], [silk.at('aInk'), lines.k, gl.UNSIGNED_BYTE], ...(moving ? [[silk.at('aShift'), pulled.lines, gl.FLOAT, 2]] : [])])
        gl.drawArrays(gl.LINES, 0, lines.count)
        gl.uniform1i(silk.u.uStroke, 0)
        bind([[silk.at('aPosition'), dots.p, gl.SHORT], [silk.at('aInk'), dots.k, gl.UNSIGNED_BYTE], ...(moving ? [[silk.at('aShift'), pulled.dots, gl.FLOAT, 2]] : [])])
        gl.drawArrays(gl.POINTS, 0, dots.count)
      }

      const script = scene.script && scripts[scene.script.name]
      if (script) {
        const { x, y, now, radius } = scene.script
        gl.useProgram(stroke.program)
        gl.uniform4f(stroke.u.uScreen, width / dpr, height / dpr, 0.4, dpr)
        gl.uniform4f(stroke.u.uStroke4, x, y, now, radius)
        gl.uniform3fv(stroke.u.uInk, ink)
        bind([[stroke.at('aMark'), script.marks, gl.FLOAT]])
        gl.uniform1i(stroke.u.uStroke, 1)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, script.joins)
        gl.drawElements(gl.LINES, script.count, gl.UNSIGNED_SHORT, 0)
        gl.uniform1i(stroke.u.uStroke, 0)
        gl.drawArrays(gl.POINTS, 0, script.points)
      }

      // Loose strands in flight, as separate pieces [x, y, radius, alpha] pairs, stippled along the way.
      if (scene.strands?.lines.length) {
        gl.useProgram(thread.program)
        gl.uniform4f(thread.u.uScreen, width / dpr, height / dpr, 1, 0)
        gl.uniform3fv(thread.u.uInk, ink)
        gl.uniform1i(thread.u.uStroke, 1)
        upload(strandBuffer, scene.strands.lines)
        bind([[thread.at('aDot'), strandBuffer, gl.FLOAT]])
        gl.drawArrays(gl.LINES, 0, scene.strands.lines.length / 4)
        gl.uniform1i(thread.u.uStroke, 0)
        gl.uniform4f(thread.u.uScreen, width, height, 1, 0.42 * Math.max(1, dpr * 0.75))
        for (let i = 0; i < scene.strands.dots.length; i++) if (i % 4 !== 3) scene.strands.dots[i] *= dpr
        upload(threadBuffer, scene.strands.dots)
        bind([[thread.at('aDot'), threadBuffer, gl.FLOAT]])
        gl.drawArrays(gl.POINTS, 0, scene.strands.dots.length / 4)
      }

      if (line && line.dots.length) {
        gl.useProgram(thread.program)
        gl.uniform4f(thread.u.uScreen, width / dpr, height / dpr, 1, 0)
        gl.uniform3fv(thread.u.uInk, ink)
        gl.uniform1i(thread.u.uStroke, 1)
        gl.bindBuffer(gl.ARRAY_BUFFER, threadLine)
        gl.bufferData(gl.ARRAY_BUFFER, line.path, gl.DYNAMIC_DRAW)
        bind([[thread.at('aDot'), threadLine, gl.FLOAT]])
        gl.drawArrays(gl.LINE_STRIP, 0, line.path.length / 4)
        gl.uniform1i(thread.u.uStroke, 0)
        gl.uniform4f(thread.u.uScreen, width, height, 1, 0.42 * Math.max(1, dpr * 0.75))
        for (let i = 0; i < line.dots.length; i++) if (i % 4 !== 3) line.dots[i] *= dpr
        gl.bindBuffer(gl.ARRAY_BUFFER, threadBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, line.dots, gl.DYNAMIC_DRAW)
        bind([[thread.at('aDot'), threadBuffer, gl.FLOAT]])
        gl.drawArrays(gl.POINTS, 0, line.dots.length / 4)
      }

      if (body) {
        header.slots.forEach((joint, slot) => {
          bones.set(body.rotations[joint], slot * 8)
          bones.set(body.translations[joint], slot * 8 + 4)
        })
        gl.useProgram(spider.program)
        gl.uniform4f(spider.u.uScreen, width, height, body.focal * dpr, 0.64)
        gl.uniform3f(spider.u.uObject, body.x * dpr, body.y * dpr, body.size * dpr)
        gl.uniform1f(spider.u.uUnit, header.scale)
        gl.uniform1f(spider.u.uNight, night)
        gl.uniform4fv(spider.u.uBones, bones)
        gl.enable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.uniform1i(spider.u.uMarks, 0)
        bind([[spider.at('aPosition'), surface.p, gl.SHORT], [spider.at('aNormal'), surface.n, gl.BYTE]])
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, surface.i)
        gl.drawElements(gl.TRIANGLES, surface.count, gl.UNSIGNED_SHORT, 0)
        gl.enable(gl.BLEND)
        gl.depthMask(false)
        gl.uniform1i(spider.u.uMarks, 1)
        bind([[spider.at('aPosition'), marks.p, gl.SHORT], [spider.at('aNormal'), marks.n, gl.BYTE], [spider.at('aInk'), marks.k, gl.UNSIGNED_BYTE]])
        // Close to, the marks are smaller and there are more of them, so the shade stays the same.
        const fine = body.fine ?? 0, far = 1 - 0.42 * fine, more = fine > 0.02 ? Math.sqrt((1 - far * far) / 2) : 0
        for (const [size, off, turn] of more ? [[far, 0, 0], [more, 0.001, 0], [more, 0.0016, 2.4]] : [[1, 0, 0]]) {
          gl.uniform3f(spider.u.uFine, size, off, turn)
          gl.drawArrays(gl.POINTS, 0, marks.count)
        }
      }
    },
    clear() {
      gl.depthMask(true)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    },
  }
}
