const preview = document.querySelector("#preview");
const placeholder = document.querySelector("#videoPlaceholder");
const cameraSelect = document.querySelector("#cameraSelect");
const microphoneSelect = document.querySelector("#microphoneSelect");
const startBtn = document.querySelector("#startBtn");
const stopBtn = document.querySelector("#stopBtn");
const snapshotBtn = document.querySelector("#snapshotBtn");
const recordBtn = document.querySelector("#recordBtn");
const clearTraceBtn = document.querySelector("#clearTraceBtn");
const statusDot = document.querySelector("#statusDot");
const statusTitle = document.querySelector("#statusTitle");
const statusText = document.querySelector("#statusText");
const audioLevel = document.querySelector("#audioLevel");
const audioPercent = document.querySelector("#audioPercent");
const resultBox = document.querySelector("#resultBox");
const snapshotCanvas = document.querySelector("#snapshotCanvas");
const traceList = document.querySelector("#traceList");
const permissionState = document.querySelector("#permissionState");
const kernelState = document.querySelector("#kernelState");
const cpuMetric = document.querySelector("#cpuMetric");
const memoryMetric = document.querySelector("#memoryMetric");
const latencyMetric = document.querySelector("#latencyMetric");
const bufferMetric = document.querySelector("#bufferMetric");

const layers = {
  app: document.querySelector("#layerApp"),
  api: document.querySelector("#layerApi"),
  kernel: document.querySelector("#layerKernel"),
  driver: document.querySelector("#layerDriver"),
  hardware: document.querySelector("#layerHardware"),
};

let mediaStream = null;
let audioContext = null;
let analyser = null;
let animationId = null;
let recorder = null;
let recordedChunks = [];
let metricTimer = null;
let traceStep = 0;
let lastStartTime = 0;
let virtualBuffers = 0;

function setStatus(type, title, text) {
  statusDot.classList.toggle("active", type === "active");
  statusDot.classList.toggle("error", type === "error");
  statusTitle.textContent = title;
  statusText.textContent = text;
}

function activateLayer(layerName) {
  Object.values(layers).forEach((layer) => layer.classList.remove("active"));
  layers[layerName]?.classList.add("active");
}

function addTrace(layerName, syscall, detail) {
  traceStep += 1;
  activateLayer(layerName);

  const item = document.createElement("li");
  item.innerHTML = `<code>${String(traceStep).padStart(2, "0")} ${syscall}</code> - ${detail}`;
  traceList.prepend(item);

  while (traceList.children.length > 18) {
    traceList.lastElementChild.remove();
  }
}

function setPermission(userPermission, kernelMode) {
  permissionState.textContent = userPermission;
  kernelState.textContent = kernelMode;
}

async function listDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    setStatus("error", "API indisponivel", "Este navegador nao suporta lista de dispositivos.");
    return;
  }

  const devices = await navigator.mediaDevices.enumerateDevices();
  const cameras = devices.filter((device) => device.kind === "videoinput");
  const microphones = devices.filter((device) => device.kind === "audioinput");

  fillSelect(cameraSelect, cameras, "Camara");
  fillSelect(microphoneSelect, microphones, "Microfone");
}

function fillSelect(select, devices, fallbackName) {
  const currentValue = select.value;
  select.innerHTML = `<option value="">${fallbackName} padrao</option>`;

  devices.forEach((device, index) => {
    const option = document.createElement("option");
    option.value = device.deviceId;
    option.textContent = device.label || `${fallbackName} ${index + 1}`;
    select.appendChild(option);
  });

  if ([...select.options].some((option) => option.value === currentValue)) {
    select.value = currentValue;
  }
}

async function startMedia() {
  stopMedia({ silent: true });

  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("error", "Nao suportado", "Este navegador nao permite acesso a camara e audio.");
    addTrace("api", "open('/dev/media')", "API mediaDevices indisponivel no ambiente atual.");
    return;
  }

  const constraints = {
    video: cameraSelect.value ? { deviceId: { exact: cameraSelect.value } } : true,
    audio: microphoneSelect.value ? { deviceId: { exact: microphoneSelect.value } } : true,
  };

  try {
    lastStartTime = performance.now();
    setPermission("a pedir", "validacao");
    setStatus("idle", "Pedido enviado", "A API virtual esta a solicitar permissao ao SO.");
    addTrace("app", "open('/dev/camera0')", "Aplicacao pede acesso ao dispositivo virtual de camara.");
    addTrace("api", "ioctl(GET_CAPABILITIES)", "Middleware traduz a intencao para capacidades de media.");
    addTrace("kernel", "check_permission(uid)", "Kernel verifica politica de acesso e separacao user/kernel space.");

    mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
    preview.srcObject = mediaStream;
    placeholder.classList.add("hidden");

    const latency = Math.round(performance.now() - lastStartTime);
    latencyMetric.textContent = `${latency} ms`;
    setPermission("concedida", "ativo");
    startBtn.disabled = true;
    stopBtn.disabled = false;
    snapshotBtn.disabled = false;
    recordBtn.disabled = false;

    addTrace("driver", "mmap(buffer_ring)", "Driver cria buffers partilhados para frames de video e amostras de audio.");
    addTrace("hardware", "read(sensor, mic)", "Sensor CMOS e microfone passam dados para a pilha de I/O.");
    setStatus("active", "Camara e audio ativos", "Fluxo mediado pelo navegador/SO e pronto para observacao.");

    await listDevices();
    startAudioMeter(mediaStream);
    startMetrics();
  } catch (error) {
    setPermission("negada", "bloqueado");
    setStatus("error", "Permissao negada ou erro", friendlyError(error));
    addTrace("kernel", "return(EACCES)", friendlyError(error));
  }
}

function stopMedia(options = {}) {
  if (recorder?.state === "recording") {
    recorder.stop();
  }

  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  if (metricTimer) {
    clearInterval(metricTimer);
    metricTimer = null;
  }

  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }

  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
    addTrace("kernel", "close(fd)", "Kernel liberta handles, buffers e tracks dos dispositivos.");
  }

  preview.srcObject = null;
  placeholder.classList.remove("hidden");
  audioLevel.style.width = "0%";
  audioPercent.textContent = "0%";
  virtualBuffers = 0;
  updateMetrics(0);
  setPermission("nao solicitada", "bloqueado");

  startBtn.disabled = false;
  stopBtn.disabled = true;
  snapshotBtn.disabled = true;
  recordBtn.disabled = true;
  recordBtn.textContent = "Gravar";
  recordBtn.classList.remove("recording");

  if (!options.silent) {
    setStatus("idle", "Parado", "Clica em iniciar para ligar novamente.");
    activateLayer("app");
  }
}

function startAudioMeter(stream) {
  audioContext = new AudioContext();
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 256;

  const source = audioContext.createMediaStreamSource(stream);
  source.connect(analyser);

  const data = new Uint8Array(analyser.frequencyBinCount);

  function updateMeter() {
    analyser.getByteFrequencyData(data);
    const average = data.reduce((sum, value) => sum + value, 0) / data.length;
    const percent = Math.min(100, Math.round((average / 128) * 100));

    virtualBuffers = Math.max(1, Math.round(percent / 12));
    audioLevel.style.width = `${percent}%`;
    audioPercent.textContent = `${percent}%`;
    updateMetrics(percent);
    animationId = requestAnimationFrame(updateMeter);
  }

  updateMeter();
}

function startMetrics() {
  metricTimer = setInterval(() => {
    if (!mediaStream) {
      return;
    }

    const audioPercentValue = Number.parseInt(audioPercent.textContent, 10) || 0;
    updateMetrics(audioPercentValue);
  }, 700);
}

function updateMetrics(audioPercentValue) {
  if (!mediaStream) {
    cpuMetric.textContent = "0%";
    memoryMetric.textContent = "0 MB";
    bufferMetric.textContent = "0";
    return;
  }

  const videoTracks = mediaStream.getVideoTracks().length;
  const audioTracks = mediaStream.getAudioTracks().length;
  const cpu = Math.min(88, 18 + videoTracks * 18 + audioTracks * 10 + Math.round(audioPercentValue / 4));
  const memory = 42 + videoTracks * 36 + audioTracks * 18 + virtualBuffers * 2;

  cpuMetric.textContent = `${cpu}%`;
  memoryMetric.textContent = `${memory} MB`;
  bufferMetric.textContent = `${virtualBuffers}`;
}

function takeSnapshot() {
  if (!mediaStream || !preview.videoWidth) {
    return;
  }

  addTrace("api", "read(frame_buffer)", "Aplicacao le uma frame copiada do buffer de video.");
  snapshotCanvas.width = preview.videoWidth;
  snapshotCanvas.height = preview.videoHeight;
  const context = snapshotCanvas.getContext("2d");
  context.drawImage(preview, 0, 0, snapshotCanvas.width, snapshotCanvas.height);

  const imageUrl = snapshotCanvas.toDataURL("image/png");
  const fileName = `savrm-snapshot-${Date.now()}.png`;

  resultBox.innerHTML = `
    <strong>Snapshot capturado.</strong>
    <br>
    <a href="${imageUrl}" download="${fileName}">Baixar PNG</a>
    <img src="${imageUrl}" alt="Frame capturada pela camara">
  `;
}

function toggleRecording() {
  if (!mediaStream) {
    return;
  }

  if (recorder?.state === "recording") {
    recorder.stop();
    return;
  }

  recordedChunks = [];
  recorder = new MediaRecorder(mediaStream);

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) {
      recordedChunks.push(event.data);
      addTrace("driver", "write(buffer_chunk)", "Driver entrega um bloco WebM ao processo gravador.");
    }
  });

  recorder.addEventListener("stop", showRecording);
  recorder.start();

  recordBtn.textContent = "Parar gravacao";
  recordBtn.classList.add("recording");
  setStatus("active", "A gravar", "I/O assincrono ativo: buffers sao enviados ao MediaRecorder.");
  addTrace("kernel", "schedule(media_thread)", "Escalonador mantem threads de captura e gravacao em execucao.");
}

function showRecording() {
  const videoBlob = new Blob(recordedChunks, { type: "video/webm" });
  const videoUrl = URL.createObjectURL(videoBlob);
  const fileName = `savrm-gravacao-${Date.now()}.webm`;

  recordBtn.textContent = "Gravar";
  recordBtn.classList.remove("recording");
  setStatus("active", "Camara e audio ativos", "Gravacao pronta para baixar.");
  addTrace("api", "close(record_stream)", "Middleware fecha a stream gravada e expoe o ficheiro ao utilizador.");

  resultBox.innerHTML = `
    <strong>Gravacao criada.</strong>
    <br>
    <a href="${videoUrl}" download="${fileName}">Baixar WebM</a>
    <video controls src="${videoUrl}"></video>
  `;
}

function friendlyError(error) {
  if (error.name === "NotAllowedError") {
    return "O navegador bloqueou a permissao. Autoriza a camara e o microfone para continuar.";
  }

  if (error.name === "NotFoundError") {
    return "Nao encontrei camara ou microfone ligado ao computador.";
  }

  if (error.name === "NotReadableError") {
    return "Outro programa pode estar a usar a camara ou o microfone.";
  }

  return error.message || "Nao foi possivel iniciar os dispositivos.";
}

startBtn.addEventListener("click", startMedia);
stopBtn.addEventListener("click", () => stopMedia());
snapshotBtn.addEventListener("click", takeSnapshot);
recordBtn.addEventListener("click", toggleRecording);
clearTraceBtn.addEventListener("click", () => {
  traceList.innerHTML = "";
  traceStep = 0;
  activateLayer("app");
});
cameraSelect.addEventListener("change", () => {
  if (mediaStream) {
    startMedia();
  }
});
microphoneSelect.addEventListener("change", () => {
  if (mediaStream) {
    startMedia();
  }
});

addTrace("app", "boot(SAVRM)", "Aplicacao carregada em user space.");
listDevices().catch(() => {
  setStatus("idle", "SO em espera", "A lista de dispositivos aparece depois da permissao.");
});
