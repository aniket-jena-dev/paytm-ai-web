// Each bar is a rounded, deep glass fin. One instanced mesh, one draw call.
// The same silhouette is available before hydration and without a GPU.
export const levels = [.15, .28, .47, .65, .50, .76, 1, .84, .57, .69, .48, .29, .15];

const vertex = `#version 300 es
  uniform vec2 pointer;
  uniform vec2 playback;
  uniform float aspect;
  in vec3 sphere;
  in float cap;
  in float height;
  out vec3 normal;
  out vec3 local;
  out float tone;
  out vec3 position;

  mat2 rotate(float a) {
    return mat2(cos(a), sin(a), -sin(a), cos(a));
  }

  void main() {
    float id = float(gl_InstanceID);
    tone = id / 12.;
    float signal = sin(playback.y*11. + id*1.45) * .16 - .03;
    float halfLength = 1.61 * height * (1. + signal * playback.x);
    vec3 scale = vec3(.163, .20, .47);
    vec3 p = sphere * scale;
    p.y += cap * (halfLength - scale.y);
    local = vec3(sphere.x, p.y / halfLength, sphere.z);
    normal = sphere / scale;

    p.x += (id - 6.) * .398;
    mat2 yaw = rotate(.36 + pointer.x*.18);
    mat2 pitch = rotate(-.26 + pointer.y*.21);
    mat2 roll = rotate(.115 + pointer.y*.085);
    p.xz = yaw * p.xz;
    normal.xz = yaw * normal.xz;
    p.yz = pitch * p.yz;
    normal.yz = pitch * normal.yz;
    p.xy = roll * p.xy;
    normal.xy = roll * normal.xy;
    position = p;
    float view = 1. - p.z/13.;
    gl_Position = vec4(p.xy * vec2(1., aspect)/2.89, -p.z*.28, view);
  }`;

const fragment = `#version 300 es
  precision highp float;
  in vec3 normal;
  in vec3 local;
  in vec3 position;
  in float tone;
  out vec4 color;

  // Reflections from a curved light box and two narrow studio strips.
  float strip(float x, float width) {
    return exp(-pow(abs(x) / width, 2.));
  }
  void main() {
    vec3 n = normalize(normal);
    vec3 eye = normalize(vec3(0.,0.,13.) - position);
    vec3 r = reflect(-eye,n);
    float rim = pow(1.-abs(dot(eye,n)), 2.);
    float y = local.y;
    float x = local.x;
    float spectrum = tone - .105*y + .043*sin(x*5. + y*2.);
    vec3 tint = mix(vec3(1.,.42,.27), vec3(1.,.045,.39), smoothstep(-.1,.36,spectrum));
    tint = mix(tint, vec3(.47,.19,1.), smoothstep(.37,.75,spectrum));
    tint = mix(tint, vec3(.04,.71,1.), smoothstep(.7,1.1,spectrum));
    float refraction = .17 + .20*cos(4.*x + 1.2*y + 1.4) + .11*y;
    vec3 glass = mix(tint*.91, vec3(1.), clamp(refraction, .01, .7));
    glass += .08*vec3(.9,.98,1.) * sin(local.z * 8. + y * 2.);
    glass += .16 * strip(y + .44 + .24*x,.24);
    glass = mix(glass, tint * vec3(.69,.47,.85), .5*strip(y + .71 - .27*x,.14));
    glass += .21 * strip(r.x + .52 + .16*y,.22);
    glass += .52 * strip(r.x + .72 + .09*y,.048);
    glass += .26 * strip(r.x - .86 + .1*y,.075);
    glass += .68 * strip(r.y - .67 + r.x*.1,.14) * smoothstep(.1,.45, n.y);
    glass += .63 * strip(r.y + .91,.09);
    glass += .14 * max(0.,n.y) + rim * vec3(.64,.75,.95);
    glass += vec3(.31,.24,.18) * strip(local.z - .97,.014);
    color = vec4(glass, 1.);
  }`;

function roundedMesh() {
  const vertices: number[] = [], indices: number[] = [];
  const sides = 48, rings = 14;
  for (let ring = 0; ring <= 2 * rings + 1; ring++) {
    const cap = ring <= rings ? -1 : 1;
    const angle = (ring - (cap > 0 ? 1 : 0) - rings) * Math.PI / (2 * rings);
    for (let side = 0; side < sides; side++) {
      const a = side * Math.PI * 2 / sides;
      vertices.push(Math.sin(a) * Math.cos(angle), Math.sin(angle), Math.cos(a) * Math.cos(angle), cap);
      if (ring === 0) continue;
      const i = ring * sides + side, j = ring * sides + (side + 1) % sides;
      indices.push(i - sides, j - sides, i, i, j - sides, j);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export function createInstrument(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { gl.deleteProgram(program); return null; }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const { vertices, indices } = roundedMesh();
  const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const sphere = gl.getAttribLocation(program, "sphere");
  gl.enableVertexAttribArray(sphere);
  gl.vertexAttribPointer(sphere, 3, gl.FLOAT, false, 16, 0);
  const cap = gl.getAttribLocation(program, "cap");
  gl.enableVertexAttribArray(cap);
  gl.vertexAttribPointer(cap, 1, gl.FLOAT, false, 16, 12);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(levels), gl.STATIC_DRAW);
  const height = gl.getAttribLocation(program, "height");
  gl.enableVertexAttribArray(height);
  gl.vertexAttribPointer(height, 1, gl.FLOAT, false, 4, 0);
  gl.vertexAttribDivisor(height, 1);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[2]);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);

  const pointer = gl.getUniformLocation(program, "pointer");
  const playback = gl.getUniformLocation(program, "playback");
  const aspect = gl.getUniformLocation(program, "aspect");
  return {
    render(x: number, y: number, strength: number, time: number) {
      const ratio = Math.min(devicePixelRatio, 2, 1200 / canvas.clientWidth);
      const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(pointer, x, y);
      gl.uniform2f(playback, strength, time);
      gl.uniform1f(aspect, w / h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElementsInstanced(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0, levels.length);
    },
    dispose() {
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}
