// What the graphics card has been told already it is not told again. three sets up all the attributes of an instanced shape anew at every draw of it, and takes up a buffer for each: of some
// five thousand calls for a picture on the Low level two thousand said what was so anyway, and each costs the page a little, and the browser's own drawing process a little more.
// So it is noted here what each set of attributes (a vertex array) holds, only a change is passed on, and a buffer of corners is taken up only when something is done with it.

/** Watch a WebGL 2 context in this way, from now on. (With WebGL 1 all stays as it is.) */
export function spare(gl) {
  if (!gl || !gl.bindVertexArray) return;
  const CORNERS = gl.ARRAY_BUFFER, ORDER = gl.ELEMENT_ARRAY_BUFFER, own = {}; for (const k of ['bindVertexArray', 'deleteVertexArray', 'bindBuffer', 'deleteBuffer', 'vertexAttribPointer', 'vertexAttribIPointer', 'bufferData', 'bufferSubData', 'getBufferSubData', 'copyBufferSubData', 'getBufferParameter']) own[k] = gl[k].bind(gl);
  let sets, plain, array, set, want, have; // (each set of attributes: what it holds; the one that is there without any; the one in use, and what it holds; the buffer asked for last, and the one really taken up)
  const forget = () => { sets = new WeakMap(); plain = { at: [], order: undefined }; array = null; set = plain; want = have = null; };
  forget(); own.bindVertexArray(null); own.bindBuffer(CORNERS, null);
  const take = () => { if (have !== want) { have = want; own.bindBuffer(CORNERS, want); } };
  gl.bindVertexArray = (v = null) => { if (v === array) return; own.bindVertexArray(v); array = v; if (!v) set = plain; else if (!(set = sets.get(v))) sets.set(v, (set = { at: [], order: undefined })); };
  gl.deleteVertexArray = (v) => { if (v && v === array) { array = null; set = plain; } if (v) sets.delete(v); own.deleteVertexArray(v); };
  gl.bindBuffer = (kind, b = null) => { if (kind === CORNERS) want = b; else if (kind !== ORDER) own.bindBuffer(kind, b); else if (set.order !== b) { set.order = b; own.bindBuffer(kind, b); } };
  gl.deleteBuffer = (b) => { if (want === b) want = null; if (have === b) have = null; if (set.order === b) set.order = undefined; for (const a of set.at) if (a && a.b === b) a.b = undefined; own.deleteBuffer(b); };
  gl.vertexAttribPointer = (i, size, type, norm, stride, offset) => {
    const a = set.at[i] || (set.at[i] = { b: undefined }); if (a.b === want && a.size === size && a.type === type && a.norm === norm && a.stride === stride && a.offset === offset) return;
    take(); own.vertexAttribPointer(i, size, type, norm, stride, offset); a.b = want; a.size = size; a.type = type; a.norm = norm; a.stride = stride; a.offset = offset;
  };
  gl.vertexAttribIPointer = (i, ...rest) => { take(); own.vertexAttribIPointer(i, ...rest); if (set.at[i]) set.at[i].b = undefined; };
  for (const k of ['bufferData', 'bufferSubData', 'getBufferSubData', 'copyBufferSubData', 'getBufferParameter']) gl[k] = (...a) => { take(); return own[k](...a); };
  gl.canvas.addEventListener('webglcontextlost', forget, true); // (all of it is gone then, and is made anew when the card is there again)
}
