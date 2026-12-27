const canvas = document.querySelector('#art');
const stage = document.querySelector('#stage');
const video = document.querySelector('#camera-feed');
const status = document.querySelector('#status');
const stageError = document.querySelector('#stage-error');
const cameraButton = document.querySelector('#camera-button');
const micButton = document.querySelector('#mic-button');
const soundButton = document.querySelector('#sound-button');
const sceneButton = document.querySelector('#scene-button');
const pauseButton = document.querySelector('#pause-button');
const fullscreenButton = document.querySelector('#fullscreen-button');
const recordButton = document.querySelector('#record-button');
const intensity = document.querySelector('#intensity');
const intensityValue = document.querySelector('#intensity-value');
const sceneLabel = document.querySelector('#scene-label');
const recordingBadge = document.querySelector('#recording-badge');

const worlds = ['COSMIC BLOOM', 'LIQUID TEMPLE', 'ELECTRIC DREAM'];
const state = {
  scene: 0,
  intensity: 0.7,
  paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
  time: 0,
  pointer: [0.5, 0.5],
  camera: null,
  microphone: null,
  audio: null,
  analyser: null,
  micSource: null,
  sound: null,
  recorder: null,
};

function message(text) {
  status.textContent = text;
}

function setToggle(button, enabled) {
  button.setAttribute('aria-pressed', String(enabled));
  button.querySelector('.button-state').textContent = enabled ? 'ON' : 'OFF';
}

function updatePause() {
  pauseButton.setAttribute('aria-pressed', String(state.paused));
  pauseButton.querySelectorAll('span')[1].textContent = state.paused ? 'Resume motion' : 'Pause motion';
  pauseButton.querySelector('.button-symbol').textContent = state.paused ? '▶' : 'Ⅱ';
}
updatePause();

const vertexSource = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const fragmentSource = `
precision highp float;
uniform vec2 resolution;
uniform vec2 pointer;
uniform vec2 cameraSize;
uniform float time;
uniform float intensity;
uniform float audioLevel;
uniform float cameraOn;
uniform float world;
uniform sampler2D cameraTexture;

#define PI 3.14159265359

mat2 rotate(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

vec3 palette(float t, float mode) {
  vec3 a = vec3(0.52, 0.39, 0.40);
  vec3 b = vec3(0.53, 0.44, 0.46);
  vec3 c = vec3(1.0, 1.0, 1.0);
  vec3 d = vec3(0.05, 0.20, 0.42);
  if (mode > 0.5 && mode < 1.5) {
    a = vec3(0.42, 0.43, 0.50);
    b = vec3(0.42, 0.48, 0.51);
    d = vec3(0.47, 0.20, 0.32);
  } else if (mode > 1.5) {
    a = vec3(0.53, 0.38, 0.37);
    b = vec3(0.47, 0.48, 0.50);
    d = vec3(0.62, 0.19, 0.12);
  }
  return a + b * cos(6.28318 * (c * t + d));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * resolution.xy) / min(resolution.x, resolution.y);
  float t = time * 0.16;
  float energy = intensity * 0.55 + audioLevel * 1.8;
  vec2 p = uv;
  p *= rotate((pointer.x - 0.5) * 0.4 + t * 0.12);
  float radius = length(p);
  float angle = atan(p.y, p.x);
  float segments = world < 0.5 ? 7.0 : (world < 1.5 ? 9.0 : 6.0);
  float wedge = PI * 2.0 / segments;
  angle = abs(mod(angle + wedge * 0.5, wedge) - wedge * 0.5);
  vec2 folded = vec2(cos(angle), sin(angle)) * radius;
  vec2 q = folded;
  float detail = 0.0;
  float drift = t + (pointer.y - 0.5) * 0.8;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    q = abs(q) / clamp(dot(q, q), 0.34, 1.35) - vec2(0.74 + 0.09 * sin(drift + fi), 0.53);
    q *= rotate(0.35 + sin(drift * 0.6 + fi) * 0.16);
    detail += exp(-3.4 * abs(dot(q, vec2(0.7, 0.7)))) / (fi + 1.0);
  }
  float petals = sin(angle * segments * 0.5 + 2.5 * sin(radius * 5.0 - t * 1.3));
  float ripples = sin(radius * (24.0 + energy * 7.0) - t * 4.0 + 2.2 * sin(angle * segments + t));
  float contours = pow(0.5 + 0.5 * cos(13.0 * length(q) - drift * 2.0), 5.0);
  float flow = sin(q.x * 2.1 + q.y * 1.8 + drift * 1.4);
  float bands = sin(radius * 9.0 - drift * 2.0 + detail * 1.9 + petals * 0.8);
  float colorIndex = 0.16 * detail + 0.13 * flow + 0.2 * bands + radius * 0.25 - t * 0.12 + world * 0.19;
  vec3 color = palette(colorIndex, world);
  vec3 deep = palette(colorIndex + 0.30, world) * 0.25;
  float silk = smoothstep(-0.9, 0.85, bands + ripples * 0.25);
  color = mix(deep, color, 0.38 + 0.62 * silk);
  color += palette(colorIndex + 0.12, world) * contours * 0.31;
  float filament = pow(max(0.0, 1.0 - abs(sin(detail * 4.0 + radius * 11.0 - t * 2.0))), 18.0);
  color += vec3(1.0, 0.72, 0.43) * filament * 0.32;

  if (cameraOn > 0.5) {
    vec2 samplePoint = folded * rotate(t * 0.12) * (0.8 + 0.1 * sin(t));
    samplePoint += 0.5 + vec2(0.05 * sin(drift), 0.03 * cos(drift));
    samplePoint = 1.0 - abs(mod(samplePoint, 2.0) - 1.0);
    samplePoint.x = 1.0 - samplePoint.x;
    float screenAspect = resolution.x / resolution.y;
    float videoAspect = cameraSize.x / max(cameraSize.y, 1.0);
    if (videoAspect > screenAspect) samplePoint.x = (samplePoint.x - 0.5) * screenAspect / videoAspect + 0.5;
    else samplePoint.y = (samplePoint.y - 0.5) * videoAspect / screenAspect + 0.5;
    vec3 cam = texture2D(cameraTexture, samplePoint).rgb;
    float lum = dot(cam, vec3(0.299, 0.587, 0.114));
    color = mix(color, color * (0.35 + cam * 1.45) + palette(lum * 0.5 + colorIndex, world) * lum * 0.32, 0.65);
  }
  float vignette = 1.0 - smoothstep(0.25, 1.2, radius) * 0.55;
  color *= vignette;
  color = pow(max(color, 0.0), vec3(0.88));
  gl_FragColor = vec4(color, 1.0);
}`;

function createRenderer() {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL is unavailable. Try a current browser with hardware acceleration enabled.');
  function shader(type, source) {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(result);
      gl.deleteShader(result);
      throw new Error(`Could not compile artwork: ${error}`);
    }
    return result;
  }
  const program = gl.createProgram();
  const vertex = shader(gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Could not start artwork: ${gl.getProgramInfoLog(program)}`);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = {};
  for (const name of ['resolution', 'pointer', 'cameraSize', 'time', 'intensity', 'audioLevel', 'cameraOn', 'world', 'cameraTexture']) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.uniform1i(uniforms.cameraTexture, 0);
  return { gl, uniforms };
}

let renderer;
try {
  renderer = createRenderer();
} catch (error) {
  stageError.hidden = false;
  stageError.textContent = error.message;
  message(error.message);
  recordButton.disabled = true;
}

let lastFrame = 0;
let level = 0;
let needsRender = true;
function render(now) {
  if (!renderer) return;
  const { gl, uniforms } = renderer;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  const resized = canvas.width !== width || canvas.height !== height;
  if (resized) {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    needsRender = true;
  }
  if (!state.paused) state.time += Math.min((now - (lastFrame || now)) / 1000, 0.05);
  lastFrame = now;
  if (state.paused && !needsRender) {
    requestAnimationFrame(render);
    return;
  }
  needsRender = false;
  if (state.analyser && !state.paused) {
    const data = new Uint8Array(state.analyser.frequencyBinCount);
    state.analyser.getByteFrequencyData(data);
    const mean = data.reduce((sum, value) => sum + value, 0) / data.length / 255;
    level += (mean - level) * 0.12;
  } else if (!state.analyser) {
    level *= 0.95;
  }
  const cameraReady = Boolean(state.camera && video.readyState >= 2);
  if (cameraReady) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  }
  gl.uniform2f(uniforms.resolution, width, height);
  gl.uniform2f(uniforms.pointer, ...state.pointer);
  gl.uniform2f(uniforms.cameraSize, video.videoWidth || 1, video.videoHeight || 1);
  gl.uniform1f(uniforms.time, state.time);
  gl.uniform1f(uniforms.intensity, state.intensity);
  gl.uniform1f(uniforms.audioLevel, level);
  gl.uniform1f(uniforms.cameraOn, cameraReady ? 1 : 0);
  gl.uniform1f(uniforms.world, state.scene);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  requestAnimationFrame(render);
}
if (renderer) requestAnimationFrame(render);

function movePointer(event) {
  const rect = canvas.getBoundingClientRect();
  state.pointer = [(event.clientX - rect.left) / rect.width, 1 - (event.clientY - rect.top) / rect.height];
}
canvas.addEventListener('pointermove', movePointer);
canvas.addEventListener('pointerdown', movePointer);

function stopStream(stream) {
  stream.getTracks().forEach((track) => track.stop());
}

async function media(kind) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera and microphone access requires HTTPS or localhost in a supported browser.');
  return navigator.mediaDevices.getUserMedia(kind === 'camera' ? { video: { facingMode: 'user' }, audio: false } : { audio: true, video: false });
}

cameraButton.addEventListener('click', async () => {
  if (state.camera) {
    stopStream(state.camera);
    state.camera = null;
    video.srcObject = null;
    needsRender = true;
    setToggle(cameraButton, false);
    message('Camera is off.');
    return;
  }
  cameraButton.disabled = true;
  try {
    const stream = await media('camera');
    video.srcObject = stream;
    await video.play();
    state.camera = stream;
    needsRender = true;
    setToggle(cameraButton, true);
    message('Camera is on. Move around and become part of the artwork.');
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (state.camera === stream) {
        state.camera = null;
        video.srcObject = null;
        needsRender = true;
        setToggle(cameraButton, false);
        message('Camera disconnected.');
      }
    });
  } catch (error) {
    if (video.srcObject) stopStream(video.srcObject);
    video.srcObject = null;
    message(`Camera could not start: ${error.message}`);
  } finally {
    cameraButton.disabled = false;
  }
});

async function audioContext() {
  if (!state.audio) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio is not supported in this browser.');
    const context = new AudioContextClass();
    const output = context.createGain();
    const recording = context.createMediaStreamDestination();
    output.connect(context.destination);
    output.connect(recording);
    state.audio = { context, output, recording };
  }
  await state.audio.context.resume();
  return state.audio;
}

micButton.addEventListener('click', async () => {
  if (state.microphone) {
    stopStream(state.microphone);
    state.micSource.disconnect();
    state.microphone = null;
    state.micSource = null;
    state.analyser = null;
    setToggle(micButton, false);
    message('Microphone is off.');
    return;
  }
  micButton.disabled = true;
  let stream;
  try {
    const { context } = await audioContext();
    stream = await media('microphone');
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    source.connect(analyser);
    state.microphone = stream;
    state.micSource = source;
    state.analyser = analyser;
    setToggle(micButton, true);
    message('Microphone is listening. Play music, speak, or make some noise.');
    stream.getAudioTracks()[0].addEventListener('ended', () => {
      if (state.microphone === stream) {
        source.disconnect();
        state.microphone = null;
        state.micSource = null;
        state.analyser = null;
        setToggle(micButton, false);
        message('Microphone disconnected.');
      }
    });
  } catch (error) {
    if (stream) stopStream(stream);
    message(`Microphone could not start: ${error.message}`);
  } finally {
    micButton.disabled = false;
  }
});

soundButton.addEventListener('click', async () => {
  soundButton.disabled = true;
  try {
    if (state.sound) {
      const { oscillators, gain } = state.sound;
      const now = state.audio.context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.08);
      oscillators.forEach((oscillator) => oscillator.stop(now + 0.5));
      state.sound = null;
      setToggle(soundButton, false);
      message('Soundscape is off.');
    } else {
      const { context, output } = await audioContext();
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.setTargetAtTime(0.075, context.currentTime, 0.8);
      gain.connect(output);
      const oscillators = [55, 82.41, 110.2, 164.81].map((frequency, index) => {
        const oscillator = context.createOscillator();
        const voice = context.createGain();
        oscillator.type = index === 1 ? 'sine' : 'triangle';
        oscillator.frequency.value = frequency;
        voice.gain.value = index === 0 ? 0.35 : 0.15;
        oscillator.connect(voice).connect(gain);
        oscillator.start();
        return oscillator;
      });
      state.sound = { oscillators, gain };
      setToggle(soundButton, true);
      message('Soundscape is on. Adjust your device volume to taste.');
    }
  } catch (error) {
    message(`Soundscape could not start: ${error.message}`);
  } finally {
    soundButton.disabled = false;
  }
});

sceneButton.addEventListener('click', () => {
  state.scene = (state.scene + 1) % worlds.length;
  needsRender = true;
  sceneLabel.textContent = `0${state.scene + 1} / ${worlds[state.scene]}`;
  message(`World changed to ${worlds[state.scene].toLowerCase()}.`);
});

function togglePause() {
  state.paused = !state.paused;
  needsRender = true;
  updatePause();
  message(state.paused ? 'Motion paused. Press space or resume to continue.' : 'Motion resumed.');
}
pauseButton.addEventListener('click', togglePause);
document.addEventListener('keydown', (event) => {
  if (event.code === 'Space' && !event.repeat && !['BUTTON', 'INPUT'].includes(document.activeElement.tagName) && !document.querySelector('dialog').open) {
    event.preventDefault();
    togglePause();
  }
});

intensity.addEventListener('input', () => {
  state.intensity = Number(intensity.value) / 100;
  needsRender = true;
  intensityValue.textContent = `${intensity.value}%`;
});

fullscreenButton.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (stage.requestFullscreen) await stage.requestFullscreen();
    else throw new Error('Full screen is not available in this browser.');
  } catch (error) {
    message(`Full screen could not start: ${error.message}`);
  }
});

recordButton.addEventListener('click', async () => {
  if (state.recorder?.state === 'recording') {
    state.recorder.stop();
    return;
  }
  if (!canvas.captureStream || !window.MediaRecorder) {
    message('Recording is not supported in this browser. Try a current desktop browser.');
    return;
  }
  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) {
    message('WebM recording is not supported in this browser. Try Chrome or Firefox.');
    return;
  }
  recordButton.disabled = true;
  let stream;
  try {
    const { recording } = await audioContext();
    stream = canvas.captureStream(30);
    recording.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8000000 });
    const chunks = [];
    let failed = false;
    recorder.addEventListener('dataavailable', (event) => { if (event.data.size) chunks.push(event.data); });
    recorder.addEventListener('error', (event) => {
      failed = true;
      message(`Recording failed: ${event.error?.message || 'Unknown recording error.'}`);
    });
    recorder.addEventListener('stop', () => {
      stream.getVideoTracks().forEach((track) => track.stop());
      state.recorder = null;
      recordButton.querySelector('span:nth-child(2)').textContent = 'RECORD A CLIP';
      recordingBadge.hidden = true;
      if (failed || !chunks.length) {
        if (!failed) message('No video was captured. Try recording again.');
        return;
      }
      const url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `otherself-${Date.now()}.webm`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      message('Your clip has been downloaded. Share it somewhere interesting.');
    });
    recorder.start();
    state.recorder = recorder;
    recordButton.querySelector('span:nth-child(2)').textContent = 'STOP & SAVE';
    recordingBadge.hidden = false;
    message('Recording artwork and generated soundscape. Press stop to save your clip.');
  } catch (error) {
    if (stream) stream.getVideoTracks().forEach((track) => track.stop());
    message(`Recording could not start: ${error.message}`);
  } finally {
    recordButton.disabled = false;
  }
});

const dialog = document.querySelector('#info-panel');
document.querySelector('#info-toggle').addEventListener('click', () => {
  dialog.showModal();
  document.querySelector('#info-toggle').setAttribute('aria-expanded', 'true');
});
dialog.addEventListener('close', () => document.querySelector('#info-toggle').setAttribute('aria-expanded', 'false'));

window.addEventListener('pagehide', () => {
  if (state.camera) stopStream(state.camera);
  if (state.microphone) stopStream(state.microphone);
  if (state.recorder?.state === 'recording') state.recorder.stop();
  if (state.audio) state.audio.context.close();
});
