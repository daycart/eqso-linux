export type Lang = 'es' | 'en';

export type DocSlug =
  | 'acceso-web'
  | 'token-radioenlace'
  | 'calibracion-vox'
  | 'hardware-cableado'
  | 'operacion-sistemas'
  | 'diagnostico-actualizaciones';

export interface DocMeta {
  slug: DocSlug;
  phase: 1 | 2;
  track: 'web' | 'relay';
  number: string;
  readTime: Record<Lang, string>;
  title: Record<Lang, string>;
  shortTitle: Record<Lang, string>;
  summary: Record<Lang, string>;
}

export const ALL_DOCS: DocMeta[] = [
  {
    slug: 'acceso-web',
    phase: 1,
    track: 'web',
    number: '01',
    readTime: { es: '4 min', en: '4 min' },
    title: {
      es: 'Acceso, registro y aprobación en la app web',
      en: 'Web App Registration, Approval & First Steps',
    },
    shortTitle: {
      es: 'Acceso y aprobación web',
      en: 'Web access & approval',
    },
    summary: {
      es: 'Cómo crear tu indicativo, elegir Usuario normal o Radio-enlace (0R-), aprobación desde el panel de administración, permisos de micrófono y uso del PTT.',
      en: 'How to register your callsign, choose Normal user or Radio-link (0R-), admin-panel approval, microphone permissions, and daily PTT operation.',
    },
  },
  {
    slug: 'token-radioenlace',
    phase: 1,
    track: 'relay',
    number: '02',
    readTime: { es: '5 min', en: '5 min' },
    title: {
      es: 'Alta, indicativo 0R-* y token de radioenlace CB',
      en: 'CB Radio-Link 0R-* Callsign & Access Token',
    },
    shortTitle: {
      es: 'Indicativo y token de enlace',
      en: 'Relay callsign & token',
    },
    summary: {
      es: 'Solicitud web como operador Radio-enlace (0R-), obtención del token individual para el nodo autónomo, colocación en CB.json y reglas de seguridad.',
      en: 'Web sign-up as a Radio-link (0R-) operator, obtaining the individual token for the autonomous daemon, placing it in CB.json, and security basics.',
    },
  },
  {
    slug: 'calibracion-vox',
    phase: 1,
    track: 'relay',
    number: '03',
    readTime: { es: '7 min', en: '7 min' },
    title: {
      es: 'Referencia completa de CB.json y calibración de audio / VOX',
      en: 'Full CB.json Reference & Audio / VOX Calibration',
    },
    shortTitle: {
      es: 'CB.json y calibración VOX',
      en: 'CB.json & VOX calibration',
    },
    summary: {
      es: 'Plantillas reales de CB.json para Windows y Linux/Raspberry Pi, método paso a paso leyendo el RMS en vivo y ajuste fino de tiempos de cambio de turno.',
      en: 'Real CB.json templates for Windows and Linux/Raspberry Pi, step-by-step live RMS calibration, and turn-around timing tuning.',
    },
  },
  {
    slug: 'hardware-cableado',
    phase: 2,
    track: 'relay',
    number: '04',
    readTime: { es: '6 min', en: '6 min' },
    title: {
      es: 'Hardware, cableado CB y prueba previa de PTT',
      en: 'Hardware, CB Wiring & Pre-Flight PTT Test',
    },
    shortTitle: {
      es: 'Hardware, cableado y PTT',
      en: 'Hardware, wiring & PTT',
    },
    summary: {
      es: 'Conexión exacta de jacks rosa/verde, divisor TRRS, ajuste físico en la emisora CB27, localización del puerto serie y prueba aislada de audio y PTT.',
      en: 'Exact pink/green jack wiring, TRRS splitters, physical CB27 transceiver setup, locating the serial port, and isolated audio/PTT testing.',
    },
  },
  {
    slug: 'operacion-sistemas',
    phase: 2,
    track: 'relay',
    number: '05',
    readTime: { es: '7 min', en: '7 min' },
    title: {
      es: 'Operación avanzada en Windows, Linux y Raspberry Pi',
      en: 'Deep OS Operations: Windows, Linux & Raspberry Pi',
    },
    shortTitle: {
      es: 'Operación por sistema',
      en: 'OS operations',
    },
    summary: {
      es: 'Tarea Programada, nombres DirectShow y convivencia con eQSO 1.13 en Windows; systemd, reglas udev, brltty/ModemManager y servicio 24/7 en Linux y Raspberry Pi.',
      en: 'Scheduled Tasks, DirectShow names, and eQSO 1.13 coexistence on Windows; systemd, udev rules, brltty/ModemManager, and 24/7 operation on Linux & Pi.',
    },
  },
  {
    slug: 'diagnostico-actualizaciones',
    phase: 2,
    track: 'relay',
    number: '06',
    readTime: { es: '6 min', en: '6 min' },
    title: {
      es: 'Diagnóstico local, lectura de logs y actualizaciones',
      en: 'Local Diagnostics, Reading Logs & Updates',
    },
    shortTitle: {
      es: 'Diagnóstico y actualización',
      en: 'Diagnostics & updates',
    },
    summary: {
      es: 'Uso de la API local en 127.0.0.1:8009, interpretación de logs reales, solución de fallos por síntoma y actualización segura sin perder CB.json.',
      en: 'Using the local control API at 127.0.0.1:8009, reading real logs, symptom-based troubleshooting, and safe updates preserving CB.json.',
    },
  },
];

export const PHASE1_DOCS = ALL_DOCS.filter((d) => d.phase === 1);
export const PHASE2_DOCS = ALL_DOCS.filter((d) => d.phase === 2);

export const CB_JSON_WINDOWS = `{
  "backend": "ffmpeg",
  "callsign": "0R-TUNOMBRE",
  "room": "CB",
  "password": "TU-TOKEN-DE-ACCESO",
  "message": "Radio Enlace CB",
  "server": "asorapa.sytes.net",
  "port": 2172,
  "reconnectMinMs": 3000,
  "reconnectMaxMs": 60000,
  "audio": {
    "captureDevice": "Microphone (Sound Blaster Play! 3)",
    "playbackDevice": "Speakers (Sound Blaster Play! 3)",
    "captureFormat": "dshow",
    "playbackFormat": "ffplay",
    "vox": true,
    "voxThresholdRms": 800,
    "voxSustainRms": 150,
    "voxHangMs": 1800,
    "txGateRms": 50,
    "inputGain": 0.3,
    "outputGain": 1.0,
    "rxHangMs": 1200,
    "postRxSuppressMs": 2500,
    "postTxSuppressMs": 600
  },
  "control": {
    "enabled": true,
    "port": 8009,
    "host": "127.0.0.1"
  },
  "ptt": {
    "device": "COM5",
    "method": "rts",
    "inverted": false
  }
}`;

export const CB_JSON_LINUX = `{
  "callsign": "0R-TUNOMBRE",
  "room": "CB",
  "password": "TU-TOKEN-DE-ACCESO",
  "message": "Radio Enlace CB",
  "server": "asorapa.sytes.net",
  "port": 2172,
  "reconnectMinMs": 3000,
  "reconnectMaxMs": 60000,
  "audio": {
    "captureDevice": "plughw:1,0",
    "playbackDevice": "plughw:1,0",
    "vox": true,
    "voxThresholdRms": 1500,
    "voxSustainRms": 150,
    "voxHangMs": 1800,
    "txGateRms": 50,
    "inputGain": 0.3,
    "outputGain": 1.0,
    "rxHangMs": 1200,
    "postRxSuppressMs": 6000,
    "postTxSuppressMs": 600
  },
  "control": {
    "enabled": true,
    "port": 8009,
    "host": "127.0.0.1"
  },
  "ptt": {
    "device": "/dev/eqso-ptt",
    "method": "rts",
    "inverted": false
  }
}`;

export const CB_JSON_WINDOWS_EN = CB_JSON_WINDOWS
  .replace('0R-TUNOMBRE', '0R-YOURCALL')
  .replace('TU-TOKEN-DE-ACCESO', 'YOUR-ACCESS-TOKEN')
  .replace('Radio Enlace CB', 'CB27 Radio Link');

export const CB_JSON_LINUX_EN = CB_JSON_LINUX
  .replace('0R-TUNOMBRE', '0R-YOURCALL')
  .replace('TU-TOKEN-DE-ACCESO', 'YOUR-ACCESS-TOKEN')
  .replace('Radio Enlace CB', 'CB27 Radio Link');
