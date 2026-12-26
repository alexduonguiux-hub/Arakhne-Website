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

// Silk. A thread is a ribbon as wide as it is told to be, in pixels, whatever the size and the angle
// of what it belongs to. `on` is what it runs on: the web itself, or text (letters, and what ties them to the web).
const silkVertex = on => `${common}
#define ${on}
uniform float uUnit;
uniform vec4 uTurn;
uniform float uAlpha;
uniform vec2 uWide;      // pixels to a unit of width, and 1; or 0 for the bare course
uniform float uAhead;    // a few pixels, in its own measures
attribute vec4 aPlace;   // x, y, side, width
attribute vec3 aCourse;  // the way it runs there, and how strong it is
attribute vec2 aTag;     // web: its group; text: when it is laid, when it is absorbed
attribute vec2 aShift;   // how far it has been pulled there, metres
attribute vec3 aLaid;    // where the web and the title are tied together: how far it is drawn aside, and how much fainter it is
uniform float uLaid;
uniform vec4 uEdge;     // over how much of the screen it thins out toward the sides, the top and the bottom, and how much of it is left there
varying vec4 vLine;      // distance from the middle, half the width, strength, age
varying float vFull;     // how far the letter it belongs to has filled in
#ifdef WEB
uniform float uOpen[12];
uniform vec2 uFit;       // horizontal and vertical gather of the outer rings
uniform vec4 uClip;      // left, top, right, bottom of where it may be seen
uniform float uSoft;     // how far inside of that it begins to thin out
float gather(float x, float k){ return abs(x) <= .155 ? x : sign(x)*(.155 + (abs(x) - .155)*k); }
#else
uniform float uNow;
uniform float uStay;     // how much of the threads is left when the text has filled in
uniform float uEven;     // whether they are then no more than its smooth edge
#endif
vec4 seat(vec2 at, float f){
  vec2 p = at*uUnit*f;
#ifdef WEB
  p = vec2(gather(p.x, uFit.x), gather(p.y, uFit.y));
#endif
  return place(rot(uTurn, vec3(p + (aShift + aLaid.xy*uLaid)*min(1., f*f), 0.)), 0.);
}
void main(){
  float f = 1., a = aCourse.z*uAlpha, wide = aPlace.w, age = 1.;
  vFull = 1.;
#ifdef WEB
  f = uOpen[int(aTag.x + .5)];
  a *= min(1., f*3.);
#else
  age = uNow - aTag.x;
  wide *= 1. + 1.2*exp(-max(age, 0.)*9.);
  vFull = smoothstep(aTag.y, aTag.y + .5, uNow);
  a *= 1. - vFull*(1. - uStay);
#endif
  a *= 1. - aLaid.z*uLaid;
  a *= .38 + .62*sqrt(abs(rot(uTurn, vec3(0., 0., 1.)).z));
  vec4 here = seat(aPlace.xy, f), ahead = seat(aPlace.xy + aCourse.xy*uAhead, f);
  vec2 way = (ahead.xy/ahead.w - here.xy/here.w)*uScreen.xy;
  way /= max(length(way), 1e-6);
  wide *= uWide.x;
#ifndef WEB
  wide = mix(wide, 1., vFull*uEven);
  a = mix(a, .4*uAlpha, vFull*uEven);
#endif
  float half_ = max(.5, .5*wide), reach = (half_ + 1.)*aPlace.z*uWide.y;
  vec2 part = vec2(here.x/here.w + 1., 1. - here.y/here.w)*.5, seen = part*uScreen.xy;
  a *= mix(uEdge.w, 1., smoothstep(0., uEdge.x, min(part.x, 1. - part.x))*smoothstep(0., uEdge.y, part.y)*smoothstep(0., uEdge.z, 1. - part.y));
#ifdef WEB
  vec2 near = min(seen - uClip.xy, uClip.zw - seen);
  a *= smoothstep(0., uSoft, min(near.x, near.y));
#endif
  gl_Position = f < .009 ? vec4(2., 2., 2., 1.) : here + vec4(vec2(-way.y, way.x)*reach*2./uScreen.xy*here.w, 0., 0.);
  vLine = vec4(reach, half_, a*min(1., wide), age);
}`

// Threads that are new in every picture, already in pixels: the one at her tail, and silk in the air.
const threadVertex = `precision highp float;
uniform vec3 uScreen;    // width and height in CSS pixels, pixel ratio
attribute vec4 aAt;      // x, y, side times width, strength
attribute vec2 aWay;
varying vec4 vLine;
varying float vFull;
void main(){
  vFull = 1.;
  float wide = abs(aAt.z)*uScreen.z, half_ = max(.5, .5*wide), reach = (half_ + 1.)*sign(aAt.z);
  vec2 at = aAt.xy + vec2(-aWay.y, aWay.x)*reach/uScreen.z;
  gl_Position = vec4(at.x*2./uScreen.x - 1., 1. - at.y*2./uScreen.y, 0., 1.);
  vLine = vec4(reach, half_, aAt.w*min(1., wide), 1.);
}`

const inkFragment = `precision highp float;
varying vec4 vLine;
varying float vFull;
uniform vec3 uInk;
uniform float uFlat;     // how much of a plain shape
void main(){
  float a = uFlat > 0. ? uFlat*vFull : step(0., vLine.w)*vLine.z*clamp(vLine.y + .5 - abs(vLine.x), 0., 1.);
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
  const silk = build(silkVertex('WEB'), inkFragment)
  const text = build(silkVertex('TEXT'), inkFragment)
  const thread = build(threadVertex, inkFragment)

  const surface = { p: buffer(data.surfacePosition), n: buffer(data.surfaceNormal), i: buffer(data.surfaceIndex, gl.ELEMENT_ARRAY_BUFFER), count: data.surfaceIndex.length }
  const marks = { p: buffer(data.dotPosition), n: buffer(data.dotNormal), k: buffer(data.dotInk), count: data.dotInk.length / 4 }
  const upload = (b, array, usage = gl.DYNAMIC_DRAW) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, array, usage) }
  // The title alone can have more corners than 16 bits can count.
  const long = Boolean(gl.getExtension('OES_element_index_uint')), Joins = long ? Uint32Array : Uint16Array, COUNT = long ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, BYTES = Joins.BYTES_PER_ELEMENT
  /** Threads from strands.js on the card. */
  const strands = ({ place, course, tags, laid, joins }, kept = {}) => {
    for (const [name, array] of Object.entries({ place, course, tags, laid })) upload((kept[name] ??= gl.createBuffer()), Float32Array.from(array), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, (kept.joins ??= gl.createBuffer()))
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Joins.from(joins), gl.STATIC_DRAW)
    return Object.assign(kept, { shift: kept.shift ?? gl.createBuffer(), count: joins.length })
  }
  const orb = strands(web.strands), scripts = {}
  const stripAt = gl.createBuffer(), stripWay = gl.createBuffer()

  const bones = new Float32Array(header.slots.length * 8)
  gl.enable(gl.CULL_FACE)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, 0)

  let ink = [0, 0, 0], frame = [0, 0, 1]
  const WHOLE = [1e-3, 1e-3, 1e-3, 1] // silk that is as strong at the edges of the screen as in the middle

  /** Makes a program ready for silk that lies on `on` ({ x, y, size, focal, turn, alpha }); `unit` turns its measures into metres. */
  function begin(program, on, unit, thick) {
    const [width, height, dpr] = frame, { turn = [0, 0, 0, 1], size, focal, alpha = 1 } = on, hub = qrot(turn, [0, 0, on.deep ?? header.center[2]])
    gl.useProgram(program.program)
    gl.uniform4f(program.u.uScreen, width, height, focal * dpr, 1)
    gl.uniform3f(program.u.uObject, (on.x + hub[0] * size) * dpr, (on.y - hub[1] * size) * dpr, size * dpr)
    gl.uniform1f(program.u.uUnit, unit)
    gl.uniform4fv(program.u.uTurn, turn)
    gl.uniform1f(program.u.uAlpha, alpha)
    gl.uniform2f(program.u.uWide, thick * dpr, 1)
    gl.uniform1f(program.u.uAhead, 3 / (size * unit))
    gl.uniform3fv(program.u.uInk, ink)
    gl.uniform1f(program.u.uFlat, 0)
    gl.uniform4fv(program.u.uEdge, on.edge ?? WHOLE)
  }
  /** Its threads; `shift` is how far each of their corners has been pulled. */
  function hold(program, kept, shift, laid = 0) {
    gl.uniform1f(program.u.uLaid, laid)
    if (!laid) gl.vertexAttrib3f(program.at('aLaid'), 0, 0, 0)
    if (shift) upload(kept.shift, shift)
    else gl.vertexAttrib2f(program.at('aShift'), 0, 0)
    bind([[program.at('aPlace'), kept.place, gl.FLOAT], [program.at('aCourse'), kept.course, gl.FLOAT, 3], [program.at('aTag'), kept.tags, gl.FLOAT, 2], ...(shift ? [[program.at('aShift'), kept.shift, gl.FLOAT, 2]] : []), ...(laid ? [[program.at('aLaid'), kept.laid, gl.FLOAT, 3]] : [])])
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kept.joins)
  }

  function drawWeb(web) {
    if (!web || !(web.alpha > 0.002)) return
    begin(silk, web, 1, Math.min(1.5, Math.max(0.72, web.size / 2000)))
    gl.uniform1fv(silk.u.uOpen, web.open)
    gl.uniform2fv(silk.u.uFit, web.fit)
    gl.uniform4fv(silk.u.uClip, (web.clip ?? [-1e5, -1e5, 1e5, 1e5]).map(v => v * frame[2]))
    gl.uniform1f(silk.u.uSoft, (web.soft ?? 1) * frame[2])
    hold(silk, orb, web.motion?.awake && web.motion.shift, web.laid)
    gl.drawElements(gl.TRIANGLES, orb.count, COUNT, 0)
  }

  /** Text made of silk. If it is part of the web, no strand is to be seen inside of its letters: they end at the outlines. */
  function drawText(script) {
    const kept = script && scripts[script.name]
    if (!kept || script.alpha <= 0.002) return
    begin(text, script, script.unit ?? 1, 1)
    gl.uniform1f(text.u.uNow, script.now)
    gl.uniform1f(text.u.uStay, kept.fill && !script.full ? 1 : 0)
    gl.uniform1f(text.u.uEven, 0)
    hold(text, kept, script.shift, script.laid)
    const done = kept.fill && script.done && script.alpha >= 1
    if (kept.fill) {
      // First what comes under the letters, then a hole for each, or ink where they are to be full, then its outline.
      gl.drawElements(gl.TRIANGLES, kept.under, COUNT, 0)
      gl.uniform4fv(text.u.uEdge, WHOLE)
      gl.uniform2f(text.u.uWide, 1, 0)
      gl.uniform1f(text.u.uFlat, script.alpha ?? 1)
      gl.uniform1f(text.u.uNow, 1e6)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kept.fill)
      gl.enable(gl.STENCIL_TEST)
      gl.colorMask(false, false, false, false)
      gl.stencilFunc(gl.ALWAYS, 0, 255)
      gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP)
      gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP)
      gl.drawElements(gl.TRIANGLES, kept.filled, COUNT, 0)
      gl.colorMask(true, true, true, true)
      gl.stencilFunc(gl.NOTEQUAL, 128, 127)
      if (done) {
        // Full letters hide whatever is behind them: ink, once, wherever there is a letter.
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
        gl.drawElements(gl.TRIANGLES, 6, COUNT, kept.filled * BYTES)
      } else {
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawElements(gl.TRIANGLES, kept.filled, COUNT, 0)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        if (script.full) {
          gl.stencilFunc(gl.EQUAL, 128, 255)
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
          gl.uniform1f(text.u.uNow, script.now)
          gl.drawElements(gl.TRIANGLES, kept.filled, COUNT, 0)
        }
      }
      gl.disable(gl.STENCIL_TEST)
      gl.uniform2f(text.u.uWide, frame[2], 1)
      gl.uniform1f(text.u.uFlat, 0)
      gl.uniform1f(text.u.uNow, script.now)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kept.joins)
    }
    // Letters that are full keep their contours, as an edge and nothing else, and none of the silk about them.
    let from = kept.under ?? 0
    if (kept.fill && script.full) {
      gl.uniform1f(text.u.uEven, 1)
      gl.drawElements(gl.TRIANGLES, kept.edges - from, COUNT, from * BYTES)
      gl.uniform1f(text.u.uEven, 0)
      from = kept.edges
    }
    if (!done) gl.drawElements(gl.TRIANGLES, kept.count - from, COUNT, from * BYTES)
  }

  function drawStrip(strip) {
    if (!strip?.at.length) return
    gl.useProgram(thread.program)
    gl.uniform3f(thread.u.uScreen, frame[0] / frame[2], frame[1] / frame[2], frame[2])
    gl.uniform3fv(thread.u.uInk, ink)
    gl.uniform1f(thread.u.uFlat, 0)
    upload(stripAt, Float32Array.from(strip.at))
    upload(stripWay, Float32Array.from(strip.way))
    bind([[thread.at('aAt'), stripAt, gl.FLOAT], [thread.at('aWay'), stripWay, gl.FLOAT, 2]])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip.at.length / 4)
  }

  return {
    /** The most points a text can have. */
    most: long ? 1e6 : 32767,
    /**
     * Keeps a text as threads. `under` is how many of its joins come before the letters, `edges` how many
     * there are with the contours themselves, and `fill` the triangles that cover them, fan by fan, if they are to hide what is behind;
     * its last two cover all of it at once.
     */
    setScript(name, threads, { fill, under, edges } = {}) {
      const kept = (scripts[name] = strands(threads, scripts[name]))
      if (!fill) return
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, (kept.fill ??= gl.createBuffer()))
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Joins.from(fill), gl.STATIC_DRAW)
      Object.assign(kept, { under, edges, filled: fill.length - 6 })
    },
    /** How far each corner of the web is drawn aside where it is tied to the title, in metres, and how much fainter it is there. */
    setWeave(laid) { upload(orb.laid, laid, gl.STATIC_DRAW) },
    /** width and height in device pixels; every length in `scene` is in CSS pixels. */
    render(width, height, dpr, scene) {
      const { night, body } = scene
      ink = [18 + 220 * night, 18 + 217 * night, 18 + 212 * night].map(v => v / 255)
      frame = [width, height, dpr]
      gl.viewport(0, gl.drawingBufferHeight - height, width, height)
      gl.depthMask(true)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      drawWeb(scene.web)
      drawText(scene.title)
      drawText(scene.script)
      drawStrip(scene.strands)
      drawStrip(scene.line)
      gl.enable(gl.CULL_FACE)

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
