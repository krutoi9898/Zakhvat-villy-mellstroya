// WebGL 1.0 3D Движок — 100% оффлайн, батчинг геометрии для 60 FPS на телефоне и ПК
(function () {
  "use strict";

  // ===================== МАТРИЧНАЯ МАТЕМАТИКА =====================
  function mat4Create() { return new Float32Array(16); }

  function mat4Identity(out) {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  }

  function mat4Perspective(out, fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad * 0.5);
    const nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function mat4LookAt(out, ex, ey, ez, cx, cy, cz, ux, uy, uz) {
    let zx = ex - cx, zy = ey - cy, zz = ez - cz;
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;

    let xx = uy * zz - uz * zy;
    let xy = uz * zx - ux * zz;
    let xz = ux * zy - uy * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * ex + xy * ey + xz * ez);
    out[13] = -(yx * ex + yy * ey + yz * ez);
    out[14] = -(zx * ex + zy * ey + zz * ez);
    out[15] = 1;
    return out;
  }

  function mat4Multiply(out, a, b) {
    for (let j = 0; j < 4; j++) {
      const b0 = b[j * 4], b1 = b[j * 4 + 1], b2 = b[j * 4 + 2], b3 = b[j * 4 + 3];
      out[j * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[j * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[j * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[j * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function hexToRGB(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  // ===================== БАТЧЕР ГЕОМЕТРИИ (до 60k вершин на чанк) =====================
  // Формат вершины: x, y, z, nx, ny, nz, r, g, b (9 floats)
  const FLOATS_PER_VERT = 9;
  const MAX_CHUNK_VERTS = 58000;

  class MeshBuilder {
    constructor() {
      this.chunks = [];
      this.newChunk();
    }
    newChunk() {
      this.curV = [];
      this.curI = [];
      this.curCount = 0;
      this.chunks.push({ v: this.curV, i: this.curI });
    }
    ensure(vertsNeeded) {
      if (this.curCount + vertsNeeded > MAX_CHUNK_VERTS) {
        this.newChunk();
      }
    }
    addQuad(p0, p1, p2, p3, nx, ny, nz, r, g, b) {
      this.ensure(4);
      const base = this.curCount;
      const v = this.curV;
      v.push(
        p0[0], p0[1], p0[2], nx, ny, nz, r, g, b,
        p1[0], p1[1], p1[2], nx, ny, nz, r, g, b,
        p2[0], p2[1], p2[2], nx, ny, nz, r, g, b,
        p3[0], p3[1], p3[2], nx, ny, nz, r, g, b
      );
      this.curI.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.curCount += 4;
    }
    addTri(p0, p1, p2, nx, ny, nz, r, g, b) {
      this.ensure(3);
      const base = this.curCount;
      const v = this.curV;
      v.push(
        p0[0], p0[1], p0[2], nx, ny, nz, r, g, b,
        p1[0], p1[1], p1[2], nx, ny, nz, r, g, b,
        p2[0], p2[1], p2[2], nx, ny, nz, r, g, b
      );
      this.curI.push(base, base + 1, base + 2);
      this.curCount += 3;
    }
    // Универсальный повёрнутый 3D-бокс (cx, cy=height, cz, sx, sy, sz, yaw, pitch, roll, rgb)
    addBox(cx, cy, cz, sx, sy, sz, r, g, b, yaw = 0, pitch = 0, roll = 0) {
      this.ensure(24);
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);

      // Локальный поворот: Rz(roll) -> Rx(pitch) -> Ry(-yaw) (чтобы +X смотрел вдоль yaw!)
      // Проверим: при yaw=0 -> +X; при yaw=PI/2 -> +Z (как game.y)
      // Значит: x' = x*cos(yaw) - z*sin(yaw); z' = x*sin(yaw) + z*cos(yaw)
      const xform = (lx, ly, lz) => {
        // roll around X
        let y1 = ly * cr - lz * sr;
        let z1 = ly * sr + lz * cr;
        let x1 = lx;
        // pitch around Z (нос вверх при +pitch вдоль +X)
        let x2 = x1 * cp - y1 * sp;
        let y2 = x1 * sp + y1 * cp;
        let z2 = z1;
        // yaw around Y
        return [
          cx + x2 * cyw - z2 * syw,
          cy + y2,
          cz + x2 * syw + z2 * cyw
        ];
      };
      const xnorm = (lx, ly, lz) => {
        let y1 = ly * cr - lz * sr;
        let z1 = ly * sr + lz * cr;
        let x1 = lx;
        let x2 = x1 * cp - y1 * sp;
        let y2 = x1 * sp + y1 * cp;
        let z2 = z1;
        return [
          x2 * cyw - z2 * syw,
          y2,
          x2 * syw + z2 * cyw
        ];
      };

      const p000 = xform(-hx, -hy, -hz);
      const p100 = xform( hx, -hy, -hz);
      const p110 = xform( hx,  hy, -hz);
      const p010 = xform(-hx,  hy, -hz);
      const p001 = xform(-hx, -hy,  hz);
      const p101 = xform( hx, -hy,  hz);
      const p111 = xform( hx,  hy,  hz);
      const p011 = xform(-hx,  hy,  hz);

      const nTop = xnorm(0, 1, 0);
      const nBot = xnorm(0, -1, 0);
      const nFr  = xnorm(1, 0, 0);
      const nBk  = xnorm(-1, 0, 0);
      const nRt  = xnorm(0, 0, 1);
      const nLt  = xnorm(0, 0, -1);

      this.addQuad(p010, p011, p111, p110, nTop[0], nTop[1], nTop[2], r, g, b); // +Y
      this.addQuad(p000, p100, p101, p001, nBot[0], nBot[1], nBot[2], r * 0.72, g * 0.72, b * 0.72); // -Y
      this.addQuad(p100, p110, p111, p101, nFr[0],  nFr[1],  nFr[2],  r * 0.95, g * 0.95, b * 0.95); // +X
      this.addQuad(p001, p011, p010, p000, nBk[0],  nBk[1],  nBk[2],  r * 0.85, g * 0.85, b * 0.85); // -X
      this.addQuad(p101, p111, p011, p001, nRt[0],  nRt[1],  nRt[2],  r * 0.90, g * 0.90, b * 0.90); // +Z
      this.addQuad(p000, p010, p110, p100, nLt[0],  nLt[1],  nLt[2],  r * 0.88, g * 0.88, b * 0.88); // -Z
    }
    // 3D Пирамида / Конус (для крон хвойных деревьев)
    addCone(cx, cyBase, cz, radius, height, sides, r, g, b) {
      this.ensure(sides * 3);
      const apex = [cx, cyBase + height, cz];
      const step = (Math.PI * 2) / sides;
      for (let i = 0; i < sides; i++) {
        const a0 = i * step;
        const a1 = (i + 1) * step;
        const p0 = [cx + Math.cos(a0) * radius, cyBase, cz + Math.sin(a0) * radius];
        const p1 = [cx + Math.cos(a1) * radius, cyBase, cz + Math.sin(a1) * radius];
        const am = (a0 + a1) * 0.5;
        const nx = Math.cos(am) * 0.85, ny = 0.52, nz = Math.sin(am) * 0.85;
        this.addTri(p1, p0, apex, nx, ny, nz, r, g, b);
      }
    }
    upload(gl) {
      const gpuChunks = [];
      for (const ch of this.chunks) {
        if (ch.i.length === 0) continue;
        const vb = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vb);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ch.v), gl.STATIC_DRAW);
        const ib = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ch.i), gl.STATIC_DRAW);
        gpuChunks.push({ vb, ib, count: ch.i.length });
      }
      return gpuChunks;
    }
  }

  // Быстрый динамический батчер с переиспользованием TypedArray (без аллокаций GC!)
  class DynamicBatch {
    constructor(maxBoxes = 2400) {
      this.maxVerts = maxBoxes * 24;
      this.vArr = new Float32Array(this.maxVerts * FLOATS_PER_VERT);
      this.iArr = new Uint16Array(maxBoxes * 36);
      this.vCount = 0;
      this.iCount = 0;
      this.vb = null;
      this.ib = null;
    }
    initGL(gl) {
      this.vb = gl.createBuffer();
      this.ib = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.bufferData(gl.ARRAY_BUFFER, this.vArr.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.iArr.byteLength, gl.DYNAMIC_DRAW);
    }
    reset() {
      this.vCount = 0;
      this.iCount = 0;
    }
    pushQuad(p0, p1, p2, p3, nx, ny, nz, r, g, b) {
      if (this.vCount + 4 > this.maxVerts) return;
      const base = this.vCount;
      let o = base * FLOATS_PER_VERT;
      const v = this.vArr;
      v[o++]=p0[0]; v[o++]=p0[1]; v[o++]=p0[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=r; v[o++]=g; v[o++]=b;
      v[o++]=p1[0]; v[o++]=p1[1]; v[o++]=p1[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=r; v[o++]=g; v[o++]=b;
      v[o++]=p2[0]; v[o++]=p2[1]; v[o++]=p2[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=r; v[o++]=g; v[o++]=b;
      v[o++]=p3[0]; v[o++]=p3[1]; v[o++]=p3[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=r; v[o++]=g; v[o++]=b;
      const idx = this.iArr;
      let io = this.iCount;
      idx[io++]=base; idx[io++]=base+1; idx[io++]=base+2;
      idx[io++]=base; idx[io++]=base+2; idx[io++]=base+3;
      this.vCount += 4;
      this.iCount += 6;
    }
    addBox(cx, cy, cz, sx, sy, sz, r, g, b, yaw = 0, pitch = 0, roll = 0) {
      if (this.vCount + 24 > this.maxVerts) return;
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);

      const xf = (lx, ly, lz) => {
        const y1 = ly * cr - lz * sr;
        const z1 = ly * sr + lz * cr;
        const x2 = lx * cp - y1 * sp;
        const y2 = lx * sp + y1 * cp;
        return [cx + x2 * cyw - z1 * syw, cy + y2, cz + x2 * syw + z1 * cyw];
      };
      const xn = (lx, ly, lz) => {
        const y1 = ly * cr - lz * sr;
        const z1 = ly * sr + lz * cr;
        const x2 = lx * cp - y1 * sp;
        const y2 = lx * sp + y1 * cp;
        return [x2 * cyw - z1 * syw, y2, x2 * syw + z1 * cyw];
      };

      const p000 = xf(-hx,-hy,-hz), p100 = xf(hx,-hy,-hz), p110 = xf(hx,hy,-hz), p010 = xf(-hx,hy,-hz);
      const p001 = xf(-hx,-hy, hz), p101 = xf(hx,-hy, hz), p111 = xf(hx,hy, hz), p011 = xf(-hx,hy, hz);
      const nT = xn(0,1,0), nB = xn(0,-1,0), nF = xn(1,0,0), nK = xn(-1,0,0), nR = xn(0,0,1), nL = xn(0,0,-1);

      this.pushQuad(p010, p011, p111, p110, nT[0], nT[1], nT[2], r, g, b);
      this.pushQuad(p000, p100, p101, p001, nB[0], nB[1], nB[2], r*0.7, g*0.7, b*0.7);
      this.pushQuad(p100, p110, p111, p101, nF[0], nF[1], nF[2], r*0.95, g*0.95, b*0.95);
      this.pushQuad(p001, p011, p010, p000, nK[0], nK[1], nK[2], r*0.84, g*0.84, b*0.84);
      this.pushQuad(p101, p111, p011, p001, nR[0], nR[1], nR[2], r*0.90, g*0.90, b*0.90);
      this.pushQuad(p000, p010, p110, p100, nL[0], nL[1], nL[2], r*0.87, g*0.87, b*0.87);
    }
    flush(gl, prog) {
      if (this.iCount === 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vArr.subarray(0, this.vCount * FLOATS_PER_VERT));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.iArr.subarray(0, this.iCount));

      const stride = FLOATS_PER_VERT * 4;
      gl.enableVertexAttribArray(prog.aPos);
      gl.vertexAttribPointer(prog.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(prog.aNorm);
      gl.vertexAttribPointer(prog.aNorm, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(prog.aCol);
      gl.vertexAttribPointer(prog.aCol, 3, gl.FLOAT, false, stride, 24);
      gl.drawElements(gl.TRIANGLES, this.iCount, gl.UNSIGNED_SHORT, 0);
    }
  }

  // Текстурированный батчер (для 3D Куба Меллстроя и билбордов студий!)
  // Формат: x, y, z, nx, ny, nz, u, v (8 floats)
  class TexBatch {
    constructor(maxQuads = 160) {
      this.maxVerts = maxQuads * 4;
      this.vArr = new Float32Array(this.maxVerts * 8);
      this.iArr = new Uint16Array(maxQuads * 6);
      this.vCount = 0;
      this.iCount = 0;
      this.vb = null;
      this.ib = null;
    }
    initGL(gl) {
      this.vb = gl.createBuffer();
      this.ib = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.bufferData(gl.ARRAY_BUFFER, this.vArr.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.iArr.byteLength, gl.DYNAMIC_DRAW);
    }
    reset() { this.vCount = 0; this.iCount = 0; }
    addTexturedQuad(p0, p1, p2, p3, nx, ny, nz) {
      if (this.vCount + 4 > this.maxVerts) return;
      const base = this.vCount;
      let o = base * 8;
      const v = this.vArr;
      // UV: bottom-left (0,1), top-left (0,0), top-right (1,0), bottom-right (1,1)
      v[o++]=p0[0]; v[o++]=p0[1]; v[o++]=p0[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=0; v[o++]=1;
      v[o++]=p1[0]; v[o++]=p1[1]; v[o++]=p1[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=0; v[o++]=0;
      v[o++]=p2[0]; v[o++]=p2[1]; v[o++]=p2[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=1; v[o++]=0;
      v[o++]=p3[0]; v[o++]=p3[1]; v[o++]=p3[2]; v[o++]=nx; v[o++]=ny; v[o++]=nz; v[o++]=1; v[o++]=1;
      const idx = this.iArr;
      let io = this.iCount;
      idx[io++]=base; idx[io++]=base+1; idx[io++]=base+2;
      idx[io++]=base; idx[io++]=base+2; idx[io++]=base+3;
      this.vCount += 4;
      this.iCount += 6;
    }
    addTexturedCube(cx, cy, cz, size, yaw = 0) {
      const h = size * 0.5;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const xf = (lx, ly, lz) => [cx + lx * c - lz * s, cy + ly, cz + lx * s + lz * c];
      const xn = (lx, lz) => [lx * c - lz * s, 0, lx * s + lz * c];
      const p000 = xf(-h,-h,-h), p100 = xf(h,-h,-h), p110 = xf(h,h,-h), p010 = xf(-h,h,-h);
      const p001 = xf(-h,-h, h), p101 = xf(h,-h, h), p111 = xf(h,h, h), p011 = xf(-h,h, h);

      let n = xn(1, 0);  this.addTexturedQuad(p100, p110, p111, p101, n[0], 0, n[2]); // +X
      n = xn(-1, 0);     this.addTexturedQuad(p001, p011, p010, p000, n[0], 0, n[2]); // -X
      n = xn(0, 1);      this.addTexturedQuad(p101, p111, p011, p001, n[0], 0, n[2]); // +Z
      n = xn(0, -1);     this.addTexturedQuad(p000, p010, p110, p100, n[0], 0, n[2]); // -Z
      this.addTexturedQuad(p010, p011, p111, p110, 0, 1, 0); // +Y top
    }
    flush(gl, prog, texture) {
      if (this.iCount === 0 || !texture) return;
      gl.useProgram(prog.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(prog.uTex, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vArr.subarray(0, this.vCount * 8));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.iArr.subarray(0, this.iCount));

      const stride = 8 * 4;
      gl.enableVertexAttribArray(prog.aPos);
      gl.vertexAttribPointer(prog.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(prog.aNorm);
      gl.vertexAttribPointer(prog.aNorm, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(prog.aUv);
      gl.vertexAttribPointer(prog.aUv, 2, gl.FLOAT, false, stride, 24);
      gl.drawElements(gl.TRIANGLES, this.iCount, gl.UNSIGNED_SHORT, 0);
    }
  }

  // ===================== ШЕЙДЕРЫ =====================
  const VS_COLOR = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec3 aCol;
    uniform mat4 uMVP;
    uniform vec3 uCamPos;
    varying vec3 vCol;
    varying float vDist;
    void main() {
      gl_Position = uMVP * vec4(aPos, 1.0);
      vec3 n = normalize(aNorm);
      vec3 sunDir = normalize(vec3(0.45, 0.82, 0.35));
      float diff = max(dot(n, sunDir), 0.0);
      float hemi = n.y * 0.5 + 0.5;
      vec3 amb = mix(vec3(0.28, 0.30, 0.28), vec3(0.48, 0.55, 0.65), hemi);
      vCol = aCol * (amb + vec3(0.75, 0.72, 0.65) * diff);
      vDist = length(aPos - uCamPos);
    }
  `;

  const FS_COLOR = `
    precision mediump float;
    varying vec3 vCol;
    varying float vDist;
    uniform vec3 uFogCol;
    uniform float uFogStart;
    uniform float uFogEnd;
    void main() {
      float f = clamp((vDist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
      vec3 finalCol = mix(vCol, uFogCol, f * f);
      gl_FragColor = vec4(finalCol, 1.0);
    }
  `;

  const VS_TEX = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    uniform mat4 uMVP;
    uniform vec3 uCamPos;
    varying vec2 vUv;
    varying float vLight;
    varying float vDist;
    void main() {
      gl_Position = uMVP * vec4(aPos, 1.0);
      vec3 n = normalize(aNorm);
      vec3 sunDir = normalize(vec3(0.45, 0.82, 0.35));
      vLight = 0.58 + 0.48 * max(dot(n, sunDir), 0.0);
      vUv = aUv;
      vDist = length(aPos - uCamPos);
    }
  `;

  const FS_TEX = `
    precision mediump float;
    varying vec2 vUv;
    varying float vLight;
    varying float vDist;
    uniform sampler2D uTex;
    uniform vec3 uFogCol;
    uniform float uFogStart;
    uniform float uFogEnd;
    void main() {
      vec3 tc = texture2D(uTex, vUv).rgb * vLight;
      float f = clamp((vDist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
      gl_FragColor = vec4(mix(tc, uFogCol, f * f), 1.0);
    }
  `;

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("Shader error:", gl.getShaderInfoLog(s));
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    return p;
  }

  // ===================== ОСНОВНОЙ КЛАСС 3D РЕНДЕРА =====================
  class Renderer3D {
    constructor(glCanvas) {
      this.canvas = glCanvas;
      this.gl = glCanvas.getContext("webgl", {
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true, // Нужно для редкого обновления кадров баллистики (~5 FPS)!
        powerPreference: "high-performance"
      }) || glCanvas.getContext("experimental-webgl", { preserveDrawingBuffer: true });

      const gl = this.gl;
      if (!gl) {
        alert("WebGL не поддерживается этим браузером!");
        return;
      }

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE); // Безопасно для всех полигонов (кусты, трава, навесы)

      // Программа цветных 3D мешей
      const cp = createProgram(gl, VS_COLOR, FS_COLOR);
      this.colProg = {
        program: cp,
        aPos: gl.getAttribLocation(cp, "aPos"),
        aNorm: gl.getAttribLocation(cp, "aNorm"),
        aCol: gl.getAttribLocation(cp, "aCol"),
        uMVP: gl.getUniformLocation(cp, "uMVP"),
        uCamPos: gl.getUniformLocation(cp, "uCamPos"),
        uFogCol: gl.getUniformLocation(cp, "uFogCol"),
        uFogStart: gl.getUniformLocation(cp, "uFogStart"),
        uFogEnd: gl.getUniformLocation(cp, "uFogEnd")
      };

      // Программа текстурированных 3D мешей (Куб Меллстроя!)
      const tp = createProgram(gl, VS_TEX, FS_TEX);
      this.texProg = {
        program: tp,
        aPos: gl.getAttribLocation(tp, "aPos"),
        aNorm: gl.getAttribLocation(tp, "aNorm"),
        aUv: gl.getAttribLocation(tp, "aUv"),
        uMVP: gl.getUniformLocation(tp, "uMVP"),
        uCamPos: gl.getUniformLocation(tp, "uCamPos"),
        uTex: gl.getUniformLocation(tp, "uTex"),
        uFogCol: gl.getUniformLocation(tp, "uFogCol"),
        uFogStart: gl.getUniformLocation(tp, "uFogStart"),
        uFogEnd: gl.getUniformLocation(tp, "uFogEnd")
      };

      this.staticChunks = [];
      this.dynBatch = new DynamicBatch(2500);
      this.dynBatch.initGL(gl);

      this.bldgBatch = new DynamicBatch(2500);
      this.bldgBatch.initGL(gl);

      this.vmBatch = new DynamicBatch(140);
      this.vmBatch.initGL(gl);

      this.texBatch = new TexBatch(140);
      this.texBatch.initGL(gl);

      this.projMat = mat4Create();
      this.viewMat = mat4Create();
      this.vpMat = mat4Create();
      this.vmProjMat = mat4Create();

      // Загрузка текстуры 3D Куба Меллстроя
      this.mellTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.mellTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([240, 190, 70, 255]));
      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, this.mellTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      };
      img.src = window.GAME_ASSETS.mellstroyCubeTex;
    }

    clearStatic() {
      const gl = this.gl;
      if (!gl) return;
      for (const ch of this.staticChunks) {
        gl.deleteBuffer(ch.vb);
        gl.deleteBuffer(ch.ib);
      }
      this.staticChunks = [];
    }

    // Проекция 3D мировых координат (wx, wy=groundZ, wz=height) в 2D экранные координаты (для красных меток аналога!)
    projectToScreen(wx, wy, wz, W, H) {
      const m = this.vpMat;
      const x = wx, y = wz, z = wy;
      const cx = m[0]*x + m[4]*y + m[8]*z + m[12];
      const cy = m[1]*x + m[5]*y + m[9]*z + m[13];
      const cz = m[2]*x + m[6]*y + m[10]*z + m[14];
      const cw = m[3]*x + m[7]*y + m[11]*z + m[15];
      if (cw <= 0.35) return null;
      const ndcX = cx / cw;
      const ndcY = cy / cw;
      const ndcZ = cz / cw;
      if (ndcZ < -1 || ndcZ > 1.05 || ndcX < -1.12 || ndcX > 1.12 || ndcY < -1.12 || ndcY > 1.12) return null;
      return {
        sx: (ndcX * 0.5 + 0.5) * W,
        sy: (0.5 - ndcY * 0.5) * H,
        depth: cw
      };
    }

    // ===================== СБОРКА СТАТИЧНОГО 3D МИРА (РЕЛЬЕФ, РАСТИТЕЛЬНОСТЬ, ОКОПЫ В ГРУНТЕ) =====================
    buildStaticWorld(G, WORLD_SIZE) {
      this.clearStatic();
      const mb = new MeshBuilder();

      // 1. Земля (60x60 сетка по 30м; ячейки под выкопанными окопами вырезаются полностью!)
      const cells = 60;
      const step = WORLD_SIZE / cells; // 30м
      const trenchCellSet = new Set();
      for (const tr of G.trenches) {
        for (let dx = 0; dx < tr.span; dx++) {
          for (let dz = 0; dz < tr.span; dz++) {
            trenchCellSet.add(`${tr.cellX + dx},${tr.cellZ + dz}`);
          }
        }
      }

      for (let ix = 0; ix < cells; ix++) {
        for (let iz = 0; iz < cells; iz++) {
          if (trenchCellSet.has(`${ix},${iz}`)) continue;
          const x0 = ix * step, x1 = x0 + step;
          const z0 = iz * step, z1 = z0 + step;
          const n = Math.sin(ix * 0.7) * Math.cos(iz * 0.65) + Math.sin((ix + iz) * 0.35) * 0.5;
          const r = 0.20 + n * 0.025;
          const g = 0.31 + n * 0.035;
          const b = 0.14 + n * 0.015;
          mb.addQuad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], 0, 1, 0, r, g, b);
        }
      }

      // 2. РЕКА + ШИРОКАЯ АСФАЛЬТОВАЯ ТРАССА Р-280 + ОБЫЧНЫЕ ТРОПИНКИ ДЛЯ МАШИН МЕЛЛСТРОЯ!
      if (G.river) {
        const rv = G.river;
        // Песчаные берега и русло реки (пересекает всю карту с севера на юг)
        mb.addBox(rv.x - rv.halfW - 6, 0.03, WORLD_SIZE * 0.5, 13, 0.05, WORLD_SIZE, 0.50, 0.44, 0.30);
        mb.addBox(rv.x + rv.halfW + 6, 0.03, WORLD_SIZE * 0.5, 13, 0.05, WORLD_SIZE, 0.50, 0.44, 0.30);
        mb.addBox(rv.x, 0.05, WORLD_SIZE * 0.5, rv.halfW * 2, 0.06, WORLD_SIZE, 0.11, 0.34, 0.52);
        // Лёгкие водные перекаты
        for (let wy = 80; wy < WORLD_SIZE - 80; wy += 120) {
          mb.addBox(rv.x + Math.sin(wy) * 18, 0.09, wy, 28, 0.02, 5, 0.18, 0.48, 0.66);
        }
      }

      if (G.highwayR280 && G.bridge) {
        const hw = G.highwayR280;
        const br = G.bridge;
        const hy = hw.y;
        const segs = [
          [40, br.rampWestStart],
          [br.rampEastEnd, WORLD_SIZE - 40]
        ];
        for (const [xA, xB] of segs) {
          const len = xB - xA;
          const mx = (xA + xB) * 0.5;
          // Обочины
          mb.addBox(mx, 0.05, hy, len, 0.06, hw.width + 4.4, 0.44, 0.40, 0.31);
          // Асфальтовое полотно трассы Р-280
          mb.addBox(mx, 0.09, hy, len, 0.08, hw.width, 0.19, 0.20, 0.22);
          // Жёлтые краевые линии
          mb.addBox(mx, 0.14, hy - hw.width * 0.44, len, 0.02, 0.28, 0.90, 0.72, 0.14);
          mb.addBox(mx, 0.14, hy + hw.width * 0.44, len, 0.02, 0.28, 0.90, 0.72, 0.14);
          // Пунктирная белая разметка + отбойники + километровые столбы Р-280
          for (let dx = xA + 14; dx < xB - 14; dx += 26) {
            mb.addBox(dx, 0.14, hy, 12, 0.02, 0.32, 0.92, 0.94, 0.96);
          }
          for (let dx = xA + 20; dx < xB - 20; dx += 52) {
            // Металлический отбойник
            mb.addBox(dx, 0.55, hy - hw.width * 0.5 - 1.1, 18, 0.28, 0.18, 0.62, 0.65, 0.69);
            mb.addBox(dx, 0.55, hy + hw.width * 0.5 + 1.1, 18, 0.28, 0.18, 0.62, 0.65, 0.69);
          }
          for (let dx = xA + 90; dx < xB - 40; dx += 220) {
            // Дорожный указатель Р-280 (сине-белый щит на стойке!)
            const sy = hy - hw.width * 0.5 - 2.6;
            mb.addBox(dx, 1.4, sy, 0.18, 2.8, 0.18, 0.55, 0.58, 0.62);
            mb.addBox(dx, 2.55, sy, 2.6, 1.0, 0.16, 0.08, 0.36, 0.76);
            mb.addBox(dx, 2.55, sy + 0.09, 2.1, 0.55, 0.05, 0.94, 0.96, 0.98);
          }
        }

        // Наклонные асфальтовые подъезды-рампы к мосту (Запад и Восток)
        const rampSteps = 10;
        const wLen = br.xStart - br.rampWestStart;
        for (let i = 0; i < rampSteps; i++) {
          const t = (i + 0.5) / rampSteps;
          const rx = br.rampWestStart + t * wLen;
          const rh = t * br.deckY;
          mb.addBox(rx, rh * 0.5, hy, wLen / rampSteps + 0.6, Math.max(0.2, rh), br.width, 0.32, 0.34, 0.36);
          mb.addBox(rx, rh + 0.06, hy, wLen / rampSteps + 0.6, 0.12, br.width - 0.8, 0.20, 0.21, 0.23);
        }
        const eLen = br.rampEastEnd - br.xEnd;
        for (let i = 0; i < rampSteps; i++) {
          const t = (i + 0.5) / rampSteps;
          const rx = br.xEnd + t * eLen;
          const rh = (1 - t) * br.deckY;
          mb.addBox(rx, rh * 0.5, hy, eLen / rampSteps + 0.6, Math.max(0.2, rh), br.width, 0.32, 0.34, 0.36);
          mb.addBox(rx, rh + 0.06, hy, eLen / rampSteps + 0.6, 0.12, br.width - 0.8, 0.20, 0.21, 0.23);
        }
      }

      // 2b. Обычные грунтовые тропинки (по ним ездят машины Меллстроя!)
      if (G.trails) {
        for (const trl of G.trails) {
          for (let i = 0; i < trl.pts.length - 1; i++) {
            const a = trl.pts[i], b2 = trl.pts[i + 1];
            const dx = b2.x - a.x, dz = b2.y - a.y;
            const len = Math.hypot(dx, dz);
            if (len < 3) continue;
            const yaw = Math.atan2(dz, dx);
            const mx = (a.x + b2.x) * 0.5, mz = (a.y + b2.y) * 0.5;
            mb.addBox(mx, 0.055, mz, len + 1.2, 0.05, trl.w || 4.0, 0.43, 0.35, 0.22, yaw);
          }
        }
      }

      // 2c. Грунтовые дороги между окопами
      for (const rd of G.roads) {
        const dx = rd.x2 - rd.x1, dz = rd.y2 - rd.y1;
        const len = Math.hypot(dx, dz);
        if (len < 4) continue;
        const yaw = Math.atan2(dz, dx);
        const mx = (rd.x1 + rd.x2) * 0.5;
        const mz = (rd.y1 + rd.y2) * 0.5;
        mb.addBox(mx, 0.04, mz, len, 0.05, rd.w || 6.5, 0.39, 0.34, 0.24, yaw);
      }

      // 3. НАСТОЯЩИЕ ОКОПЫ ПРЯМ В ГРУНТЕ (-1.55м глубина, дощатые стены, трапы, брустверы, блиндажи!)
      for (const tr of G.trenches) {
        this.addDugTrenchToMesh(mb, tr);
      }

      // 3c. БЕТОННЫЕ УКРЫТИЯ ОТ ДРОНОВ И ШАХЕДОВ (толстые стены + монолитная крыша + защитный знак!)
      if (G.shelters) {
        for (const sh of G.shelters) {
          const sx = sh.x, sz = sh.y, sw = sh.w, sd = sh.d, shH = sh.h, syaw = sh.yaw || 0;
          const cy = Math.cos(syaw), sy = Math.sin(syaw);
          const pt = (lx, ly, lz) => [sx + lx * cy - lz * sy, ly, sz + lx * sy + lz * cy];
          const conc1 = [0.54, 0.56, 0.58];
          const conc2 = [0.45, 0.47, 0.49];
          const concRoof = [0.60, 0.62, 0.64];
          const sand = [0.58, 0.51, 0.36];

          // Бетонное основание (пол)
          mb.addBox(sx, 0.10, sz, sw + 0.6, 0.20, sd + 0.6, conc2[0], conc2[1], conc2[2], syaw);
          // Задняя стена (-X) и две боковые стены (-Z, +Z) — спереди (+X) широкий вход!
          let p = pt(-sw * 0.46, shH * 0.5, 0);
          mb.addBox(p[0], p[1], p[2], 0.65, shH, sd, conc1[0], conc1[1], conc1[2], syaw);
          p = pt(0, shH * 0.5, -sd * 0.46);
          mb.addBox(p[0], p[1], p[2], sw, shH, 0.65, conc1[0], conc1[1], conc1[2], syaw);
          p = pt(0, shH * 0.5, sd * 0.46);
          mb.addBox(p[0], p[1], p[2], sw, shH, 0.65, conc1[0], conc1[1], conc1[2], syaw);
          // Защитные косяки спереди (+X) с проходом по центру
          p = pt(sw * 0.46, shH * 0.5, -sd * 0.34);
          mb.addBox(p[0], p[1], p[2], 0.65, shH, sd * 0.28, conc2[0], conc2[1], conc2[2], syaw);
          p = pt(sw * 0.46, shH * 0.5, sd * 0.34);
          mb.addBox(p[0], p[1], p[2], 0.65, shH, sd * 0.28, conc2[0], conc2[1], conc2[2], syaw);

          // Мощная усиленная бетонная крыша-плита + второй слой мешков от кумулятивного удара FPV/Шахеда!
          mb.addBox(sx, shH + 0.35, sz, sw + 1.1, 0.72, sd + 1.1, concRoof[0], concRoof[1], concRoof[2], syaw);
          mb.addBox(sx, shH + 0.84, sz, sw * 0.88, 0.32, sd * 0.88, sand[0], sand[1], sand[2], syaw);
          // Зелёная полоса «УКРЫТИЕ» над входом
          p = pt(sw * 0.54, shH + 0.25, 0);
          mb.addBox(p[0], p[1], p[2], 0.14, 0.35, sd * 0.72, 0.18, 0.82, 0.36, syaw);
        }
      }

      // 3d. ЕДИНСТВЕННЫЙ 3D ХАММАМ НА КАРТЕ (ПОЛНАЯ СЕЙФ-ЗОНА: КУПОЛ, АРКА, КОЛОННЫ, БАССЕЙН ВНУТРИ!)
      if (G.hammam) {
        const hm = G.hammam;
        const hx = hm.x, hz = hm.y, w = hm.w, d = hm.d, h = hm.h;
        const tile1 = [0.88, 0.82, 0.68]; // тёплый восточный камень
        const tile2 = [0.76, 0.69, 0.56];
        const turq  = [0.10, 0.68, 0.72]; // бирюзовый купол
        const gold  = [0.95, 0.78, 0.22]; // золотой шпиль и карнизы
        const water = [0.14, 0.78, 0.88];

        // Каменный мраморный пол (чуть приподнят + ступенька входа на востоке +X)
        mb.addBox(hx, 0.14, hz, w + 1.4, 0.28, d + 1.4, tile2[0], tile2[1], tile2[2]);
        // Задняя стена (-X), левая (-Z), правая (+Z)
        mb.addBox(hx - w * 0.47, h * 0.5, hz, 0.8, h, d, tile1[0], tile1[1], tile1[2]);
        mb.addBox(hx, h * 0.5, hz - d * 0.47, w, h, 0.8, tile1[0], tile1[1], tile1[2]);
        mb.addBox(hx, h * 0.5, hz + d * 0.47, w, h, 0.8, tile1[0], tile1[1], tile1[2]);
        // Передняя стена (+X) с широкой открытой восточной аркой-входом (5.5м проход!)
        mb.addBox(hx + w * 0.47, h * 0.5, hz - d * 0.34, 0.8, h, d * 0.32, tile1[0], tile1[1], tile1[2]);
        mb.addBox(hx + w * 0.47, h * 0.5, hz + d * 0.34, 0.8, h, d * 0.32, tile1[0], tile1[1], tile1[2]);
        mb.addBox(hx + w * 0.47, h - 0.75, hz, 0.9, 1.5, d * 0.42, gold[0], gold[1], gold[2]);

        // 4 декоративные восточные колонны по углам + 2 у входа
        const cols = [[-w*0.5, -d*0.5], [-w*0.5, d*0.5], [w*0.5, -d*0.5], [w*0.5, d*0.5], [w*0.52, -3.0], [w*0.52, 3.0]];
        for (const cl of cols) {
          mb.addBox(hx + cl[0], h * 0.5, hz + cl[1], 0.9, h + 0.3, 0.9, tile2[0], tile2[1], tile2[2]);
          mb.addBox(hx + cl[0], h + 0.25, hz + cl[1], 1.15, 0.35, 1.15, gold[0], gold[1], gold[2]);
        }

        // Монолитная крыша + золотой карниз + бирюзовый 3-ярусный купол + полумесяц/шпиль!
        mb.addBox(hx, h + 0.35, hz, w + 1.2, 0.70, d + 1.2, tile2[0], tile2[1], tile2[2]);
        mb.addBox(hx, h + 0.76, hz, w + 1.5, 0.24, d + 1.5, gold[0], gold[1], gold[2]);
        mb.addBox(hx, h + 1.7, hz, w * 0.66, 1.7, d * 0.66, turq[0], turq[1], turq[2]);
        mb.addBox(hx, h + 3.1, hz, w * 0.44, 1.3, d * 0.44, turq[0]*1.08, turq[1]*1.08, turq[2]*1.08);
        mb.addBox(hx, h + 4.2, hz, w * 0.22, 0.9, d * 0.22, gold[0], gold[1], gold[2]);
        mb.addBox(hx, h + 5.4, hz, 0.28, 1.8, 0.28, gold[0], gold[1], gold[2]);

        // Интерьер Хаммама: тёплый бассейн-купель с водой слева и мраморный подиум для кроссовок справа!
        mb.addBox(hx - 2.2, 0.45, hz + 3.0, 5.2, 0.65, 4.2, tile2[0], tile2[1], tile2[2]);
        mb.addBox(hx - 2.2, 0.76, hz + 3.0, 4.4, 0.12, 3.4, water[0], water[1], water[2]);
        // Мраморная витрина-подиум для кроссовок Adidas!
        mb.addBox(hm.sneakerX, 0.58, hm.sneakerY, 2.2, 0.95, 1.4, tile1[0], tile1[1], tile1[2]);
        mb.addBox(hm.sneakerX, 1.09, hm.sneakerY, 2.35, 0.10, 1.55, gold[0], gold[1], gold[2]);
      }

      // 4. Укрытия (камни, бетонные блоки)
      for (const c of G.covers) {
        if (c.type === "rock") {
          mb.addBox(c.x, c.h * 0.45, c.y, c.w, c.h * 0.9, c.d, 0.42, 0.44, 0.46, c.yaw || 0.3);
          mb.addBox(c.x + c.w * 0.2, c.h * 0.65, c.y - c.d * 0.15, c.w * 0.55, c.h * 0.6, c.d * 0.6, 0.36, 0.38, 0.40, (c.yaw || 0) + 0.6);
        } else {
          mb.addBox(c.x, c.h * 0.5, c.y, c.w, c.h, c.d * 0.6, 0.52, 0.50, 0.45, c.yaw || 0);
          mb.addBox(c.x, c.h + 0.2, c.y, c.w * 0.92, 0.35, c.d * 0.65, 0.56, 0.50, 0.37, c.yaw || 0);
        }
      }

      // 5. БОГАТАЯ 3D РАСТИТЕЛЬНОСТЬ (Деревья, Кусты, Трава)
      for (const t of G.trees) {
        const th = t.h;
        const tr = t.r;
        mb.addBox(t.x, th * 0.28, t.y, tr * 0.26, th * 0.58, tr * 0.26, 0.34, 0.22, 0.13, t.yaw || 0);
        if (t.kind === "pine") {
          mb.addCone(t.x, th * 0.24, t.y, tr * 1.05, th * 0.40, 6, 0.11, 0.27, 0.12);
          mb.addCone(t.x, th * 0.48, t.y, tr * 0.82, th * 0.36, 6, 0.13, 0.32, 0.14);
          mb.addCone(t.x, th * 0.72, t.y, tr * 0.55, th * 0.32, 5, 0.16, 0.37, 0.16);
        } else {
          const gTint = 0.30 + (t.shade || 0) * 0.12;
          mb.addBox(t.x, th * 0.66, t.y, tr * 1.45, th * 0.42, tr * 1.45, 0.16, gTint, 0.12, t.yaw || 0);
          mb.addBox(t.x + tr * 0.32, th * 0.76, t.y - tr * 0.2, tr * 1.05, th * 0.34, tr * 1.05, 0.20, gTint + 0.06, 0.14, (t.yaw || 0) + 0.5);
          mb.addBox(t.x - tr * 0.28, th * 0.82, t.y + tr * 0.25, tr * 0.9, th * 0.28, tr * 0.9, 0.14, gTint - 0.03, 0.10, (t.yaw || 0) + 1.1);
        }
      }

      for (const b of G.bushes) {
        const s = b.s;
        const g1 = 0.28 + b.tint * 0.10;
        mb.addBox(b.x, s * 0.42, b.y, s * 1.25, s * 0.84, s * 1.15, 0.14, g1, 0.11, b.yaw);
        mb.addBox(b.x + s * 0.35, s * 0.35, b.y + s * 0.25, s * 0.88, s * 0.68, s * 0.85, 0.18, g1 + 0.05, 0.13, b.yaw + 0.7);
        mb.addBox(b.x - s * 0.3, s * 0.32, b.y - s * 0.22, s * 0.82, s * 0.62, s * 0.88, 0.11, g1 - 0.04, 0.09, b.yaw + 1.3);
      }

      for (const gr of G.grass) {
        mb.addBox(gr.x, gr.h * 0.45, gr.y, gr.w, gr.h, 0.12, 0.22, 0.42 + gr.tint * 0.08, 0.14, gr.yaw, 0.12);
        mb.addBox(gr.x, gr.h * 0.45, gr.y, gr.w, gr.h, 0.12, 0.19, 0.37 + gr.tint * 0.08, 0.12, gr.yaw + 1.05, -0.1);
      }

      this.staticChunks = mb.upload(this.gl);
    }

    // Генерация настоящего выкопанного в грунте 3D-окопа (до -1.55м ниже уровня земли!)
    addDugTrenchToMesh(mb, tr) {
      const N = tr.N;
      const cs = tr.cellSize;
      const x0Base = tr.x0;
      const z0Base = tr.y0;
      const grid = tr.grid;

      const getH = (gx, gz) => {
        if (gx < 0 || gz < 0 || gx >= N || gz >= N) return 0.0;
        return grid[gz * N + gx];
      };

      const dirtDark = [0.24, 0.18, 0.12];
      const dirtWall = [0.33, 0.24, 0.15];
      const bermDirt = [0.40, 0.31, 0.20];
      const woodPlank = [0.45, 0.31, 0.17];
      const woodDark = [0.33, 0.22, 0.12];
      const sandCol = [0.58, 0.52, 0.38];

      for (let gz = 0; gz < N; gz++) {
        for (let gx = 0; gx < N; gx++) {
          const h = getH(gx, gz);
          const x0 = x0Base + gx * cs, x1 = x0 + cs;
          const z0 = z0Base + gz * cs, z1 = z0 + cs;
          const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;

          let r = 0.20, g = 0.31, b = 0.14;
          if (h < -1.1) {
            r = dirtDark[0]; g = dirtDark[1]; b = dirtDark[2];
          } else if (h < -0.2) {
            r = 0.34; g = 0.26; b = 0.17;
          } else if (h > 0.15) {
            r = bermDirt[0]; g = bermDirt[1]; b = bermDirt[2];
          } else {
            const tint = Math.sin((gx + gz) * 0.9) * 0.02;
            r += tint; g += tint * 1.2; b += tint * 0.5;
          }

          mb.addQuad([x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0], 0, 1, 0, r, g, b);

          // Деревянные трапы на дне глубокого окопа
          if (h < -1.1) {
            mb.addBox(cx, h + 0.05, cz, cs * 0.86, 0.06, cs * 0.86, woodDark[0], woodDark[1], woodDark[2]);
            mb.addBox(cx, h + 0.09, cz - cs * 0.24, cs * 0.80, 0.04, cs * 0.16, woodPlank[0], woodPlank[1], woodPlank[2]);
            mb.addBox(cx, h + 0.09, cz + cs * 0.24, cs * 0.80, 0.04, cs * 0.16, woodPlank[0], woodPlank[1], woodPlank[2]);
          }

          // Мешки с песком поверх грунтового бруствера
          if (h > 0.15 && ((gx + gz) % 2 === 0)) {
            mb.addBox(cx, h + 0.18, cz, cs * 0.72, 0.36, cs * 0.50, sandCol[0], sandCol[1], sandCol[2], ((gx * 7 + gz) % 3) * 0.14);
          }

          // Земляные стенки + деревянная обшивка с брёвнами там, где соседняя клетка ниже!
          const hPX = getH(gx + 1, gz);
          if (h > hPX + 0.05) {
            mb.addQuad([x1, hPX, z0], [x1, h, z0], [x1, h, z1], [x1, hPX, z1], 1, 0, 0, dirtWall[0], dirtWall[1], dirtWall[2]);
            if (hPX < -1.0) {
              mb.addBox(x1 + 0.06, (h + hPX) * 0.5, cz, 0.11, (h - hPX) * 0.92, cs * 0.94, woodPlank[0], woodPlank[1], woodPlank[2]);
              mb.addBox(x1 + 0.13, (h + hPX) * 0.5, z0 + 0.25, 0.16, (h - hPX), 0.16, woodDark[0], woodDark[1], woodDark[2]);
            }
          }
          const hNX = getH(gx - 1, gz);
          if (h > hNX + 0.05) {
            mb.addQuad([x0, hNX, z1], [x0, h, z1], [x0, h, z0], [x0, hNX, z0], -1, 0, 0, dirtWall[0], dirtWall[1], dirtWall[2]);
            if (hNX < -1.0) {
              mb.addBox(x0 - 0.06, (h + hNX) * 0.5, cz, 0.11, (h - hNX) * 0.92, cs * 0.94, woodPlank[0], woodPlank[1], woodPlank[2]);
              mb.addBox(x0 - 0.13, (h + hNX) * 0.5, z1 - 0.25, 0.16, (h - hNX), 0.16, woodDark[0], woodDark[1], woodDark[2]);
            }
          }
          const hPZ = getH(gx, gz + 1);
          if (h > hPZ + 0.05) {
            mb.addQuad([x1, hPZ, z1], [x1, h, z1], [x0, h, z1], [x0, hPZ, z1], 0, 0, 1, dirtWall[0], dirtWall[1], dirtWall[2]);
            if (hPZ < -1.0) {
              mb.addBox(cx, (h + hPZ) * 0.5, z1 + 0.06, cs * 0.94, (h - hPZ) * 0.92, 0.11, woodPlank[0], woodPlank[1], woodPlank[2]);
              mb.addBox(x0 + 0.25, (h + hPZ) * 0.5, z1 + 0.13, 0.16, (h - hPZ), 0.16, woodDark[0], woodDark[1], woodDark[2]);
            }
          }
          const hNZ = getH(gx, gz - 1);
          if (h > hNZ + 0.05) {
            mb.addQuad([x0, hNZ, z0], [x0, h, z0], [x1, h, z0], [x1, hNZ, z0], 0, 0, -1, dirtWall[0], dirtWall[1], dirtWall[2]);
            if (hNZ < -1.0) {
              mb.addBox(cx, (h + hNZ) * 0.5, z0 - 0.06, cs * 0.94, (h - hNZ) * 0.92, 0.11, woodPlank[0], woodPlank[1], woodPlank[2]);
              mb.addBox(x1 - 0.25, (h + hNZ) * 0.5, z0 - 0.13, 0.16, (h - hNZ), 0.16, woodDark[0], woodDark[1], woodDark[2]);
            }
          }
        }
      }

      // Подземный блиндаж с бревенчатым накатом и землёй сверху прямо над выкопанной нишей!
      if (tr.dugout) {
        const dg = tr.dugout;
        const dw = dg.w, dd = dg.d;
        const postH = 2.30;
        const postY = -1.55 + postH * 0.5;
        mb.addBox(dg.x - dw * 0.44, postY, dg.y - dd * 0.44, 0.32, postH, 0.32, woodDark[0], woodDark[1], woodDark[2]);
        mb.addBox(dg.x + dw * 0.44, postY, dg.y - dd * 0.44, 0.32, postH, 0.32, woodDark[0], woodDark[1], woodDark[2]);
        mb.addBox(dg.x - dw * 0.44, postY, dg.y + dd * 0.44, 0.32, postH, 0.32, woodDark[0], woodDark[1], woodDark[2]);
        mb.addBox(dg.x + dw * 0.44, postY, dg.y + dd * 0.44, 0.32, postH, 0.32, woodDark[0], woodDark[1], woodDark[2]);
        mb.addBox(dg.x, 0.78, dg.y, dw + 0.8, 0.30, dd + 0.8, woodPlank[0], woodPlank[1], woodPlank[2]);
        mb.addBox(dg.x, 1.06, dg.y, dw + 0.3, 0.32, dd + 0.3, bermDirt[0], bermDirt[1], bermDirt[2]);
        mb.addBox(dg.x, 1.28, dg.y, dw + 1.2, 0.14, dd + 1.2, 0.18, 0.30, 0.15);
        // Ящики с дронами и патронами внутри на дне окопа (-1.55м)
        mb.addBox(dg.x - 1.1, -1.16, dg.y - 0.5, 1.35, 0.72, 0.85, 0.22, 0.30, 0.16, 0.15);
        mb.addBox(dg.x + 1.0, -1.20, dg.y + 0.5, 1.15, 0.64, 0.75, 0.27, 0.31, 0.18, -0.2);
      }

      // Площадка запуска FPV и антенна ретранслятора для FPV-баз
      if (tr.isFpvBase) {
        const px = tr.padX, pz = tr.padY, py = tr.padZ;
        mb.addBox(px, py + 0.08, pz, 3.6, 0.14, 3.6, 0.18, 0.22, 0.26);
        mb.addBox(px, py + 0.16, pz, 2.8, 0.04, 0.32, 0.94, 0.78, 0.16);
        mb.addBox(px, py + 0.16, pz, 0.32, 0.04, 2.8, 0.94, 0.78, 0.16);

        const ax = tr.antX, az = tr.antY;
        mb.addBox(ax, 6.0, az, 0.22, 12.0, 0.22, 0.55, 0.58, 0.62);
        mb.addBox(ax, 11.4, az, 2.5, 0.18, 0.18, 0.76, 0.79, 0.84);
        mb.addBox(ax, 12.1, az, 0.48, 0.48, 0.48, tr.isMain ? 0.20 : 0.95, tr.isMain ? 0.94 : 0.76, 0.24);
      }
    }

    // ===================== 3D МОДЕЛИ ДИНАМИЧЕСКИХ ОБЪЕКТОВ =====================

    // 1. Полная 3D модель солдата / логиста / штурмовика / ТРУПА!
    drawHumanoid3D(b, x, z, yaw, opts) {
      // opts: { crouched, animPhase, isFriendly, isLogistician, fallen, muzzleFlash, aimUp }
      const yBase = opts.yBase || 0;
      const isFr = !!opts.isFriendly;
      const isLog = !!opts.isLogistician;
      const fallen = !!opts.fallen;

      // Цвета экипировки
      const pants = isFr ? [0.16, 0.28, 0.15] : [0.20, 0.23, 0.26];
      const vest  = isFr ? [0.18, 0.38, 0.18] : (isLog ? [0.30, 0.36, 0.44] : [0.26, 0.30, 0.23]);
      const sleeve= isFr ? [0.21, 0.34, 0.18] : [0.28, 0.31, 0.26];
      const skin  = [0.85, 0.68, 0.54];
      const helm  = isFr ? [0.15, 0.34, 0.16] : [0.19, 0.22, 0.20];
      const boot  = [0.11, 0.10, 0.10];

      if (fallen) {
        // 3D ТРУП ЛЕЖАЩИЙ НА ЗЕМЛЕ (остаётся после смерти!)
        const fp = opts.fallProgress !== undefined ? opts.fallProgress : 1;
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const dir = (lx, lz) => [x + lx * cy - lz * sy, z + lx * sy + lz * cy];

        const yb = yBase;
        b.addBox(x, yb + 0.04, z, 1.35 * fp, 0.04, 1.05 * fp, 0.42, 0.04, 0.04, yaw);

        const pTorso = dir(0.0, 0);
        b.addBox(pTorso[0], yb + 0.20, pTorso[1], 0.68, 0.26, 0.44, vest[0], vest[1], vest[2], yaw);

        const pHead = dir(0.52, 0.03);
        b.addBox(pHead[0], yb + 0.19, pHead[1], 0.28, 0.24, 0.26, skin[0], skin[1], skin[2], yaw + 0.2);
        b.addBox(pHead[0] + cy * 0.04, yb + 0.24, pHead[1] + sy * 0.04, 0.30, 0.14, 0.28, helm[0], helm[1], helm[2], yaw + 0.2);

        const pLA = dir(0.14, -0.38);
        const pRA = dir(0.08, 0.40);
        b.addBox(pLA[0], yb + 0.14, pLA[1], 0.52, 0.14, 0.14, sleeve[0], sleeve[1], sleeve[2], yaw - 0.65);
        b.addBox(pRA[0], yb + 0.14, pRA[1], 0.54, 0.14, 0.14, sleeve[0], sleeve[1], sleeve[2], yaw + 0.55);

        const pLL = dir(-0.62, -0.15);
        const pRL = dir(-0.62, 0.16);
        b.addBox(pLL[0], yb + 0.15, pLL[1], 0.68, 0.17, 0.17, pants[0], pants[1], pants[2], yaw - 0.12);
        b.addBox(pRL[0], yb + 0.15, pRL[1], 0.68, 0.17, 0.17, pants[0], pants[1], pants[2], yaw + 0.14);

        if (!isFr) {
          const pTape = dir(-0.64, 0.16);
          b.addBox(pTape[0], yb + 0.16, pTape[1], 0.20, 0.20, 0.20, 0.04, 0.52, 1.0, yaw + 0.14);
        }

        const pLB = dir(-0.98, -0.18);
        const pRB = dir(-0.98, 0.20);
        b.addBox(pLB[0], yb + 0.13, pLB[1], 0.18, 0.16, 0.16, boot[0], boot[1], boot[2], yaw);
        b.addBox(pRB[0], yb + 0.13, pRB[1], 0.18, 0.16, 0.16, boot[0], boot[1], boot[2], yaw);

        const pGun = dir(0.32, 0.64);
        b.addBox(pGun[0], yb + 0.10, pGun[1], 0.85, 0.10, 0.09, 0.14, 0.15, 0.17, yaw + 0.8);
        return;
      }

      // ЖИВОЙ 3D БОЕЦ С ТЕЛОМ, НОГАМИ, РУКАМИ, ШЛЕМОМ И АВТОМАТОМ!
      const crouch = !!opts.crouched;
      const swing = Math.sin(opts.animPhase || 0) * (crouch ? 0.12 : 0.38);
      const legH = crouch ? 0.52 : 0.78;
      const torsoY = yBase + legH + 0.34;
      const headY = torsoY + 0.44;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, ly, z + lx * sy + lz * cy];

      // Левая и правая ноги (двигаются при ходьбе!)
      const ll = pt(swing * 0.28, yBase + legH * 0.5, -0.14);
      const rl = pt(-swing * 0.28, yBase + legH * 0.5, 0.14);
      b.addBox(ll[0], ll[1], ll[2], 0.19, legH, 0.19, pants[0], pants[1], pants[2], yaw, -swing * 0.4);
      b.addBox(rl[0], rl[1], rl[2], 0.19, legH, 0.19, pants[0], pants[1], pants[2], yaw, swing * 0.4);

      // Ботинки
      const lb = pt(swing * 0.34 + 0.04, yBase + 0.09, -0.14);
      const rb = pt(-swing * 0.34 + 0.04, yBase + 0.09, 0.14);
      b.addBox(lb[0], lb[1], lb[2], 0.25, 0.16, 0.20, boot[0], boot[1], boot[2], yaw);
      b.addBox(rb[0], rb[1], rb[2], 0.25, 0.16, 0.20, boot[0], boot[1], boot[2], yaw);

      // ЯРКАЯ 3D СИНЯЯ ИЗОЛЕНТА НА ПРАВОЙ НОГЕ У ВОЯК МЕЛЛСТРОЯ!
      if (!isFr) {
        const tapePos = pt(-swing * 0.26, yBase + legH * 0.44, 0.14);
        b.addBox(tapePos[0], tapePos[1], tapePos[2], 0.23, 0.20, 0.23, 0.03, 0.54, 1.0, yaw, swing * 0.4);
      } else {
        // Зелёная повязка на руке у своих штурмовиков
        const band = pt(0.05, torsoY + 0.12, -0.32);
        b.addBox(band[0], band[1], band[2], 0.18, 0.14, 0.18, 0.22, 0.92, 0.35, yaw);
      }

      // Торс + Бронежилет (плитник)
      b.addBox(x, torsoY, z, 0.34, 0.64, 0.48, vest[0], vest[1], vest[2], yaw);
      // Разгрузка с подсумками спереди
      const pouch = pt(0.18, torsoY - 0.06, 0);
      b.addBox(pouch[0], pouch[1], pouch[2], 0.09, 0.24, 0.38, vest[0]*0.82, vest[1]*0.82, vest[2]*0.82, yaw);

      // ОГРОМНЫЙ 3D ОРАНЖЕВЫЙ РЮКЗАК С ЕДОЙ У ЛОГИСТА МЕЛЛСТРОЯ!
      if (isLog) {
        const bp = pt(-0.34, torsoY + 0.06, 0);
        b.addBox(bp[0], bp[1], bp[2], 0.38, 0.64, 0.48, 0.96, 0.46, 0.08, yaw);
        const bpTop = pt(-0.35, torsoY + 0.40, 0);
        b.addBox(bpTop[0], bpTop[1], bpTop[2], 0.34, 0.12, 0.44, 0.98, 0.82, 0.22, yaw);
      }

      // Голова + Тактический шлем
      b.addBox(x, headY, z, 0.25, 0.26, 0.24, skin[0], skin[1], skin[2], yaw);
      b.addBox(x, headY + 0.12, z, 0.29, 0.18, 0.28, helm[0], helm[1], helm[2], yaw);
      const visor = pt(0.13, headY + 0.04, 0);
      b.addBox(visor[0], visor[1], visor[2], 0.06, 0.07, 0.22, 0.12, 0.14, 0.18, yaw);

      // Руки + 3D Автомат (если на броне техники — целится вверх в небо!)
      const aimPitch = opts.aimUp ? 0.52 : 0.0;
      const lArm = pt(0.24, torsoY + 0.10 + aimPitch * 0.18, -0.26);
      const rArm = pt(0.20, torsoY + 0.06 + aimPitch * 0.12, 0.25);
      b.addBox(lArm[0], lArm[1], lArm[2], 0.46, 0.13, 0.13, sleeve[0], sleeve[1], sleeve[2], yaw + 0.28, aimPitch);
      b.addBox(rArm[0], rArm[1], rArm[2], 0.42, 0.13, 0.13, sleeve[0], sleeve[1], sleeve[2], yaw - 0.15, aimPitch);

      if (!isLog) {
        const gunPos = pt(0.46, torsoY + 0.08 + aimPitch * 0.30, 0.10);
        b.addBox(gunPos[0], gunPos[1], gunPos[2], 0.88, 0.11, 0.08, 0.15, 0.16, 0.18, yaw, aimPitch);
        // Деревянное цевьё и магазин 3D автомата
        const hg = pt(0.56, torsoY + 0.08 + aimPitch * 0.34, 0.10);
        b.addBox(hg[0], hg[1], hg[2], 0.26, 0.10, 0.09, 0.52, 0.30, 0.14, yaw, aimPitch);
        const mag = pt(0.46, torsoY - 0.06 + aimPitch * 0.25, 0.10);
        b.addBox(mag[0], mag[1], mag[2], 0.09, 0.24, 0.06, 0.44, 0.22, 0.10, yaw, aimPitch - 0.25);

        if (opts.muzzleFlash > 0) {
          const mf = pt(0.95, torsoY + 0.10 + aimPitch * 0.52, 0.10);
          b.addBox(mf[0], mf[1], mf[2], 0.32, 0.22, 0.22, 1.0, 0.90, 0.25, yaw + 0.4, aimPitch);
        }
      }
    }

    // 2. 3D КУБ МЕЛЛСТРОЯ (текстурированный куб с его реальным фото + золотая окантовка + тело/руки/ноги/корона!)
    drawMellstroyCube3D(b, tb, m, time) {
      const x = m.x, z = m.y;
      const bob = Math.sin(time * 3.5) * 0.08;
      const yaw = m.yaw || time * 0.9;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, ly, z + lx * sy + lz * cy];

      // Ноги в чёрно-золотом стиле Versace
      const ll = pt(0, 0.38, -0.28);
      const rl = pt(0, 0.38, 0.28);
      b.addBox(ll[0], ll[1], ll[2], 0.24, 0.76, 0.24, 0.08, 0.08, 0.09, yaw);
      b.addBox(rl[0], rl[1], rl[2], 0.24, 0.76, 0.24, 0.08, 0.08, 0.09, yaw);
      // Золотые полосы на штанах
      b.addBox(ll[0], 0.38, ll[2], 0.26, 0.14, 0.26, 0.95, 0.76, 0.20, yaw);
      b.addBox(rl[0], 0.38, rl[2], 0.26, 0.14, 0.26, 0.95, 0.76, 0.20, yaw);

      // ОСНОВНОЙ ТЕКСТУРИРОВАННЫЙ 3D КУБ МЕЛЛСТРОЯ!
      const cubeY = 1.48 + bob;
      const cubeSize = 1.38;
      tb.addTexturedCube(x, cubeY, z, cubeSize, yaw);

      // Золотая рамка-основание и корона сверху куба
      b.addBox(x, cubeY - cubeSize * 0.52, z, cubeSize + 0.12, 0.12, cubeSize + 0.12, 0.96, 0.76, 0.20, yaw);
      b.addBox(x, cubeY + cubeSize * 0.52, z, cubeSize + 0.12, 0.10, cubeSize + 0.12, 0.96, 0.76, 0.20, yaw);
      // Золотая корона
      b.addBox(x, cubeY + cubeSize * 0.68, z, 0.72, 0.26, 0.72, 1.0, 0.84, 0.15, yaw + 0.4);

      // Руки куба Меллстроя (если в плену — подняты/связаны!)
      const armY = m.captured ? cubeY + 0.35 : cubeY - 0.1;
      const la = pt(0.1, armY, -0.84);
      const ra = pt(0.1, armY, 0.84);
      b.addBox(la[0], la[1], la[2], 0.26, 0.65, 0.24, 0.10, 0.10, 0.11, yaw, m.captured ? 0.5 : 0.15);
      b.addBox(ra[0], ra[1], ra[2], 0.26, 0.65, 0.24, 0.10, 0.10, 0.11, yaw, m.captured ? 0.5 : -0.15);
      // Золотые часы на руке
      b.addBox(ra[0], armY - 0.20, ra[2], 0.29, 0.12, 0.28, 0.98, 0.80, 0.25, yaw);
    }

    // 3. 3D МАШИНА (Бронепикап-техничка с кабиной, колёсами и десантом штурмовиков в кузове!)
    drawCar3D(b, veh, yBase = 0) {
      const x = veh.x, z = veh.y, yaw = veh.yaw;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, yBase + ly, z + lx * sy + lz * cy];

      const isEn = !!veh.isEnemy;
      const bodyCol = isEn
        ? (veh.hp > 40 ? [0.20, 0.23, 0.29] : [0.26, 0.20, 0.20])
        : (veh.hp > 40 ? [0.24, 0.31, 0.21] : [0.28, 0.22, 0.18]);
      const darkCol = [0.12, 0.13, 0.15];
      const glassCol = [0.35, 0.56, 0.68];

      // Рама / Шасси
      b.addBox(x, yBase + 0.72, z, 5.4, 0.48, 2.35, darkCol[0], darkCol[1], darkCol[2], yaw);
      // Капот спереди (+X)
      const hood = pt(1.75, 1.25, 0);
      b.addBox(hood[0], hood[1], hood[2], 1.75, 0.65, 2.25, bodyCol[0], bodyCol[1], bodyCol[2], yaw);
      // Бампер + фары
      const bump = pt(2.72, 0.88, 0);
      b.addBox(bump[0], bump[1], bump[2], 0.25, 0.38, 2.40, 0.16, 0.17, 0.18, yaw);
      const hl1 = pt(2.68, 1.24, -0.78), hl2 = pt(2.68, 1.24, 0.78);
      b.addBox(hl1[0], hl1[1], hl1[2], 0.12, 0.22, 0.34, 1.0, 0.96, 0.72, yaw);
      b.addBox(hl2[0], hl2[1], hl2[2], 0.12, 0.22, 0.34, 1.0, 0.96, 0.72, yaw);

      // КАБИНА
      const cab = pt(0.35, 1.85, 0);
      b.addBox(cab[0], cab[1], cab[2], 1.85, 1.15, 2.22, bodyCol[0]*1.08, bodyCol[1]*1.08, bodyCol[2]*1.08, yaw);
      const ws = pt(1.26, 2.02, 0);
      b.addBox(ws[0], ws[1], ws[2], 0.14, 0.62, 1.92, glassCol[0], glassCol[1], glassCol[2], yaw);
      // Люк на крыше кабины (открывается когда вылезает вояка сверху!)
      if (isEn) {
        const hatchOpen = (veh.topGunnerPop || 0) > 0.15;
        const hatchPos = pt(0.35, 2.45 + (hatchOpen ? 0.22 : 0), hatchOpen ? -0.52 : 0);
        b.addBox(hatchPos[0], hatchPos[1], hatchPos[2], 0.75, 0.10, 0.75, 0.16, 0.18, 0.22, yaw, 0, hatchOpen ? 1.2 : 0);
      }

      // Открытый кузов с бортами
      const bed = pt(-1.55, 1.02, 0);
      b.addBox(bed[0], bed[1], bed[2], 2.55, 0.22, 2.24, 0.20, 0.22, 0.19, yaw);
      const sideL = pt(-1.55, 1.48, -1.06), sideR = pt(-1.55, 1.48, 1.06), sideB = pt(-2.76, 1.48, 0);
      b.addBox(sideL[0], sideL[1], sideL[2], 2.55, 0.78, 0.16, bodyCol[0]*0.92, bodyCol[1]*0.92, bodyCol[2]*0.92, yaw);
      b.addBox(sideR[0], sideR[1], sideR[2], 2.55, 0.78, 0.16, bodyCol[0]*0.92, bodyCol[1]*0.92, bodyCol[2]*0.92, yaw);
      b.addBox(sideB[0], sideB[1], sideB[2], 0.16, 0.78, 2.24, bodyCol[0]*0.92, bodyCol[1]*0.92, bodyCol[2]*0.92, yaw);

      // 4 Колеса
      const wheels = [[1.65,-1.18], [1.65,1.18], [-1.65,-1.18], [-1.65,1.18]];
      for (const w of wheels) {
        const wp = pt(w[0], 0.52, w[1]);
        b.addBox(wp[0], wp[1], wp[2], 0.96, 0.96, 0.36, 0.10, 0.10, 0.11, yaw, veh.wheelRot || 0);
        b.addBox(wp[0], wp[1], wp[2], 0.46, 0.46, 0.40, 0.42, 0.44, 0.46, yaw, veh.wheelRot || 0);
      }

      // Синие полосы + ВОЯКА СВЕРХУ (вылезает на крышу и стреляет, когда встретятся машины!)
      if (isEn) {
        const stL = pt(-0.3, 1.50, -1.16), stR = pt(-0.3, 1.50, 1.16);
        b.addBox(stL[0], stL[1], stL[2], 4.2, 0.22, 0.08, 0.03, 0.54, 1.0, yaw);
        b.addBox(stR[0], stR[1], stR[2], 4.2, 0.22, 0.08, 0.03, 0.54, 1.0, yaw);

        if (veh.topGunnerAlive && (veh.topGunnerPop || 0) > 0.05) {
          const pop = veh.topGunnerPop;
          const gunr = pt(0.25, 1.55 + pop * 0.85, 0);
          this.drawHumanoid3D(b, gunr[0], gunr[2], veh.topGunnerYaw !== undefined ? veh.topGunnerYaw : yaw, {
            yBase: gunr[1],
            crouched: pop < 0.7,
            isFriendly: false,
            muzzleFlash: veh.topGunnerMuzzleFlash || 0
          });
        }

        // 0..6 ВРАЖЕСКИХ БОЙЦОВ В КУЗОВЕ МАШИНЫ (1..3 из них на ПВО — целятся вверх по дронам!)
        if (veh.passengers && veh.passengers.length > 0) {
          const pSlots = [
            [-0.85, -0.52], [-0.85, 0.52],
            [-1.58, -0.52], [-1.58, 0.52],
            [-2.28, -0.48], [-2.28, 0.48]
          ];
          for (let pi = 0; pi < veh.passengers.length && pi < pSlots.length; pi++) {
            const ps = veh.passengers[pi];
            if (!ps.alive) continue;
            const pp = pt(pSlots[pi][0], 1.10, pSlots[pi][1]);
            this.drawHumanoid3D(b, pp[0], pp[2], ps.aimYaw !== undefined ? ps.aimYaw : (yaw + (pi % 2 ? 1.3 : -1.3)), {
              yBase: yBase + 1.10,
              crouched: true,
              isFriendly: false,
              aimUp: !!ps.isAA,
              muzzleFlash: ps.muzzleFlash || 0
            });
          }
        }
      }

      // 3D ШТУРМОВИКИ НА ОБОРОНЕ В КУЗОВЕ
      const slots = [
        [-0.95, -0.52], [-0.95, 0.52],
        [-1.70, -0.52], [-1.70, 0.52],
        [-2.35, -0.45], [-2.35, 0.45]
      ];
      for (let i = 0; i < veh.mountedTroopers.length && i < slots.length; i++) {
        const tr = veh.mountedTroopers[i];
        const sp = pt(slots[i][0], 1.12, slots[i][1]);
        this.drawHumanoid3D(b, sp[0], sp[2], tr.aimYaw !== undefined ? tr.aimYaw : (yaw + (i % 2 ? 1.4 : -1.4)), {
          yBase: yBase + 1.12,
          crouched: true,
          isFriendly: true,
          aimUp: true,
          muzzleFlash: tr.muzzleFlash || 0
        });
      }
    }

    // 4. 3D ТАНК (ОБТ с гусеницами, вращающейся башней, длинной пушкой и десантом штурмовиков на броне!)
    drawTank3D(b, veh, yBase = 0) {
      const x = veh.x, z = veh.y, yaw = veh.yaw;
      const tyaw = veh.turretYaw !== undefined ? veh.turretYaw : yaw;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, yBase + ly, z + lx * sy + lz * cy];

      const isEn = !!veh.isEnemy;
      const armor = isEn
        ? (veh.hp > 60 ? [0.19, 0.22, 0.28] : [0.26, 0.19, 0.19])
        : (veh.hp > 40 ? [0.23, 0.29, 0.19] : [0.26, 0.20, 0.16]);
      const armor2 = isEn ? [0.14, 0.17, 0.22] : [0.19, 0.24, 0.16];
      const trackCol = [0.11, 0.11, 0.12];

      const trL = pt(0, 0.62, -1.62), trR = pt(0, 0.62, 1.62);
      b.addBox(trL[0], trL[1], trL[2], 6.8, 1.18, 0.72, trackCol[0], trackCol[1], trackCol[2], yaw);
      b.addBox(trR[0], trR[1], trR[2], 6.8, 1.18, 0.72, trackCol[0], trackCol[1], trackCol[2], yaw);
      const skL = pt(0, 1.05, -1.78), skR = pt(0, 1.05, 1.78);
      b.addBox(skL[0], skL[1], skL[2], 6.6, 0.56, 0.16, armor2[0], armor2[1], armor2[2], yaw);
      b.addBox(skR[0], skR[1], skR[2], 6.6, 0.56, 0.16, armor2[0], armor2[1], armor2[2], yaw);

      b.addBox(x, yBase + 1.18, z, 6.4, 1.12, 2.75, armor[0], armor[1], armor[2], yaw);
      const front = pt(3.25, 1.15, 0);
      b.addBox(front[0], front[1], front[2], 1.15, 0.85, 2.68, armor[0]*1.08, armor[1]*1.08, armor[2]*1.08, yaw, -0.35);

      const tcy = Math.cos(tyaw), tsy = Math.sin(tyaw);
      const tpt = (lx, ly, lz) => [x + lx * tcy - lz * tsy, yBase + ly, z + lx * tsy + lz * tcy];
      const turCenter = tpt(0.1, 2.15, 0);
      b.addBox(turCenter[0], turCenter[1], turCenter[2], 3.1, 0.92, 2.45, armor[0]*1.12, armor[1]*1.12, armor[2]*1.12, tyaw);
      const cup = tpt(-0.55, 2.72, -0.45);
      b.addBox(cup[0], cup[1], cup[2], 0.85, 0.34, 0.85, armor2[0], armor2[1], armor2[2], tyaw);

      const rec = (veh.cannonRecoil || 0) * 0.65;
      const bar = tpt(3.55 - rec, 2.18, 0);
      b.addBox(bar[0], bar[1], bar[2], 4.6, 0.24, 0.24, 0.16, 0.18, 0.15, tyaw);
      const ev = tpt(3.3 - rec, 2.18, 0);
      b.addBox(ev[0], ev[1], ev[2], 0.95, 0.34, 0.34, 0.20, 0.24, 0.18, tyaw);

      if (veh.muzzleFlash > 0) {
        const mf = tpt(6.0, 2.18, 0);
        b.addBox(mf[0], mf[1], mf[2], 1.5, 1.1, 1.1, 1.0, 0.85, 0.22, tyaw + 0.5);
      }

      if (isEn) {
        const bL = pt(0, 1.24, -1.86), bR = pt(0, 1.24, 1.86);
        b.addBox(bL[0], bL[1], bL[2], 5.6, 0.26, 0.09, 0.03, 0.54, 1.0, yaw);
        b.addBox(bR[0], bR[1], bR[2], 5.6, 0.26, 0.09, 0.03, 0.54, 1.0, yaw);
        const tBand = tpt(0.1, 2.32, 0);
        b.addBox(tBand[0], tBand[1], tBand[2], 3.22, 0.22, 2.58, 0.04, 0.56, 1.0, tyaw);

        // Вояка вылезает сверху из командирского люка танка при встрече машин!
        if (veh.topGunnerAlive && (veh.topGunnerPop || 0) > 0.05) {
          const pop = veh.topGunnerPop;
          const gunr = tpt(-0.55, 1.82 + pop * 0.88, -0.45);
          this.drawHumanoid3D(b, gunr[0], gunr[2], veh.topGunnerYaw !== undefined ? veh.topGunnerYaw : tyaw, {
            yBase: gunr[1],
            crouched: pop < 0.7,
            isFriendly: false,
            muzzleFlash: veh.topGunnerMuzzleFlash || 0
          });
        }

        if (veh.passengers && veh.passengers.length > 0) {
          const tSlots = [
            [-1.85, -1.05], [-1.85, 1.05],
            [-2.55, -0.85], [-2.55, 0.85],
            [ 1.65, -1.10], [ 1.65, 1.10]
          ];
          for (let pi = 0; pi < veh.passengers.length && pi < tSlots.length; pi++) {
            const ps = veh.passengers[pi];
            if (!ps.alive) continue;
            const pp = pt(tSlots[pi][0], 1.72, tSlots[pi][1]);
            this.drawHumanoid3D(b, pp[0], pp[2], ps.aimYaw !== undefined ? ps.aimYaw : (yaw + (pi % 2 ? 1.4 : -1.4)), {
              yBase: yBase + 1.72,
              crouched: true,
              isFriendly: false,
              aimUp: !!ps.isAA,
              muzzleFlash: ps.muzzleFlash || 0
            });
          }
        }
      }

      const slots = [
        [-1.85, -1.05], [-1.85, 1.05],
        [-2.55, -0.85], [-2.55, 0.85],
        [ 1.75, -1.15], [ 1.75, 1.15],
        [-0.35, -1.35], [-0.35, 1.35]
      ];
      for (let i = 0; i < veh.mountedTroopers.length && i < slots.length; i++) {
        const tr = veh.mountedTroopers[i];
        const sp = pt(slots[i][0], 1.74, slots[i][1]);
        this.drawHumanoid3D(b, sp[0], sp[2], tr.aimYaw !== undefined ? tr.aimYaw : (yaw + (i % 2 ? 1.3 : -1.3)), {
          yBase: yBase + 1.74,
          crouched: true,
          isFriendly: true,
          aimUp: true,
          muzzleFlash: tr.muzzleFlash || 0
        });
      }
    }

    // 4b. 3D РАЗРУШАЕМЫЙ ЖИЛОЙ ДОМ (3-5 этажей) ИЛИ СЕЛЬСКИЙ ДОМИК!
    drawBuilding3D(b, bld, time) {
      const x = bld.x, z = bld.y, yaw = bld.yaw || 0;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, ly, z + lx * sy + lz * cy];

      const flH = bld.floorH;
      const w = bld.w, d = bld.d;
      const wallCol = bld.wallCol;
      const winCol = [0.14, 0.24, 0.34];
      const balcCol = [wallCol[0] * 0.84, wallCol[1] * 0.84, wallCol[2] * 0.84];
      const ruinCol = [0.28, 0.27, 0.26];

      let highestAlive = -1;
      for (let i = 0; i < bld.floors.length; i++) {
        const fl = bld.floors[i];
        const y0 = i * flH;
        if (!fl.alive) {
          // Разрушенный этаж — обломки стен и торчащая арматура
          if (i === 0 || (i > 0 && bld.floors[i - 1].alive)) {
            b.addBox(x, y0 + 0.55, z, w * 0.92, 1.1, d * 0.92, ruinCol[0], ruinCol[1], ruinCol[2], yaw);
            const c1 = pt(-w * 0.32, y0 + 1.4, -d * 0.32);
            b.addBox(c1[0], c1[1], c1[2], w * 0.24, 1.7, d * 0.22, wallCol[0]*0.65, wallCol[1]*0.65, wallCol[2]*0.65, yaw);
          }
          continue;
        }
        highestAlive = i;
        const ym = y0 + flH * 0.5;
        // Основной блок этажа (чуть темнее при повреждениях!)
        const dmgDim = 0.72 + 0.28 * (fl.hp / fl.maxHp);
        b.addBox(x, ym, z, w, flH, d, wallCol[0]*dmgDim, wallCol[1]*dmgDim, wallCol[2]*dmgDim, yaw);
        // Межэтажное перекрытие (панельный шов)
        b.addBox(x, y0 + flH - 0.12, z, w + 0.22, 0.24, d + 0.22, 0.42, 0.44, 0.46, yaw);

        // Ряд окон с обеих длинных сторон (и балконы у многоэтажек!)
        const winCount = bld.kind === "apartment" ? 4 : 2;
        for (let wi = 0; wi < winCount; wi++) {
          const lx = -w * 0.36 + (winCount > 1 ? (wi / (winCount - 1)) * w * 0.72 : 0);
          const wf = pt(lx, ym + 0.15, d * 0.51);
          const wb = pt(lx, ym + 0.15, -d * 0.51);
          b.addBox(wf[0], wf[1], wf[2], 1.55, 1.45, 0.14, winCol[0], winCol[1], winCol[2], yaw);
          b.addBox(wb[0], wb[1], wb[2], 1.55, 1.45, 0.14, winCol[0], winCol[1], winCol[2], yaw);
          if (bld.kind === "apartment" && i >= 1 && wi % 2 === 0) {
            const bf = pt(lx, ym - 0.55, d * 0.57);
            b.addBox(bf[0], bf[1], bf[2], 2.1, 0.95, 0.85, balcCol[0], balcCol[1], balcCol[2], yaw);
          }
        }
        // Дверь подъезда на 1 этаже
        if (i === 0) {
          const dr = pt(0, 1.15, d * 0.52);
          b.addBox(dr[0], dr[1], dr[2], 1.7, 2.3, 0.24, 0.22, 0.20, 0.18, yaw);
        }
      }

      // Крыша (только если верхний этаж цел!)
      if (highestAlive === bld.floors.length - 1) {
        const topY = bld.floors.length * flH;
        if (bld.kind === "apartment") {
          b.addBox(x, topY + 0.35, z, w + 0.5, 0.7, d + 0.5, 0.30, 0.32, 0.35, yaw);
        } else {
          // Двускатная деревенская крыша!
          const rc = bld.roofCol;
          b.addBox(x, topY + 0.65, z, w + 0.8, 1.3, d + 0.7, rc[0], rc[1], rc[2], yaw);
          b.addBox(x, topY + 1.55, z, w * 0.82, 0.9, d * 0.65, rc[0]*0.9, rc[1]*0.9, rc[2]*0.9, yaw);
        }
      } else if (highestAlive < bld.floors.length - 1) {
        // Дым / огонь на месте обрушения
        const dy = Math.max(1.2, (highestAlive + 1) * flH + 0.8);
        const fl = 1.1 + Math.sin(time * 7 + bld.id) * 0.35;
        b.addBox(x, dy, z, 1.8, fl, 1.8, 0.95, 0.42, 0.08, time * 2);
      }
    }

    // 6b. 3D ПОСТЕПЕННО РАЗРУШАЕМЫЙ МОСТ Р-280 (5 стадий: 100% -> трещины -> дыры/арматура -> критич. -> обвал!)
    drawBridge3D(b, br, time) {
      const y = br.y;
      const deckY = br.deckY;
      const w = br.width;
      const sw = br.spanLen;

      for (let i = 0; i < br.spans.length; i++) {
        const sp = br.spans[i];
        const cx = sp.cx;
        const hpRatio = sp.alive ? Math.max(0, sp.hp / (sp.maxHp || 200)) : 0;

        // Бетонные опоры-быки в реке (темнеют и крошатся при сильных повреждениях)
        const pDmg = sp.alive ? (0.65 + 0.35 * hpRatio) : 0.48;
        const pCol = [0.48 * pDmg, 0.50 * pDmg, 0.52 * pDmg];
        const pH = sp.alive ? deckY : (deckY * 0.58);
        b.addBox(cx - sw * 0.48, pH * 0.5, y - w * 0.34, 2.6, pH, 2.8, pCol[0], pCol[1], pCol[2]);
        b.addBox(cx - sw * 0.48, pH * 0.5, y + w * 0.34, 2.6, pH, 2.8, pCol[0], pCol[1], pCol[2]);

        if (sp.alive && hpRatio > 0.75) {
          // ===== СТАДИЯ 0: ЦЕЛЫЙ ПРОЛЁТ (76-100% HP) =====
          b.addBox(cx, deckY - 0.55, y, sw + 0.3, 1.1, w, 0.42, 0.44, 0.46);
          b.addBox(cx, deckY + 0.05, y, sw + 0.3, 0.12, w - 1.2, 0.19, 0.20, 0.22);
          b.addBox(cx, deckY + 0.12, y, sw * 0.55, 0.03, 0.30, 0.90, 0.92, 0.95);
          b.addBox(cx, deckY + 0.65, y - w * 0.48, sw, 1.05, 0.55, 0.56, 0.58, 0.60);
          b.addBox(cx, deckY + 0.65, y + w * 0.48, sw, 1.05, 0.55, 0.56, 0.58, 0.60);
          if (i % 2 === 0) {
            b.addBox(cx, deckY + 3.4, y - w * 0.47, 0.26, 5.6, 0.26, 0.45, 0.48, 0.52);
            b.addBox(cx, deckY + 6.1, y - w * 0.36, 0.24, 0.24, 2.2, 0.55, 0.58, 0.62);
            b.addBox(cx, deckY + 5.9, y - w * 0.26, 0.6, 0.22, 0.45, 1.0, 0.92, 0.62);
          }
        } else if (sp.alive && hpRatio > 0.50) {
          // ===== СТАДИЯ 1: ТРЕЩИНЫ, СКОЛЫ И ВОРОНКА (51-75% HP) =====
          b.addBox(cx, deckY - 0.55, y, sw + 0.3, 1.08, w, 0.36, 0.37, 0.39);
          b.addBox(cx, deckY + 0.05, y, sw + 0.3, 0.12, w - 1.2, 0.16, 0.17, 0.18);
          // Тёмная воронка и трещины на полотне
          b.addBox(cx + 1.8, deckY + 0.13, y - 1.4, 4.2, 0.06, 3.6, 0.08, 0.08, 0.09, 0.35);
          b.addBox(cx - 2.5, deckY + 0.12, y + 1.8, 5.5, 0.04, 0.45, 0.07, 0.07, 0.08, -0.4);
          // Обломки бетона по краю и частично выбитые перила
          b.addBox(cx - sw * 0.25, deckY + 0.65, y - w * 0.48, sw * 0.46, 1.02, 0.55, 0.48, 0.50, 0.52);
          b.addBox(cx + sw * 0.28, deckY + 0.62, y - w * 0.48, sw * 0.35, 0.85, 0.55, 0.46, 0.47, 0.49, 0, 0.08);
          b.addBox(cx, deckY + 0.65, y + w * 0.48, sw * 0.85, 1.02, 0.55, 0.49, 0.50, 0.52);
          b.addBox(cx + 2.4, deckY + 0.35, y - 4.2, 1.5, 0.55, 1.2, 0.44, 0.45, 0.46, 0.6);
          if (i % 2 === 0) {
            // Покосившийся фонарный столб
            b.addBox(cx, deckY + 3.2, y - w * 0.47, 0.26, 5.4, 0.26, 0.40, 0.42, 0.45, 0, 0.14);
          }
          // Лёгкий дымок от воронки
          const sm = 0.65 + Math.sin(time * 5 + i) * 0.2;
          b.addBox(cx + 1.8, deckY + 0.75 + sm * 0.4, y - 1.4, 1.4, sm, 1.4, 0.32, 0.32, 0.34, time * 1.4);
        } else if (sp.alive && hpRatio > 0.25) {
          // ===== СТАДИЯ 2: СИЛЬНЫЕ РАЗРУШЕНИЯ — ПРОЛОМ, АРМАТУРА, БЕЗ ПЕРИЛ (26-50% HP) =====
          // Две суженные/надломленные половины плиты вокруг пролома по центру!
          b.addBox(cx - sw * 0.28, deckY - 0.62, y, sw * 0.46, 1.02, w * 0.94, 0.30, 0.31, 0.32, 0, -0.05);
          b.addBox(cx + sw * 0.28, deckY - 0.62, y, sw * 0.46, 1.02, w * 0.94, 0.30, 0.31, 0.32, 0, 0.05);
          // Боковая объездная полоса (по ней ещё можно проехать!)
          b.addBox(cx, deckY - 0.58, y + w * 0.24, sw + 0.2, 0.98, w * 0.46, 0.24, 0.25, 0.26);
          // Оголённые стальные балки и арматура через пролом
          b.addBox(cx, deckY - 0.45, y - 2.6, sw * 0.48, 0.22, 0.24, 0.48, 0.26, 0.14);
          b.addBox(cx, deckY - 0.45, y - 0.8, sw * 0.48, 0.22, 0.24, 0.46, 0.24, 0.14);
          b.addBox(cx, deckY - 0.45, y - 4.2, sw * 0.44, 0.20, 0.22, 0.44, 0.24, 0.15);
          // Обломки отбойников и огонь в проломе
          b.addBox(cx - sw * 0.34, deckY + 0.52, y + w * 0.46, sw * 0.30, 0.78, 0.52, 0.38, 0.39, 0.40, 0.12);
          b.addBox(cx - 1.2, deckY + 0.35, y - 3.6, 2.2, 0.7, 1.8, 0.35, 0.36, 0.37, 0.45, 0.2);
          const fl = 1.05 + Math.sin(time * 9 + i) * 0.32;
          b.addBox(cx, deckY + 0.35 + fl * 0.35, y - 2.2, 2.1, fl, 2.1, 0.96, 0.46, 0.08, time * 2.2);
        } else if (sp.alive) {
          // ===== СТАДИЯ 3: КРИТИЧЕСКОЕ СОСТОЯНИЕ — ВИСИТ НА БАЛКАХ (1-25% HP) =====
          // Опасная узкая просевшая полоска + наклонённые обломки плиты
          b.addBox(cx, deckY - 0.78, y + w * 0.22, sw + 0.2, 0.76, w * 0.40, 0.24, 0.23, 0.22, 0, 0.04, 0.06);
          b.addBox(cx - sw * 0.36, deckY - 0.85, y - 2.2, sw * 0.28, 0.82, w * 0.50, 0.25, 0.25, 0.25, 0.1, -0.18);
          b.addBox(cx + sw * 0.36, deckY - 0.88, y - 2.0, sw * 0.28, 0.82, w * 0.48, 0.24, 0.24, 0.24, -0.1, 0.20);
          // Гнутая ржавая арматура по всей ширине пролома
          b.addBox(cx, deckY - 0.58, y - 3.4, sw * 0.65, 0.18, 0.22, 0.52, 0.24, 0.12, 0.06);
          b.addBox(cx, deckY - 0.64, y - 1.2, sw * 0.65, 0.18, 0.22, 0.50, 0.22, 0.12, -0.08);
          // Часть кусков уже рухнула в воду!
          b.addBox(cx - 1.8, 0.45, y - 2.5, 4.4, 0.8, 3.4, 0.26, 0.27, 0.28, 0.5, 0.25);
          // Сильное пламя и чёрный дым
          const fl = 1.45 + Math.sin(time * 11 + i * 1.4) * 0.42;
          b.addBox(cx, deckY + 0.15 + fl * 0.4, y - 1.8, 2.5, fl, 2.5, 1.0, 0.38, 0.06, time * 2.8);
          b.addBox(cx + 1.2, deckY + 1.8 + Math.sin(time * 4 + i) * 0.4, y - 1.6, 2.4, 1.8, 2.4, 0.18, 0.18, 0.20, time);
        } else {
          // ===== СТАДИЯ 4: ПОЛНЫЙ ОБВАЛ ПРОЛЁТА (0% HP) =====
          b.addBox(cx - sw * 0.40, deckY - 0.8, y - 1.5, 3.6, 0.9, w * 0.55, 0.22, 0.21, 0.20, 0.15, -0.35);
          b.addBox(cx + sw * 0.38, deckY - 0.9, y + 1.8, 3.2, 0.9, w * 0.50, 0.21, 0.20, 0.19, -0.18, 0.38);
          b.addBox(cx - 2.5, 0.55, y - 2.0, 6.2, 1.1, 4.5, 0.26, 0.27, 0.28, 0.45, 0.28);
          b.addBox(cx + 3.2, 0.48, y + 2.8, 5.4, 0.9, 4.2, 0.24, 0.25, 0.26, -0.62, -0.22);
          const fl = 1.5 + Math.sin(time * 10 + i * 1.7) * 0.45;
          b.addBox(cx - sw * 0.42, deckY - 0.2 + fl * 0.4, y, 1.8, fl, 1.8, 1.0, 0.42, 0.06, time * 2.5);
        }

        // Жёлтый маркер-прогресс если этот пролёт прямо сейчас ремонтируется!
        if (br.repairingSpanId === sp.id) {
          const pulse = 0.6 + Math.sin(time * 12) * 0.25;
          b.addBox(cx, deckY + 1.6 + pulse * 0.3, y, 1.1, 1.1, 1.1, 0.98, 0.84, 0.14, time * 3.2, 0.7);
        }
      }
    }

    // 6c. 3D ВХОДЯЩАЯ БАЛЛИСТИЧЕСКАЯ РАКЕТА (летит по мосту!)
    drawIncomingMissile3D(b, ms, time) {
      const yaw = Math.atan2(ms.vy, ms.vx);
      const pitch = Math.atan2(ms.vz, Math.hypot(ms.vx, ms.vy));
      // Корпус ракеты + красная боеголовка + стабилизаторы + яркий факел двигателя!
      b.addBox(ms.x, ms.z, ms.y, 7.2, 0.85, 0.85, 0.84, 0.86, 0.89, yaw, pitch);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const nx = ms.x + cy * cp * 4.2, ny = ms.y + sy * cp * 4.2, nz = ms.z + sp * 4.2;
      b.addBox(nx, nz, ny, 2.2, 0.72, 0.72, 0.92, 0.14, 0.12, yaw, pitch);
      // Стабилизаторы в хвосте
      const tx = ms.x - cy * cp * 3.4, ty = ms.y - sy * cp * 3.4, tz = ms.z - sp * 3.4;
      b.addBox(tx, tz, ty, 1.4, 2.2, 0.16, 0.28, 0.30, 0.34, yaw, pitch);
      b.addBox(tx, tz, ty, 1.4, 0.16, 2.2, 0.28, 0.30, 0.34, yaw, pitch);
      // Пламя двигателя
      const fx = ms.x - cy * cp * 5.2, fy = ms.y - sy * cp * 5.2, fz = ms.z - sp * 5.2;
      const fl = 3.2 + Math.sin(time * 40) * 0.9;
      b.addBox(fx, fz, fy, fl, 1.05, 1.05, 1.0, 0.78, 0.15, yaw, pitch);
    }

    // 4d. 3D ГРАЖДАНСКИЙ ЖИТЕЛЬ (без брони, в гражданской куртке/джинсах!)
    drawCivilian3D(b, civ) {
      const x = civ.x, z = civ.y, yaw = civ.yaw || 0;
      const yb = civ.z || 0;
      const swing = Math.sin(civ.animPhase || 0) * 0.32;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, ly, z + lx * sy + lz * cy];

      const coat = civ.coatCol;
      const jeans = [0.18, 0.26, 0.42];
      const skin = [0.87, 0.70, 0.56];
      const hair = civ.hairCol;

      const ll = pt(swing * 0.22, yb + 0.38, -0.12);
      const rl = pt(-swing * 0.22, yb + 0.38, 0.12);
      b.addBox(ll[0], ll[1], ll[2], 0.16, 0.74, 0.16, jeans[0], jeans[1], jeans[2], yaw, -swing * 0.35);
      b.addBox(rl[0], rl[1], rl[2], 0.16, 0.74, 0.16, jeans[0], jeans[1], jeans[2], yaw, swing * 0.35);

      b.addBox(x, yb + 1.06, z, 0.28, 0.60, 0.40, coat[0], coat[1], coat[2], yaw);
      b.addBox(x, yb + 1.50, z, 0.22, 0.24, 0.22, skin[0], skin[1], skin[2], yaw);
      b.addBox(x, yb + 1.62, z, 0.24, 0.10, 0.24, hair[0], hair[1], hair[2], yaw);

      const la = pt(0, yb + 1.06, -0.27), ra = pt(0, yb + 1.06, 0.27);
      const panicLift = civ.panic ? 0.85 : 0;
      b.addBox(la[0], la[1] + panicLift * 0.25, la[2], 0.13, 0.48, 0.13, coat[0]*0.92, coat[1]*0.92, coat[2]*0.92, yaw, panicLift);
      b.addBox(ra[0], ra[1] + panicLift * 0.25, ra[2], 0.13, 0.48, 0.13, coat[0]*0.92, coat[1]*0.92, coat[2]*0.92, yaw, panicLift);
    }

    // 4d2. 3D АРТИЛЛЕРИЙСКАЯ ПУШКА (ГАУБИЦА 152ММ НА БАЗЕ — ЗАРЯЖАЕТСЯ И МОЖЕТ БЫТЬ УНИЧТОЖЕНА!)
    drawArtillery3D(b, art, time) {
      const x = art.x, z = art.y, yaw = art.yaw || 0.7;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, ly, z + lx * sy + lz * cy];

      // Мешки с песком вокруг огневой позиции
      const sand = [0.56, 0.50, 0.36];
      for (let k = -2; k <= 2; k++) {
        const sp = pt(3.2, 0.55, k * 1.4);
        b.addBox(sp[0], sp[1], sp[2], 1.1, 1.1, 1.3, sand[0], sand[1], sand[2], yaw);
      }

      if (!art.alive) {
        // Уничтоженная гаубица — сгоревший остов + огонь!
        b.addBox(x, 0.75, z, 3.8, 1.2, 2.4, 0.14, 0.13, 0.13, yaw);
        const bp = pt(1.5, 0.9, 0.4);
        b.addBox(bp[0], bp[1], bp[2], 3.8, 0.28, 0.28, 0.18, 0.16, 0.16, yaw + 0.3, -0.25);
        const fl = 1.2 + Math.sin(time * 9) * 0.35;
        b.addBox(x, 1.6 + fl * 0.4, z, 1.5, fl, 1.5, 1.0, 0.42, 0.08, time * 2);
        return;
      }

      const green = [0.22, 0.30, 0.18];
      const dark  = [0.14, 0.16, 0.15];
      const rec = (art.recoil || 0) * 0.85;

      // Разведённые станины лафета сзади (-X)
      let p = pt(-2.2, 0.32, -1.15);
      b.addBox(p[0], p[1], p[2], 4.2, 0.28, 0.28, green[0], green[1], green[2], yaw + 0.36);
      p = pt(-2.2, 0.32, 1.15);
      b.addBox(p[0], p[1], p[2], 4.2, 0.28, 0.28, green[0], green[1], green[2], yaw - 0.36);

      // 2 массивных колеса
      let wl = pt(0.2, 0.72, -1.45), wr = pt(0.2, 0.72, 1.45);
      b.addBox(wl[0], wl[1], wl[2], 1.42, 1.42, 0.38, 0.10, 0.10, 0.11, yaw);
      b.addBox(wr[0], wr[1], wr[2], 1.42, 1.42, 0.38, 0.10, 0.10, 0.11, yaw);
      b.addBox(wl[0], wl[1], wl[2], 0.65, 0.65, 0.44, green[0], green[1], green[2], yaw);
      b.addBox(wr[0], wr[1], wr[2], 0.65, 0.65, 0.44, green[0], green[1], green[2], yaw);

      // Ось и бронещит
      b.addBox(x, 0.85, z, 0.9, 0.75, 2.6, green[0], green[1], green[2], yaw);
      const sh = pt(0.85, 1.65, 0);
      b.addBox(sh[0], sh[1], sh[2], 0.22, 1.55, 2.55, green[0]*1.08, green[1]*1.08, green[2]*1.08, yaw, -0.2);

      // Длинный 152мм ствол (наклонён вверх + откат при залпе!)
      const elev = 0.48;
      const bar = pt(2.25 - rec * Math.cos(elev), 2.15 - rec * Math.sin(elev), 0);
      b.addBox(bar[0], bar[1], bar[2], 6.4, 0.32, 0.32, dark[0], dark[1], dark[2], yaw, elev);
      // Дульный тормоз
      const muz = pt(5.05 - rec * Math.cos(elev), 3.60 - rec * Math.sin(elev), 0);
      b.addBox(muz[0], muz[1], muz[2], 0.75, 0.48, 0.48, 0.12, 0.13, 0.14, yaw, elev);

      // Вспышка мощного залпа гаубицы
      if (art.muzzleFlash > 0) {
        const mf = pt(5.9, 4.05, 0);
        b.addBox(mf[0], mf[1], mf[2], 2.4, 1.9, 1.9, 1.0, 0.82, 0.18, yaw, elev, time * 20);
      }

      // Ящик со снарядами рядом + визуальные 3D снаряды, сколько сейчас ЗАРЯЖЕНО!
      const cr = pt(-0.8, 0.42, 2.35);
      b.addBox(cr[0], cr[1], cr[2], 1.7, 0.82, 1.1, 0.25, 0.31, 0.17, yaw);
      for (let s = 0; s < art.shellsLoaded; s++) {
        const sp = pt(-1.2 + s * 0.42, 1.05, 2.35);
        b.addBox(sp[0], sp[1], sp[2], 0.20, 0.72, 0.20, 0.90, 0.72, 0.18, yaw);
      }
    }

    // 4d3. ВНУТРИ ХАММАМА: 3D КРОССОВКИ ADIDAS + 3D МУЖИК РЯДОМ (РАССКАЗЫВАЕТ ОПИСАНИЕ!)
    drawHammamInterior3D(b, hm, time) {
      // 1. 3D Мужик-банщик рядом с кроссовками (машет руками, когда рассказывает описание!)
      const gx = hm.guyX, gz = hm.guyY, gyaw = hm.guyYaw || 0;
      const talking = hm.talkTimer > 0;
      const wave = talking ? Math.sin(time * 16) * 0.55 : Math.sin(time * 1.8) * 0.06;
      const cy = Math.cos(gyaw), sy = Math.sin(gyaw);
      const pt = (lx, ly, lz) => [gx + lx * cy - lz * sy, ly, gz + lx * sy + lz * cy];

      // Ноги + шлёпки
      let p = pt(0, 0.55, -0.14); b.addBox(p[0], p[1], p[2], 0.18, 0.65, 0.18, 0.84, 0.68, 0.54, gyaw);
      p = pt(0, 0.55, 0.14);      b.addBox(p[0], p[1], p[2], 0.18, 0.65, 0.18, 0.84, 0.68, 0.54, gyaw);
      // Белое полотенце на поясе + халат
      b.addBox(gx, 1.02, gz, 0.36, 0.45, 0.48, 0.95, 0.95, 0.97, gyaw);
      b.addBox(gx, 1.44, gz, 0.34, 0.48, 0.46, 0.86, 0.70, 0.56, gyaw);
      // Голова + усы + банная шапочка
      b.addBox(gx, 1.84, gz, 0.25, 0.26, 0.24, 0.86, 0.70, 0.56, gyaw);
      b.addBox(gx, 2.00, gz, 0.28, 0.14, 0.28, 0.96, 0.92, 0.82, gyaw);
      const must = pt(0.14, 1.79, 0);
      b.addBox(must[0], must[1], must[2], 0.05, 0.05, 0.16, 0.16, 0.12, 0.10, gyaw);
      // Руки (жестикулирует при описании кроссовок!)
      const la = pt(0.10, 1.44 + Math.abs(wave) * 0.25, -0.32);
      const ra = pt(0.10, 1.44 + Math.abs(wave) * 0.25,  0.32);
      b.addBox(la[0], la[1], la[2], 0.15, 0.48, 0.15, 0.86, 0.70, 0.56, gyaw, wave + (talking ? 0.6 : 0));
      b.addBox(ra[0], ra[1], ra[2], 0.15, 0.48, 0.15, 0.86, 0.70, 0.56, gyaw, -wave + (talking ? 0.6 : 0));

      // 2. 3D КРОССОВКИ ADIDAS SUPER ULTRA MEGA STEP НА ПОДИУМЕ (исчезают после взятия!)
      if (!hm.sneakersTaken) {
        const sx = hm.sneakerX, sz = hm.sneakerY;
        const bob = Math.sin(time * 4.2) * 0.08;
        const rot = time * 1.1;
        const c = Math.cos(rot), s = Math.sin(rot);
        for (const side of [-0.28, 0.28]) {
          const kx = sx - side * s;
          const kz = sz + side * c;
          const ky = 1.32 + bob;
          // Белая толстая подошва (мега степ!)
          b.addBox(kx, ky, kz, 0.68, 0.14, 0.28, 0.96, 0.97, 0.98, rot);
          // Чёрный корпус кроссовка
          b.addBox(kx - 0.05 * c, ky + 0.14, kz - 0.05 * s, 0.56, 0.20, 0.26, 0.10, 0.11, 0.14, rot);
          // 3 легендарные неоновые полоски Adidas по бокам!
          b.addBox(kx, ky + 0.14, kz, 0.24, 0.14, 0.29, 0.20, 0.88, 1.0, rot);
          // Яркий язычок
          b.addBox(kx - 0.16 * c, ky + 0.26, kz - 0.16 * s, 0.22, 0.14, 0.22, 0.98, 0.82, 0.14, rot);
        }
      }
    }

    // 4e. 3D ШАХЕД (ДЕЛЬТА-КРЫЛО БПЛА-КАМИКАДЗЕ — ВОЗМЕЗДИЕ ЗА ГРАЖДАНСКИХ!)
    drawShahed3D(b, sh, time) {
      const x = sh.x, y = sh.z, z = sh.y;
      const yaw = sh.yaw || 0, pitch = sh.pitch || -0.2;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, y + ly, z + lx * sy + lz * cy];

      // Фюзеляж
      b.addBox(x, y, z, 4.4, 0.55, 0.65, 0.22, 0.23, 0.25, yaw, pitch);
      // Дельта-крыло (треугольный силуэт из 3 ступеней!)
      let p = pt(-0.3, 0, 0);
      b.addBox(p[0], p[1], p[2], 2.2, 0.16, 2.2, 0.26, 0.27, 0.29, yaw, pitch);
      p = pt(-1.2, 0, 0);
      b.addBox(p[0], p[1], p[2], 1.5, 0.15, 3.6, 0.24, 0.25, 0.27, yaw, pitch);
      // Законцовки крыльев (кили)
      const wl = pt(-1.7, 0.15, -1.8), wr = pt(-1.7, 0.15, 1.8);
      b.addBox(wl[0], wl[1], wl[2], 0.85, 0.72, 0.10, 0.20, 0.21, 0.23, yaw, pitch);
      b.addBox(wr[0], wr[1], wr[2], 0.85, 0.72, 0.10, 0.20, 0.21, 0.23, yaw, pitch);
      // Толкающий винт сзади + красный строб!
      const prp = pt(-2.3, 0, 0);
      b.addBox(prp[0], prp[1], prp[2], 0.14, 1.1, 0.18, 0.12, 0.12, 0.14, yaw, pitch, time * 35);
      const nos = pt(2.25, 0.05, 0);
      b.addBox(nos[0], nos[1], nos[2], 0.55, 0.42, 0.42, 1.0, 0.18, 0.12, yaw, pitch);
    }

    // 5. 3D ВРАЖЕСКИЙ FPV-ДРОН В НЕБЕ (крест, 4 винта, заряд, мигающий красный маячок)
    drawEnemyDrone3D(b, ed, time) {
      const x = ed.x, y = ed.z, z = ed.y;
      const yaw = ed.yaw || 0;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly, lz) => [x + lx * cy - lz * sy, y + ly, z + lx * sy + lz * cy];

      // Х-рама
      b.addBox(x, y, z, 1.45, 0.14, 0.18, 0.14, 0.14, 0.16, yaw + 0.78);
      b.addBox(x, y, z, 1.45, 0.14, 0.18, 0.14, 0.14, 0.16, yaw - 0.78);
      // Заряд снизу
      b.addBox(x, y - 0.22, z, 0.72, 0.24, 0.24, 0.35, 0.38, 0.26, yaw);
      // Мигающий красный маячок (хорошо виден на фоне неба!)
      const blink = Math.sin(time * 24) > 0;
      b.addBox(x, y + 0.16, z, 0.34, 0.22, 0.34, blink ? 1.0 : 0.45, 0.08, 0.08, yaw);

      // 4 вращающихся пропеллера
      const props = [[0.52,0.52],[0.52,-0.52],[-0.52,0.52],[-0.52,-0.52]];
      for (const p of props) {
        const pp = pt(p[0], 0.10, p[1]);
        b.addBox(pp[0], pp[1], pp[2], 0.56, 0.05, 0.56, 0.22, 0.24, 0.28, time * 25);
      }
    }

    // 6. 3D ЗДАНИЯ ОДИНАКОВЫХ ВИЛЛ (7 секторов у каждой виллы — настоящей и фейковых!)
    drawVillaSector3D(b, tb, s, time) {
      if (!s.alive) {
        // Разрушенный сектор (руины + огонь!)
        b.addBox(s.x, 1.1, s.y, s.w * 0.92, 2.2, s.d * 0.92, 0.17, 0.16, 0.15);
        b.addBox(s.x - s.w * 0.2, 2.3, s.y + s.d * 0.15, s.w * 0.38, 1.8, s.d * 0.35, 0.22, 0.19, 0.17, 0.3);
        const fl = 1.6 + Math.sin(time * 9 + s.id) * 0.5;
        b.addBox(s.x, 2.6 + fl * 0.5, s.y, 2.2, fl, 2.2, 1.0, 0.44, 0.06, time * 2);
        return;
      }
      const c1 = hexToRGB(s.col);
      const cr = hexToRGB(s.roof);
      const ca = hexToRGB(s.accent);

      // Основной корпус здания
      b.addBox(s.x, s.h * 0.5, s.y, s.w, s.h, s.d, c1[0], c1[1], c1[2]);
      // Крыша / карниз
      b.addBox(s.x, s.h + 0.45, s.y, s.w + 1.0, 0.9, s.d + 1.0, cr[0], cr[1], cr[2]);

      if (s.isMain) {
        // Панорамные окна и золотые колонны главного особняка
        b.addBox(s.x, s.h * 0.55, s.y + s.d * 0.51, s.w * 0.72, s.h * 0.42, 0.25, 0.22, 0.40, 0.56);
        b.addBox(s.x, s.h * 0.55, s.y - s.d * 0.51, s.w * 0.72, s.h * 0.42, 0.25, 0.22, 0.40, 0.56);
        for (let k = -1; k <= 1; k += 2) {
          b.addBox(s.x + k * s.w * 0.35, s.h * 0.5, s.y + s.d * 0.54, 1.2, s.h, 1.2, ca[0], ca[1], ca[2]);
        }
      } else if (s.isPool) {
        // Вода бассейна сверху террасы
        b.addBox(s.x, s.h + 0.96, s.y, s.w * 0.76, 0.14, s.d * 0.72, 0.10, 0.80, 0.95);
      } else if (s.isHeli) {
        // Буква H на вертолётной площадке
        b.addBox(s.x - 3.5, s.h + 0.96, s.y, 1.2, 0.12, 10, 0.98, 0.82, 0.15);
        b.addBox(s.x + 3.5, s.h + 0.96, s.y, 1.2, 0.12, 10, 0.98, 0.82, 0.15);
        b.addBox(s.x, s.h + 0.96, s.y, 7.2, 0.12, 1.2, 0.98, 0.82, 0.15);
      } else if (s.isEW) {
        // Высокая вышка РЭБ с красным маяком
        b.addBox(s.x, s.h + 8.5, s.y, 1.8, 17, 1.8, 0.46, 0.50, 0.55);
        b.addBox(s.x, s.h + 15.5, s.y, 6.0, 0.5, 0.5, 0.75, 0.78, 0.82);
        b.addBox(s.x, s.h + 17.5, s.y, 1.2, 1.2, 1.2, 1.0, 0.12, 0.12);
      } else if (s.isStudio) {
        // Неоновая фиолетовая подсветка и 3D куб-билборд Меллстроя на крыше (ОДИНАКОВЫЙ на всех виллах!)
        b.addBox(s.x, s.h + 0.95, s.y, s.w * 0.92, 0.35, s.d * 0.92, 0.65, 0.25, 0.95);
        tb.addTexturedCube(s.x, s.h + 4.4, s.y, 5.2, time * 0.35);
      }
    }

    // 7. 3D АВТОМАТ АК-47 ОТ ПЕРВОГО ЛИЦА (В ПРОСТРАНСТВЕ КАМЕРЫ!)
    drawViewmodelAK3D(u, adsLerp, time) {
      const gl = this.gl;
      const vm = this.vmBatch;
      vm.reset();

      // Очищаем только буфер глубины, чтобы 3D автомат никогда не проваливался в стены!
      gl.clear(gl.DEPTH_BUFFER_BIT);

      const aspect = this.canvas.width / Math.max(1, this.canvas.height);
      mat4Perspective(this.vmProjMat, 58 * Math.PI / 180, aspect, 0.04, 15.0);

      // Позиция 3D автомата: плавный переход между бедром и прицелом (ADS)
      const moveBobX = Math.cos(u.bobPhase * 0.5) * 0.016 * (1 - adsLerp * 0.75);
      const moveBobY = Math.abs(Math.sin(u.bobPhase)) * 0.014 * (1 - adsLerp * 0.75);
      const recZ = u.recoil * 0.075;
      const recPitch = u.recoil * 0.11;
      const relT = u.reloadTimer > 0 ? Math.sin(u.reloadTimer * 3.8) : 0;
      const relDrop = u.reloadTimer > 0 ? 0.14 : 0;

      // В пространстве камеры: +X вправо, +Y вверх, -Z вперёд (вглубь экрана!)
      // Наш addBox с yaw = -PI/2 направляет локальный +X вдоль -Z!
      const gx = 0.25 * (1 - adsLerp) + moveBobX;
      const gy = -0.225 * (1 - adsLerp) - 0.145 * adsLerp - moveBobY - relDrop;
      const gz = -0.50 + recZ + 0.08 * adsLerp;

      const gunYaw = -Math.PI * 0.5 + (u.reloadTimer > 0 ? 0.25 : 0);
      const gunPitch = recPitch + (u.reloadTimer > 0 ? -0.35 : 0);
      const gunRoll = (u.reloadTimer > 0 ? 0.45 : 0);

      // Вспомогательная локальная точка на автомате (lx=вперёд к дулу, ly=вверх, lz=вправо)
      // Так как yaw = -PI/2 -> +X локальный = -Z экранный, +Z локальный = +X экранный!
      const cyw = Math.cos(gunYaw), syw = Math.sin(gunYaw);
      const cp = Math.cos(gunPitch), sp = Math.sin(gunPitch);
      const cr = Math.cos(gunRoll), sr = Math.sin(gunRoll);
      const gp = (lx, ly, lz) => {
        const y1 = ly * cr - lz * sr;
        const z1 = ly * sr + lz * cr;
        const x2 = lx * cp - y1 * sp;
        const y2 = lx * sp + y1 * cp;
        return [gx + x2 * cyw - z1 * syw, gy + y2, gz + x2 * syw + z1 * cyw];
      };

      const metal1 = [0.16, 0.17, 0.19];
      const metal2 = [0.22, 0.24, 0.27];
      const wood1  = [0.49, 0.26, 0.11];
      const wood2  = [0.40, 0.20, 0.09];
      const bakel  = [0.58, 0.24, 0.09];
      const glove  = [0.15, 0.17, 0.14];
      const sleeve = [0.20, 0.29, 0.18];

      // Ствольная коробка (receiver)
      let p = gp(0.0, 0.0, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.34, 0.082, 0.056, metal1[0], metal1[1], metal1[2], gunYaw, gunPitch, gunRoll);
      // Крышка ствольной коробки (верхняя скошенная часть)
      p = gp(-0.02, 0.048, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.29, 0.026, 0.048, metal2[0], metal2[1], metal2[2], gunYaw, gunPitch, gunRoll);

      // Деревянный приклад
      p = gp(-0.27, -0.025, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.25, 0.09, 0.048, wood2[0], wood2[1], wood2[2], gunYaw, gunPitch - 0.08, gunRoll);

      // Пистолетная рукоять + правая рука в тактической перчатке
      p = gp(-0.10, -0.085, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.046, 0.11, 0.038, wood1[0], wood1[1], wood1[2], gunYaw, gunPitch + 0.28, gunRoll);
      p = gp(-0.11, -0.095, 0.01);
      vm.addBox(p[0], p[1], p[2], 0.075, 0.08, 0.075, glove[0], glove[1], glove[2], gunYaw, gunPitch, gunRoll);
      p = gp(-0.24, -0.18, 0.06);
      vm.addBox(p[0], p[1], p[2], 0.24, 0.09, 0.09, sleeve[0], sleeve[1], sleeve[2], gunYaw - 0.2, gunPitch + 0.3, gunRoll);

      // Деревянное цевьё (нижнее + верхнее)
      p = gp(0.28, -0.005, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.22, 0.064, 0.058, wood1[0], wood1[1], wood1[2], gunYaw, gunPitch, gunRoll);
      p = gp(0.27, 0.036, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.18, 0.030, 0.046, wood2[0], wood2[1], wood2[2], gunYaw, gunPitch, gunRoll);

      // Левая рука под цевьём
      p = gp(0.27, -0.062, -0.01);
      vm.addBox(p[0], p[1], p[2], 0.09, 0.065, 0.078, glove[0], glove[1], glove[2], gunYaw, gunPitch, gunRoll);
      p = gp(0.14, -0.17, -0.12);
      vm.addBox(p[0], p[1], p[2], 0.28, 0.088, 0.088, sleeve[0], sleeve[1], sleeve[2], gunYaw + 0.42, gunPitch + 0.35, gunRoll);

      // Газовая трубка + Ствол + Дульный тормоз
      p = gp(0.45, 0.035, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.18, 0.022, 0.022, metal2[0], metal2[1], metal2[2], gunYaw, gunPitch, gunRoll);
      p = gp(0.55, 0.006, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.36, 0.026, 0.026, metal1[0], metal1[1], metal1[2], gunYaw, gunPitch, gunRoll);
      p = gp(0.74, 0.006, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.055, 0.032, 0.032, 0.10, 0.11, 0.12, gunYaw, gunPitch, gunRoll);

      // Целик (задний прицел) и Мушка (передний прицел — ровно по центру в ADS!)
      p = gp(0.14, 0.068, -0.015);
      vm.addBox(p[0], p[1], p[2], 0.032, 0.022, 0.010, 0.10, 0.10, 0.11, gunYaw, gunPitch, gunRoll);
      p = gp(0.14, 0.068, 0.015);
      vm.addBox(p[0], p[1], p[2], 0.032, 0.022, 0.010, 0.10, 0.10, 0.11, gunYaw, gunPitch, gunRoll);

      // Стойка мушки + сама игла мушки (подсвечена зелёной тритиевой точкой!)
      p = gp(0.68, 0.044, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.024, 0.055, 0.018, metal1[0], metal1[1], metal1[2], gunYaw, gunPitch, gunRoll);
      p = gp(0.68, 0.072, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.010, 0.018, 0.008, 0.25, 1.0, 0.35, gunYaw, gunPitch, gunRoll);

      // Изогнутый бакелитовый магазин АК (вынимается при перезарядке!)
      const magDrop = u.reloadTimer > 0 ? Math.abs(relT) * 0.22 : 0;
      p = gp(0.09, -0.10 - magDrop, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.068, 0.13, 0.036, bakel[0], bakel[1], bakel[2], gunYaw, gunPitch - 0.18, gunRoll);
      p = gp(0.125, -0.20 - magDrop, 0.0);
      vm.addBox(p[0], p[1], p[2], 0.066, 0.12, 0.035, bakel[0]*0.92, bakel[1]*0.92, bakel[2]*0.92, gunYaw, gunPitch - 0.40, gunRoll);

      // 3D Вспышка выстрела на дуле!
      if (u.muzzleFlash > 0) {
        p = gp(0.84, 0.01, 0.0);
        vm.addBox(p[0], p[1], p[2], 0.16, 0.13, 0.13, 1.0, 0.92, 0.35, gunYaw, gunPitch, time * 30);
        vm.addBox(p[0], p[1], p[2], 0.24, 0.06, 0.06, 1.0, 0.65, 0.12, gunYaw, gunPitch, time * 30 + 0.78);
      }

      gl.useProgram(this.colProg.program);
      gl.uniformMatrix4fv(this.colProg.uMVP, false, this.vmProjMat);
      gl.uniform3f(this.colProg.uCamPos, 0, 0, 0);
      gl.uniform3f(this.colProg.uFogCol, 0.55, 0.66, 0.76);
      gl.uniform1f(this.colProg.uFogStart, 50.0);
      gl.uniform1f(this.colProg.uFogEnd, 100.0);
      vm.flush(gl, this.colProg);
    }

    // ===================== ГЛАВНЫЙ КАДР 3D РЕНДЕРА =====================
    render(G, cam, adsLerp) {
      const gl = this.gl;
      if (!gl || !G) return;

      const W = this.canvas.width, H = this.canvas.height;
      gl.viewport(0, 0, W, H);

      // Атмосферное небо и туман
      const fogR = 0.46, fogG = 0.58, fogB = 0.68;
      gl.clearColor(fogR, fogG, fogB, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const fovDeg = cam.fovDeg || 68;
      mat4Perspective(this.projMat, fovDeg * Math.PI / 180, W / Math.max(1, H), 0.25, 1300);

      const fx = Math.cos(cam.yaw) * Math.cos(cam.pitch);
      const fy = Math.sin(cam.pitch);
      const fz = Math.sin(cam.yaw) * Math.cos(cam.pitch);
      mat4LookAt(
        this.viewMat,
        cam.x, cam.z, cam.y,
        cam.x + fx, cam.z + fy, cam.y + fz,
        0, 1, 0
      );
      mat4Multiply(this.vpMat, this.projMat, this.viewMat);

      const fogStart = cam.z > 100 ? 350.0 : 190.0;
      const fogEnd   = cam.z > 100 ? 1150.0 : 640.0;

      // 1. Статичный мир (земля, дороги, окопы FPV, деревья, кусты, трава, камни)
      gl.useProgram(this.colProg.program);
      gl.uniformMatrix4fv(this.colProg.uMVP, false, this.vpMat);
      gl.uniform3f(this.colProg.uCamPos, cam.x, cam.z, cam.y);
      gl.uniform3f(this.colProg.uFogCol, fogR, fogG, fogB);
      gl.uniform1f(this.colProg.uFogStart, fogStart);
      gl.uniform1f(this.colProg.uFogEnd, fogEnd);

      const stride = FLOATS_PER_VERT * 4;
      for (const ch of this.staticChunks) {
        gl.bindBuffer(gl.ARRAY_BUFFER, ch.vb);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ch.ib);
        gl.enableVertexAttribArray(this.colProg.aPos);
        gl.vertexAttribPointer(this.colProg.aPos, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(this.colProg.aNorm);
        gl.vertexAttribPointer(this.colProg.aNorm, 3, gl.FLOAT, false, stride, 12);
        gl.enableVertexAttribArray(this.colProg.aCol);
        gl.vertexAttribPointer(this.colProg.aCol, 3, gl.FLOAT, false, stride, 24);
        gl.drawElements(gl.TRIANGLES, ch.count, gl.UNSIGNED_SHORT, 0);
      }

      // 2. Собираем динамические 3D объекты в пределах дальности прорисовки
      const db = this.dynBatch;
      const bb = this.bldgBatch;
      const tb = this.texBatch;
      db.reset();
      bb.reset();
      tb.reset();

      const maxD = cam.z > 100 ? 1100 : 540;
      const maxDEntity = cam.z > 100 ? 680 : 340;

      // 2a. Все 4 виллы + 3-5 этажные жилые дома + сельские домики + мосты (в отдельном bldgBatch!)
      for (const v of G.villas) {
        if (Math.hypot(v.x - cam.x, v.y - cam.y) > maxD + 180) continue;
        for (const s of v.sectors) {
          this.drawVillaSector3D(bb, tb, s, G.time);
        }
      }
      if (G.buildings) {
        for (const bld of G.buildings) {
          if (Math.hypot(bld.x - cam.x, bld.y - cam.y) > maxD + 60) continue;
          this.drawBuilding3D(bb, bld, G.time);
        }
      }
      if (G.bridge && Math.hypot(G.bridge.cx - cam.x, G.bridge.y - cam.y) < maxD + 260) {
        this.drawBridge3D(bb, G.bridge, G.time);
      }

      // 2a3. 3D Мины на трассе Р-280
      if (G.mines) {
        for (const mn of G.mines) {
          if (!mn.alive) continue;
          if (Math.hypot(mn.x - cam.x, mn.y - cam.y) > maxDEntity * 0.78) continue;
          const my = G.getGroundHeight ? G.getGroundHeight(mn.x, mn.y) : 0;
          db.addBox(mn.x, my + 0.14, mn.y, 0.78, 0.16, 0.78, 0.22, 0.27, 0.18, 0.4);
          db.addBox(mn.x, my + 0.24, mn.y, 0.42, 0.07, 0.42, 0.36, 0.38, 0.34, 0.4);
          const blink = Math.sin(G.time * 7 + mn.x) > 0.4;
          db.addBox(mn.x, my + 0.29, mn.y, 0.12, 0.06, 0.12, blink ? 1.0 : 0.45, 0.12, 0.10, 0);
        }
      }

      // 2b. 3D Техника игрока (с учётом высоты моста Р-280!)
      for (const veh of G.vehicles) {
        const vy = G.getGroundHeight ? Math.max(0, G.getGroundHeight(veh.x, veh.y)) : 0;
        if (!veh.alive) {
          db.addBox(veh.x, vy + 0.9, veh.y, veh.kind === "tank" ? 6.2 : 5.0, 1.5, veh.kind === "tank" ? 3.2 : 2.2, 0.14, 0.13, 0.12, veh.yaw);
          continue;
        }
        if (Math.hypot(veh.x - cam.x, veh.y - cam.y) > maxD) continue;
        if (veh.kind === "tank") this.drawTank3D(db, veh, vy);
        else this.drawCar3D(db, veh, vy);
      }

      // 2b2. Вражеская 3D техника (на лесных тропинках + вылезающий сверху вояка!)
      if (G.enemyVehicles) {
        for (const ev of G.enemyVehicles) {
          if (Math.hypot(ev.x - cam.x, ev.y - cam.y) > maxD) continue;
          const evy = G.getGroundHeight ? Math.max(0, G.getGroundHeight(ev.x, ev.y)) : 0;
          if (!ev.alive) {
            db.addBox(ev.x, evy + 0.9, ev.y, ev.kind === "tank" ? 6.2 : 5.0, 1.5, ev.kind === "tank" ? 3.2 : 2.2, 0.14, 0.13, 0.12, ev.yaw);
            const fl = 1.1 + Math.sin(G.time * 8 + ev.x) * 0.35;
            db.addBox(ev.x, evy + 1.9 + fl * 0.4, ev.y, 1.3, fl, 1.3, 1.0, 0.42, 0.06, G.time * 2.5);
            continue;
          }
          if (ev.kind === "tank") this.drawTank3D(db, ev, evy);
          else this.drawCar3D(db, ev, evy);
        }
      }

      // 2b3. Входящие баллистические ракеты (летят по мосту Р-280!)
      if (G.bridgeMissiles) {
        for (const ms of G.bridgeMissiles) {
          this.drawIncomingMissile3D(db, ms, G.time);
        }
      }

      // 2b4. Разлетающиеся 3D обломки моста!
      if (G.bridgeDebris) {
        for (const dbp of G.bridgeDebris) {
          if (Math.hypot(dbp.x - cam.x, dbp.y - cam.y) > maxD) continue;
          db.addBox(dbp.x, dbp.z, dbp.y, dbp.sx, dbp.sy, dbp.sz, dbp.r, dbp.g, dbp.b, dbp.yaw, dbp.pitch, dbp.roll);
        }
      }

      // 2c. 3D Трупы (остаются на реальной высоте грунта / на дне окопа!)
      for (const c of G.corpses) {
        if (Math.hypot(c.x - cam.x, c.y - cam.y) > maxDEntity * 0.85) continue;
        const gy = G.getGroundHeight ? G.getGroundHeight(c.x, c.y) : 0;
        this.drawHumanoid3D(db, c.x, c.y, c.yaw, {
          yBase: gy,
          fallen: true,
          fallProgress: c.fallProgress,
          isFriendly: c.isFriendly,
          isLogistician: c.isLogistician
        });
      }

      // 2d. 3D Враги
      for (const en of G.enemies) {
        if (Math.hypot(en.x - cam.x, en.y - cam.y) > maxDEntity) continue;
        const gy = G.getGroundHeight ? G.getGroundHeight(en.x, en.y) : 0;
        this.drawHumanoid3D(db, en.x, en.y, en.yaw || 0, {
          yBase: gy,
          crouched: en.crouched,
          animPhase: en.animPhase,
          isFriendly: false,
          isLogistician: en.type === "logistician",
          muzzleFlash: en.muzzleFlash
        });
      }

      // 2e. Наши бойцы пешком
      for (const f of G.getAllAliveFriendlies()) {
        if (f.inVehicleId) continue;
        if (G.controlMode === "foot" && f.id === G.activeUnitId) continue;
        if (Math.hypot(f.x - cam.x, f.y - cam.y) > maxDEntity) continue;
        const gy = G.getGroundHeight ? G.getGroundHeight(f.x, f.y) : 0;
        this.drawHumanoid3D(db, f.x, f.y, f.yaw || 0, {
          yBase: gy,
          animPhase: f.bobPhase,
          isFriendly: true,
          muzzleFlash: f.muzzleFlash
        });
      }

      // 2f. 3D КУБ МЕЛЛСТРОЯ (если он не сидит в машине с игроком)
      if (!G.mellstroy.inVehicleId && Math.hypot(G.mellstroy.x - cam.x, G.mellstroy.y - cam.y) < maxD) {
        if (!(G.mellstroy.captured && G.controlMode === "foot" && G.mellstroy.carrierId === G.activeUnitId && Math.hypot(G.mellstroy.x - cam.x, G.mellstroy.y - cam.y) < 1.2)) {
          this.drawMellstroyCube3D(db, tb, G.mellstroy, G.time);
        }
      }

      // 2g. 3D СКЛАД ЕДЫ (СУХПАЙКИ) ПРЯМО В ОКОПЕ БАЗЫ
      if (G.baseFood && Math.hypot(G.baseFood.x - cam.x, G.baseFood.y - cam.y) < maxDEntity) {
        const bf = G.baseFood;
        const by = G.getGroundHeight ? G.getGroundHeight(bf.x, bf.y) : -1.55;
        // Основной армейский деревянный ящик провизии
        db.addBox(bf.x, by + 0.36, bf.y, 1.75, 0.72, 1.05, 0.34, 0.25, 0.14, 0.12);
        // Усилительные планки и яркая оранжево-жёлтая полоса «ПРОДОВОЛЬСТВИЕ»
        db.addBox(bf.x, by + 0.74, bf.y, 1.82, 0.08, 1.12, 0.22, 0.30, 0.17, 0.12);
        db.addBox(bf.x, by + 0.42, bf.y, 1.79, 0.16, 1.09, 0.96, 0.52, 0.08, 0.12);

        // Индивидуальные 3D-пайки, тушёнка и фляга сверху ящика (по числу оставшихся порций!)
        const slots = [
          [-0.50, -0.18], [-0.05, -0.20],
          [ 0.42, -0.14], [ 0.05,  0.22]
        ];
        for (let k = 0; k < bf.rations && k < slots.length; k++) {
          const sx = bf.x + slots[k][0];
          const sz = bf.y + slots[k][1];
          // Сухпай (зелёно-песочная коробка с жёлтой лентой)
          db.addBox(sx, by + 0.90, sz, 0.36, 0.22, 0.26, 0.76, 0.58, 0.22, 0.2 + k * 0.35);
          db.addBox(sx, by + 1.02, sz, 0.34, 0.05, 0.10, 0.98, 0.80, 0.18, 0.2 + k * 0.35);
        }
        // Жестяная банка тушёнки и армейская фляга рядом на ящике
        if (bf.rations > 0) {
          db.addBox(bf.x - 0.52, by + 0.91, bf.y + 0.24, 0.18, 0.24, 0.18, 0.78, 0.18, 0.14, 0.3);
          db.addBox(bf.x + 0.55, by + 0.94, bf.y + 0.22, 0.18, 0.30, 0.14, 0.18, 0.38, 0.16, -0.2);
          // Лёгкий плавающий 3D-маячок над ящиком, чтобы еду было сразу видно в окопе!
          const mbob = Math.sin(G.time * 3.8) * 0.10;
          db.addBox(bf.x, by + 1.62 + mbob, bf.y, 0.34, 0.34, 0.34, 0.98, 0.65, 0.10, G.time * 1.8, 0.65);
        }
      }

      // 2g2. Выпавшие 3D рюкзаки с ЕДОЙ от логистов
      for (const fd of G.foodDrops) {
        if (Math.hypot(fd.x - cam.x, fd.y - cam.y) > maxDEntity) continue;
        const fy = G.getGroundHeight ? G.getGroundHeight(fd.x, fd.y) : 0;
        const bob = Math.sin(G.time * 4 + fd.x) * 0.1;
        db.addBox(fd.x, fy + 0.45 + bob, fd.y, 0.75, 0.65, 0.55, 0.96, 0.45, 0.08, G.time * 1.4);
        db.addBox(fd.x, fy + 0.80 + bob, fd.y, 0.68, 0.14, 0.48, 0.98, 0.86, 0.25, G.time * 1.4);
      }

      // 2h. Вражеские 3D FPV-дроны в небе
      for (const ed of G.enemyDrones) {
        if (Math.hypot(ed.x - cam.x, ed.y - cam.y) > maxD) continue;
        this.drawEnemyDrone3D(db, ed, G.time);
      }

      // 2i. Летящие 3D пули и снаряды танка (трассеры!)
      for (const bl of G.bullets) {
        const len = bl.isTankShell ? 2.6 : 1.8;
        const thk = bl.isTankShell ? 0.24 : 0.08;
        const col = bl.isTankShell ? [1.0, 0.78, 0.18] : (bl.isEnemy ? [1.0, 0.28, 0.22] : [1.0, 0.95, 0.45]);
        const byaw = Math.atan2(bl.vy, bl.vx);
        const bpitch = Math.atan2(bl.vz, Math.hypot(bl.vx, bl.vy));
        db.addBox(bl.x, bl.z, bl.y, len, thk, thk, col[0], col[1], col[2], byaw, bpitch);
      }

      // 2j. 3D Частицы взрывов, дыма, попаданий и крови
      for (const p of G.particles) {
        if (Math.hypot(p.x - cam.x, p.y - cam.y) > maxDEntity) continue;
        const sz = p.size * (0.4 + 0.6 * (p.life / p.maxLife));
        db.addBox(p.x, p.z, p.y, sz, sz, sz, p.r, p.g, p.b, p.rot || 0, p.rot || 0);
      }

      // 2k. Маяк-столб над окопом, когда ведёшь пленного Меллстроя!
      if (G.mellstroy.captured) {
        const tx = G.trenches[0].x, ty = G.trenches[0].y;
        db.addBox(tx, 35, ty, 1.8, 70, 1.8, 0.18, 0.96, 0.42, G.time * 2);
      }

      // 2l. 3D Гражданские жители (в домах и сёлах!)
      if (G.civilians) {
        for (const civ of G.civilians) {
          if (!civ.alive) continue;
          if (Math.hypot(civ.x - cam.x, civ.y - cam.y) > maxDEntity) continue;
          this.drawCivilian3D(db, civ);
        }
      }

      // 2m. Физические обломки стен (падают, крутятся, отскакивают и наносят урон!)
      if (G.debris) {
        for (const deb of G.debris) {
          if (Math.hypot(deb.x - cam.x, deb.y - cam.y) > maxDEntity) continue;
          db.addBox(deb.x, deb.z, deb.y, deb.sx, deb.sy, deb.sz, deb.r, deb.g, deb.b, deb.yaw, deb.pitch, deb.roll);
        }
      }

      // 2n. 3D Шахеды возмездия в небе!
      if (G.shaheds) {
        for (const sh of G.shaheds) {
          this.drawShahed3D(db, sh, G.time);
        }
      }

      // 2o. 3D Артиллерийская пушка на базе
      if (G.artillery && Math.hypot(G.artillery.x - cam.x, G.artillery.y - cam.y) < maxD) {
        this.drawArtillery3D(db, G.artillery, G.time);
      }

      // 2p. Внутренности Хаммама (3D Мужик + 3D Кроссовки Adidas)
      if (G.hammam && Math.hypot(G.hammam.x - cam.x, G.hammam.y - cam.y) < maxDEntity) {
        this.drawHammamInterior3D(db, G.hammam, G.time);
      }

      // 2q. Падающие 3D бомбы дрона со сбросом!
      if (G.droppedBombs) {
        for (const bm of G.droppedBombs) {
          db.addBox(bm.x, bm.z, bm.y, 0.28, 0.72, 0.28, 0.22, 0.28, 0.18, 0, 0);
          db.addBox(bm.x, bm.z - 0.36, bm.y, 0.22, 0.18, 0.22, 0.96, 0.22, 0.14, 0, 0);
          db.addBox(bm.x, bm.z + 0.38, bm.y, 0.42, 0.16, 0.08, 0.48, 0.50, 0.52, 0, 0);
        }
      }

      // 2r. Летящие 3D артиллерийские снаряды 152мм!
      if (G.artilleryShells) {
        for (const sh of G.artilleryShells) {
          const syaw = Math.atan2(sh.vy, sh.vx);
          const spitch = Math.atan2(sh.vz, Math.hypot(sh.vx, sh.vy));
          db.addBox(sh.x, sh.z, sh.y, 2.4, 0.42, 0.42, 1.0, 0.72, 0.18, syaw, spitch);
        }
      }

      // Выводим оба динамических цветных батча (здания/мосты + бойцы/техника/обломки)
      bb.flush(gl, this.colProg);
      db.flush(gl, this.colProg);

      // Выводим текстурированный батч (3D Куб Меллстроя и билборды!)
      gl.useProgram(this.texProg.program);
      gl.uniformMatrix4fv(this.texProg.uMVP, false, this.vpMat);
      gl.uniform3f(this.texProg.uCamPos, cam.x, cam.z, cam.y);
      gl.uniform3f(this.texProg.uFogCol, fogR, fogG, fogB);
      gl.uniform1f(this.texProg.uFogStart, fogStart);
      gl.uniform1f(this.texProg.uFogEnd, fogEnd);
      tb.flush(gl, this.texProg, this.mellTex);

      // 3. 3D АВТОМАТ ОТ 1 ЛИЦА (только в пешем режиме и НЕ внутри Хаммама — там оружие забирается!)
      if (G.controlMode === "foot" && !G.inHammam) {
        const u = G.getActiveHumanUnit();
        if (u && u.alive) {
          this.drawViewmodelAK3D(u, adsLerp, G.time);
        }
      }
    }
  }

  window.Renderer3D = Renderer3D;
})();
