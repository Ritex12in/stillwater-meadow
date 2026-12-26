// A few helpers for drawing with plain WebGL2, where three.js is not wanted: the opening's planet, which is
// drawn in a worker, and the painting of the globe (world/globepaint.js), which any context can do.

/**
 * A program from its two shaders. The browser puts it together on the side: `done()` says whether it is ready (without waiting),
 * and `use()` puts it on, waiting if need be. `u(name)` is a uniform's place (kept once found).
 */
export function program(gl, vert, frag, name = 'shader') {
  const p = gl.createProgram(), aside = gl.getExtension('KHR_parallel_shader_compile'), at = new Map(); let checked = false;
  const made = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].map(([kind, text]) => { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p);
  const check = () => { checked = true; if (gl.isContextLost()) return; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${made.map((s) => gl.getShaderInfoLog(s)).join(' ')} ${gl.getProgramInfoLog(p)}`); made.forEach((s) => gl.deleteShader(s)); };
  return { p, done: () => checked || !aside || gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR), use() { if (!checked) check(); gl.useProgram(p); }, u: (n) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n); } };
}
/** Wait (without stopping anything) until some programs are ready. */
export async function whenDone(...list) { while (list.some((S) => !S.done())) await new Promise((r) => setTimeout(r, 8)); }
/** An empty texture of a kind (TEXTURE_2D or TEXTURE_CUBE_MAP), `size` wide and high, eight bits a channel, with room for its smaller copies. */
export function blank(gl, kind, size, mips = true) {
  const t = gl.createTexture(); gl.bindTexture(kind, t); gl.texStorage2D(kind, mips ? Math.floor(Math.log2(size)) + 1 : 1, gl.RGBA8, size, size);
  gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(kind, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sharp = mips && gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) gl.texParameteri(kind, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}
/** Four numbers a cell, read one by one in a shader (texelFetch). */
export function table(gl, w, h, data) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
}
/** A mesh from one list of numbers, `parts` of them (2, 3, ...) to each of its attributes in turn, and the order to draw them in. */
export function mesh(gl, parts, data, index = null) {
  const vao = gl.createVertexArray(), stride = parts.reduce((a, b) => a + b, 0), held = [gl.createBuffer()]; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, held[0]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  let at = 0; parts.forEach((n, k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, stride * 4, at * 4); at += n; });
  if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, (held[1] = gl.createBuffer())); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); } gl.bindVertexArray(null);
  const n = index ? index.length : data.length / stride, type = index && index.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  return { vao, n, draw(kind = gl.TRIANGLES) { gl.bindVertexArray(vao); if (index) gl.drawElements(kind, n, type, 0); else gl.drawArrays(kind, 0, n); }, free() { gl.deleteVertexArray(vao); held.forEach((b) => gl.deleteBuffer(b)); } };
}
/** A shader over the whole picture: three corners, no mesh needed. `vAt` runs from -1 to 1 each way. */
export const WHOLE = `#version 300 es
out vec2 vAt; void main() { vAt = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(vAt, 0.0, 1.0); }`;
