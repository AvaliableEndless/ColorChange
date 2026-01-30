import { useCallback, useEffect, useRef } from 'react';

// 片元着色器：swap + lock（锁定像素输出原图像素）
const fragmentShaderSource = `
  precision highp float;
  uniform sampler2D u_source;
  uniform sampler2D u_original;
  uniform sampler2D u_lockMask;
  uniform vec3 u_targetColor;
  uniform vec3 u_replaceColor;
  uniform float u_tolerance;
  uniform float u_softness;
  varying vec2 v_texCoord;

  void main() {
    vec4 src = texture2D(u_source, v_texCoord);
    vec4 orig = texture2D(u_original, v_texCoord);
    float locked = texture2D(u_lockMask, v_texCoord).r;
    if (locked > 0.5) {
      gl_FragColor = orig;
      return;
    }

    float dist = distance(src.rgb, u_targetColor);
    // 逻辑驱动：计算边缘权重
    float mask = 1.0 - smoothstep(u_tolerance, u_tolerance + u_softness, dist);
    gl_FragColor = vec4(mix(src.rgb, u_replaceColor, mask), src.a);
  }
`;

const vertexShaderSource = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  void main() {
    gl_Position = vec4(a_position, 0, 1);
    v_texCoord = a_texCoord;
  }
`;

export const useColorEngine = (canvasRef, imageElement) => {
  const programRef = useRef(null);
  const glRef = useRef(null);
  const sourceTexRef = useRef(null);
  const originalTexRef = useRef(null);
  const lockMaskTexRef = useRef(null);
  const imageRef = useRef(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const maxTexSizeRef = useRef(0);

  // 初始化 WebGL
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageElement) return;

    imageRef.current = imageElement;

    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
    glRef.current = gl;
    if (!gl) return;
    maxTexSizeRef.current = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;

    // 1. 编译着色器 (此处省略具体的 compile 和 link 辅助代码，逻辑同前)
    const program = createProgram(gl, vertexShaderSource, fragmentShaderSource);
    programRef.current = program;
    gl.useProgram(program);

    // 2. 设置顶点数据 (铺满全屏的两个三角形)
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 0, 1,   1, -1, 1, 1,  -1, 1, 0, 0,
      -1, 1, 0, 0,    1, -1, 1, 1,   1, 1, 1, 0,
    ]), gl.STATIC_DRAW);

    // 3. 绑定属性
    const posLoc = gl.getAttribLocation(program, "a_position");
    const texLoc = gl.getAttribLocation(program, "a_texCoord");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(texLoc);
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 16, 8);

    const setupTexture = (tex, filter) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    };

    // 4. 创建纹理：source / original / lockMask
    const sourceTex = gl.createTexture();
    const originalTex = gl.createTexture();
    const lockMaskTex = gl.createTexture();
    if (!sourceTex || !originalTex || !lockMaskTex) return;

    // 注意：我们的纹理坐标已经按“图片坐标系(左上为原点)”设置过一次翻转
    // 如果再开启 UNPACK_FLIP_Y_WEBGL，会导致上下颠倒（双重翻转）
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const w = imageElement.naturalWidth || imageElement.width;
    const h = imageElement.naturalHeight || imageElement.height;
    // 超过 GPU 最大纹理尺寸会导致 WebGL 纹理上传失败（预览空白/报错）
    const maxSize = maxTexSizeRef.current;
    if (maxSize && (w > maxSize || h > maxSize)) {
      // 不初始化纹理，交给上层走 CPU 逻辑
      sourceTexRef.current = null;
      originalTexRef.current = null;
      lockMaskTexRef.current = null;
      sizeRef.current = { w: 0, h: 0 };
      return;
    }

    // original：固定为原图
    setupTexture(originalTex, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageElement);

    // source：初始也为原图，后续每次 render 可更新为 canvas
    setupTexture(sourceTex, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageElement);

    // lockMask：默认为全 0（不锁），R=255 表示锁定
    setupTexture(lockMaskTex, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      w,
      h,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(w * h * 4),
    );

    sourceTexRef.current = sourceTex;
    originalTexRef.current = originalTex;
    lockMaskTexRef.current = lockMaskTex;
    sizeRef.current = { w, h };

    // 5. 画布尺寸与 viewport
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);

    // 6. sampler 绑定到纹理单元 0/1/2
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTex);
    gl.uniform1i(gl.getUniformLocation(program, "u_source"), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, originalTex);
    gl.uniform1i(gl.getUniformLocation(program, "u_original"), 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, lockMaskTex);
    gl.uniform1i(gl.getUniformLocation(program, "u_lockMask"), 2);

  }, [imageElement]); // 只有当图片切换时才重新初始化纹理

  // 上传 lock mask：data 为 RGBA Uint8Array，R=255 表示锁定
  const setLockMask = useCallback((mask) => {
    const gl = glRef.current;
    const tex = lockMaskTexRef.current;
    if (!gl || !tex || !mask) return;
    const { width, height, data } = mask;
    if (!width || !height || !data) return;
    const maxSize = maxTexSizeRef.current;
    if (maxSize && (width > maxSize || height > maxSize)) return;

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data,
    );
  }, []);

  // 渲染函数：暴露给外部调用
  const render = useCallback((params) => {
    const gl = glRef.current;
    const program = programRef.current;
    const sourceTex = sourceTexRef.current;
    if (!gl || !program || !sourceTex) return;

    gl.useProgram(program);

    // 更新纹理输入：支持多 pass（source 可以是 image 或 canvas）
    const source = params?.source || imageRef.current;
    if (source) {
      // 避免未加载/尺寸为 0 的 source 触发底层拷贝错误
      const isImg = typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement;
      const isCanvas = typeof HTMLCanvasElement !== "undefined" && source instanceof HTMLCanvasElement;
      const sw = isImg ? source.naturalWidth : isCanvas ? source.width : 0;
      const sh = isImg ? source.naturalHeight : isCanvas ? source.height : 0;
      if (!sw || !sh) return;

      const maxSize = maxTexSizeRef.current;
      if (maxSize && (sw > maxSize || sh > maxSize)) {
        throw new Error("WEBGL_SOURCE_TOO_LARGE");
      }

      // 如果 source 尺寸与当前纹理/viewport 不一致，重新对齐（避免 glCopySubTextureCHROMIUM Negative offset）
      const { w, h } = sizeRef.current;
      if (sw !== w || sh !== h) {
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = sw;
          canvas.height = sh;
        }
        gl.viewport(0, 0, sw, sh);
        sizeRef.current = { w: sw, h: sh };
        // 重新分配 lockMask 纹理存储（默认全 0）
        if (lockMaskTexRef.current) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, lockMaskTexRef.current);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            sw,
            sh,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            new Uint8Array(sw * sh * 4),
          );
        }
        // original 纹理尽量保持为当前 imageElement
        const origTex = originalTexRef.current;
        const imgEl = imageRef.current;
        if (origTex && imgEl && imgEl.naturalWidth && imgEl.naturalHeight) {
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, origTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgEl);
        }
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sourceTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      const err = gl.getError();
      if (err && err !== gl.NO_ERROR) {
        throw new Error(`WEBGL_TEX_UPLOAD_FAILED_${err}`);
      }
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    // 更新 Uniform 变量 (不触发 React 渲染，纯 GPU 更新)
    gl.uniform3fv(gl.getUniformLocation(program, "u_targetColor"), params.targetColor);
    gl.uniform3fv(gl.getUniformLocation(program, "u_replaceColor"), params.replaceColor);
    gl.uniform1f(gl.getUniformLocation(program, "u_tolerance"), params.tolerance);
    gl.uniform1f(gl.getUniformLocation(program, "u_softness"), params.softness);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    const drawErr = gl.getError();
    if (drawErr && drawErr !== gl.NO_ERROR) {
      throw new Error(`WEBGL_DRAW_FAILED_${drawErr}`);
    }
  }, []);

  return { render, setLockMask };
};

// 辅助函数：创建 WebGL 程序
function createProgram(gl, vs, fs) {
  const vShader = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vShader, vs);
  gl.compileShader(vShader);
  const fShader = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fShader, fs);
  gl.compileShader(fShader);
  const prog = gl.createProgram();
  gl.attachShader(prog, vShader);
  gl.attachShader(prog, fShader);
  gl.linkProgram(prog);
  return prog;
}