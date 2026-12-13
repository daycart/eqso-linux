import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import {
  Radio, Globe, Github, ArrowRight, Copy, Check, Monitor, Terminal, Cpu, Mic,
  Speaker, Cable, Usb, KeyRound, Server, Wifi, Wrench, AlertTriangle, Users, Hash,
  Smartphone, ShieldCheck, Activity, Gauge, Menu, X, BookOpen, ExternalLink,
} from 'lucide-react';

type Lang = 'es' | 'en';
const APP = 'https://app.eqsoweb.com';
const REPO = 'https://github.com/daycart/eqso-linux';
const HW_LINKS: Partial<Record<number, { name: string; store: string; url: string; tagEs: string; tagEn: string }>> = {
  0: {
    name: 'President Teddy II+ ASC',
    store: 'LocuraDigital',
    url: 'https://www.locuradigital.com/emisoras_c_b_27_mhz/president/tedd-ii-asc-president-emisora-cb-27-mhz.htm',
    tagEs: 'Ejemplo recomendado',
    tagEn: 'Recommended pick',
  },
  1: {
    name: 'Sirio Thunder 27',
    store: 'Ondamania',
    url: 'https://www.ondamania.com/b2c/producto/sirio_thunder27/1/sirio-antena-thunder-27-antena-cb-27-mhz',
    tagEs: 'Ejemplo recomendado',
    tagEn: 'Recommended pick',
  },
  2: {
    name: 'Sound Blaster Play! 3',
    store: 'Astroradio',
    url: 'https://www.astroradio.com/p/tarjeta-de-sonido-sound-blaster-play-3/',
    tagEs: 'Ejemplo recomendado',
    tagEn: 'Recommended pick',
  },
  3: {
    name: 'Sound Card Adapter 3002 USB',
    store: 'Astroradio',
    url: 'https://www.astroradio.com/p/sound_card_adapter_3002_usb/',
    tagEs: 'Ejemplo recomendado',
    tagEn: 'Recommended pick',
  },
};
const IMG = `${import.meta.env.BASE_URL}images/hero-cb-desk.jpg`;
const PS1 = 'irm https://raw.githubusercontent.com/daycart/eqso-linux/main/artifacts/relay-daemon/install/install-relay.ps1 | iex';
const SH = 'curl -fsSL https://raw.githubusercontent.com/daycart/eqso-linux/main/artifacts/relay-daemon/install/install-operator.sh | sudo bash';

const T = {
  es: {
    nav: ['Arquitectura', 'Cliente web', 'Hardware', 'Instalación', 'VOX', 'Problemas'],
    launch: 'Entrar en eqsoweb',
    tag: 'Banda Ciudadana · 27 MHz · Enlaces por Internet',
    h1a: 'Tu emisora CB27,', h1b: 'en el aire de todo Internet.',
    lead: 'eqsoweb es una plataforma diseñada específicamente para enlaces de radio CB (Banda Ciudadana, 27 MHz). Conecta transceptores CB físicos a través de Internet con operadores que hablan desde el navegador o el móvil, sin instalar nada.',
    open: 'Abrir aplicación', repo: 'Código fuente',
    stats: [['27 MHz', 'Banda Ciudadana'], ['TCP 2172', 'Enlaces de radio'], ['GSM 06.10', 'Códec de voz'], ['0 instalación', 'Cliente web']],
    archK: '01 — Arquitectura', archT: 'Del altavoz de tu CB al navegador de otro operador',
    archP: 'Cada nodo de radioenlace (0R-*) ejecuta el Relay Daemon junto a un transceptor CB27. El servidor eqsoweb une nodos y clientes web en salas compartidas: HTTPS para el cliente web, TCP 2172 para los relés de radio.',
    arch: [
      ['Emisora CB27', 'Transceptor físico en 27 MHz con tarjeta de sonido USB y cable PTT serie.'],
      ['Relay Daemon 0R-*', 'VOX automático (radio a Internet) y PTT por RTS/DTR (Internet a radio). Voz codificada en GSM 06.10.'],
      ['Servidor eqsoweb', 'Salas, usuarios y nodos. TCP 2172 para relés, HTTPS para navegadores.'],
      ['Cliente web / móvil', 'Operadores que hablan con Push-to-Talk desde cualquier navegador.'],
    ],
    webK: '02 — Cliente web', webT: 'Pulsa y habla. Desde cualquier pantalla.',
    web: [
      ['Salas', 'Entra en #CB, #GENERAL o #PRUEBAS. Cada sala reúne a sus operadores y nodos.'],
      ['Usuarios y nodos 0R-*', 'Ves quién está conectado y qué emisoras CB físicas están enlazadas.'],
      ['Push-to-Talk', 'Mantén pulsado el botón o la barra espaciadora para transmitir.'],
      ['Adaptado al móvil', 'Diseño pensado para el teléfono: mismo PTT, mismas salas.'],
      ['Protección anti-flood', 'Limita pulsaciones abusivas de PTT para mantener la sala limpia.'],
    ],
    hwK: '03 — Hardware', hwT: 'Lo que necesita un nodo de radioenlace CB',
    hw: [
      ['Transceptor CB27', 'Con tomas externas de micro y altavoz (President, Midland, Superstar, estilo Kenwood).'],
      ['Antena CB27', 'Antena de base o balconera para 27 MHz con ROE ajustada para cubrir tu zona por RF.'],
      ['Tarjeta de sonido USB', 'Con jacks 3,5 mm separados: MIC (rosa) y auriculares (verde). Sound Blaster Play! 3, CM108, Sabrent, Ugreen.'],
      ['Adaptador USB-serie PTT', 'CH340/CH341/CH343 o CP2102; la línea RTS acciona el PTT.'],
      ['2 cables TRS 3,5 mm', 'Altavoz CB → MIC USB (rosa). Auriculares USB (verde) → micro CB.'],
      ['Indicativo y token', 'Indicativo 0R-TUNOMBRE y token de acceso que te facilita el administrador.'],
    ],
    trrs: 'Atención: las tarjetas con un único jack combo TRRS necesitan un divisor TRRS a 2×TRS.',
    insK: '04 — Instalación', insT: 'Un comando. Tu nodo en marcha.',
    plat: ['Windows 10 / 11', 'Linux / Ubuntu', 'Raspberry Pi'],
    win: {
      s1: 'Abre PowerShell como Administrador y ejecuta:',
      li: ['Instala o localiza Node.js.', 'Instala FFmpeg/FFplay: captura DirectShow y reproducción FFplay/SDL (no wasapi).', 'Instala Python 3.12 para el PTT serie por COM (p. ej. COM5, RTS).', 'Genera C:\\eqso-relay\\CB.json y los scripts de arranque y parada.', 'Crea la tarea programada de Windows «eQSO Relay CB».'],
      s2: 'Tiempos recomendados en CB.json:', s3: 'Comandos útiles:',
      tip: 'Convivencia con eQSO 1.13 clásico: usa otra tarjeta de sonido y no compartas nunca el puerto COM ni el indicativo.',
    },
    lin: {
      s1: 'Ubuntu 20.04 / 22.04 / 24.04 — instalador en una línea:',
      li: ['Instala Node.js, ffmpeg y alsa-utils.', 'Crea el enlace udev /dev/eqso-ptt.', 'Configura el servicio systemd eqso-relay@CB.', 'Configuración en /etc/eqso-relay/CB.json (ALSA plughw:1,0).'],
      s2: 'Identifica tu tarjeta y ajusta niveles:', s3: 'Comandos útiles:',
    },
    rpi: {
      s1: 'Raspberry Pi OS / Debian ARM usa el mismo instalador apt unificado:',
      li: ['Nodo CB autónomo 24/7 de bajo consumo gestionado por systemd.', 'Usa una fuente de alimentación estable: la tarjeta USB y el CH340 consumen.', 'Si el puerto serie aparece ocupado, desactiva brltty y ModemManager.'],
      s2: 'Comprueba los dispositivos USB:', s3: 'Si el puerto está ocupado:',
    },
    voxK: '05 — Audio y VOX', voxT: 'Calibra el VOX leyendo el RMS',
    voxP: 'El log muestra el nivel RMS de entrada. En reposo verás ruido de ~50–300 RMS; con la CB recibiendo, ~5000–20000 RMS. Coloca el umbral entre ambos.',
    idle: 'Ruido en reposo', active: 'CB recibiendo', thr: 'Umbral',
    params: 'Parámetro', desc: 'Función', rec: 'Recomendado',
    pd: {
      voxThresholdRms: 'Nivel RMS que abre el VOX (radio → Internet).',
      voxSustainRms: 'Nivel mínimo para mantener el VOX abierto.',
      voxHangMs: 'Tiempo que el VOX sigue abierto tras el silencio.',
      rxHangMs: 'Retardo antes de soltar el PTT tras recibir de Internet.',
      inputGain: 'Ganancia de la señal capturada de la radio.',
      outputGain: 'Ganancia del audio enviado al micro de la CB.',
      postRxSuppressMs: 'Ignora el VOX tras transmitir a la radio (evita eco).',
      postTxSuppressMs: 'Pausa tras enviar audio a Internet.',
    },
    trK: '06 — Solución de problemas', trT: 'Síntoma, causa, arreglo',
    tr: [
      ['RMS fijo en 6–10', 'El cable está en el jack equivocado. Usa el MIC rosa de la tarjeta USB.'],
      ['Device or resource busy', 'brltty o ModemManager retienen el puerto. Detenlos y desactívalos.'],
      ['COM ocupado en Windows', 'Desconecta el PTT serie en el cliente web; solo un programa puede abrir el COM.'],
      ['El VOX se redispara con el eco', 'Sube postRxSuppressMs.'],
      ['No conecta con el servidor', 'Verifica que el TCP saliente al puerto 2172 no esté bloqueado.'],
    ],
    abK: 'Acerca del proyecto',
    ab: 'eqsoweb es un proyecto de software personal e independiente, desvinculado de cualquier club, desarrollado por un miembro del club ASORAPA. Es de código abierto y está centrado en los enlaces de radio CB27.',
    ctaT: '¿Listo para salir al aire?', ctaP: 'Abre el cliente web ahora o monta tu nodo 0R-* esta tarde.',
    copied: 'Copiado', copy: 'Copiar',
    foot: 'Proyecto independiente de código abierto para enlaces de radio CB27.',
  },
  en: {
    nav: ['Architecture', 'Web client', 'Hardware', 'Install', 'VOX', 'Troubleshoot'],
    launch: 'Launch eqsoweb',
    tag: 'Citizens Band · 27 MHz · Internet radio links',
    h1a: 'Your CB27 station,', h1b: 'on the air across the internet.',
    lead: 'eqsoweb is a platform purpose-built for CB radio links (Citizens Band, 27 MHz). It connects physical CB transceivers over the internet with operators talking from a browser or phone — nothing to install.',
    open: 'Open Web App', repo: 'Source code',
    stats: [['27 MHz', 'Citizens Band'], ['TCP 2172', 'Radio links'], ['GSM 06.10', 'Voice codec'], ['Zero install', 'Web client']],
    archK: '01 — Architecture', archT: 'From your CB speaker to another operator’s browser',
    archP: 'Each radio-link node (0R-*) runs the Relay Daemon next to a CB27 transceiver. The eqsoweb server joins nodes and web clients in shared rooms: HTTPS for the web client, TCP 2172 for radio relays.',
    arch: [
      ['CB27 transceiver', 'Physical 27 MHz radio with a USB sound card and serial PTT cable.'],
      ['Relay Daemon 0R-*', 'Automatic VOX (radio to internet) and RTS/DTR PTT (internet to radio). GSM 06.10 voice.'],
      ['eqsoweb server', 'Rooms, users and nodes. TCP 2172 for relays, HTTPS for browsers.'],
      ['Web / mobile client', 'Operators talking with Push-to-Talk from any browser.'],
    ],
    webK: '02 — Web client', webT: 'Press and talk. From any screen.',
    web: [
      ['Rooms', 'Join #CB, #GENERAL or #PRUEBAS. Each room gathers its operators and nodes.'],
      ['Users and 0R-* nodes', 'See who is online and which physical CB stations are linked.'],
      ['Push-to-Talk', 'Hold the button or the Spacebar to transmit.'],
      ['Mobile-ready', 'A layout built for phones: same PTT, same rooms.'],
      ['Flood protection', 'Throttles abusive PTT keying to keep the room clean.'],
    ],
    hwK: '03 — Hardware', hwT: 'What a CB radio-link node needs',
    hw: [
      ['CB27 transceiver', 'With external mic and speaker jacks (President, Midland, Superstar, Kenwood-style).'],
      ['CB27 antenna', 'Base or balcony 27 MHz antenna tuned for low SWR to cover your local area over RF.'],
      ['USB sound card', 'Separate 3.5 mm jacks: MIC (pink) and headphones (green). Sound Blaster Play! 3, CM108, Sabrent, Ugreen.'],
      ['USB-to-serial PTT adapter', 'CH340/CH341/CH343 or CP2102; the RTS line drives PTT.'],
      ['2× 3.5 mm TRS cables', 'CB speaker → USB MIC (pink). USB headphones (green) → CB mic.'],
      ['Callsign and token', 'Callsign 0R-YOURCALL and an access token from the server administrator.'],
    ],
    trrs: 'Heads up: cards with a single TRRS combo jack need a TRRS-to-2×TRS splitter.',
    insK: '04 — Install', insT: 'One command. Your node on the air.',
    plat: ['Windows 10 / 11', 'Linux / Ubuntu', 'Raspberry Pi'],
    win: {
      s1: 'Open PowerShell as Administrator and run:',
      li: ['Installs or locates Node.js.', 'Installs FFmpeg/FFplay: DirectShow capture and FFplay/SDL playback (not wasapi).', 'Installs Python 3.12 for COM serial PTT (e.g. COM5, RTS).', 'Generates C:\\eqso-relay\\CB.json plus start and stop scripts.', 'Creates the Windows Scheduled Task “eQSO Relay CB”.'],
      s2: 'Recommended timing values in CB.json:', s3: 'Useful commands:',
      tip: 'Running alongside classic eQSO 1.13: use a separate sound card and never share the COM port or callsign.',
    },
    lin: {
      s1: 'Ubuntu 20.04 / 22.04 / 24.04 — one-line installer:',
      li: ['Installs Node.js, ffmpeg and alsa-utils.', 'Creates the udev symlink /dev/eqso-ptt.', 'Configures the systemd service eqso-relay@CB.', 'Config lives at /etc/eqso-relay/CB.json (ALSA plughw:1,0).'],
      s2: 'Find your card and set levels:', s3: 'Useful commands:',
    },
    rpi: {
      s1: 'Raspberry Pi OS / Debian ARM uses the same unified apt installer:',
      li: ['Autonomous 24/7 low-power CB node managed by systemd.', 'Use a stable power supply: the USB card and CH340 draw current.', 'If the serial port reports busy, disable brltty and ModemManager.'],
      s2: 'Check USB devices:', s3: 'If the port is busy:',
    },
    voxK: '05 — Audio & VOX', voxT: 'Calibrate VOX by reading RMS',
    voxP: 'The log prints the input RMS level. At idle you will see ~50–300 RMS of noise; with the CB receiving, ~5000–20000 RMS. Set the threshold between both.',
    idle: 'Idle noise', active: 'CB receiving', thr: 'Threshold',
    params: 'Parameter', desc: 'Purpose', rec: 'Recommended',
    pd: {
      voxThresholdRms: 'RMS level that opens VOX (radio → internet).',
      voxSustainRms: 'Minimum level that keeps VOX open.',
      voxHangMs: 'How long VOX stays open after silence.',
      rxHangMs: 'Delay before releasing PTT after internet audio.',
      inputGain: 'Gain applied to audio captured from the radio.',
      outputGain: 'Gain of audio sent into the CB mic.',
      postRxSuppressMs: 'Ignores VOX after keying the radio (prevents echo).',
      postTxSuppressMs: 'Pause after sending audio to the internet.',
    },
    trK: '06 — Troubleshooting', trT: 'Symptom, cause, fix',
    tr: [
      ['RMS stuck at 6–10', 'Cable is in the wrong jack. Use the pink MIC on the USB card.'],
      ['Device or resource busy', 'brltty or ModemManager hold the port. Stop and disable them.'],
      ['COM busy on Windows', 'Disconnect serial PTT in the web client; only one program can open the COM.'],
      ['VOX re-triggers on echo', 'Raise postRxSuppressMs.'],
      ['Cannot connect to server', 'Verify outbound TCP to port 2172 is not blocked.'],
    ],
    abK: 'About the project',
    ab: 'eqsoweb is an independent personal software project, decoupled from any club, developed by a member of the ASORAPA club. It is open-source and focused on CB27 radio links.',
    ctaT: 'Ready to go on the air?', ctaP: 'Open the web client now or build your 0R-* node this afternoon.',
    copied: 'Copied', copy: 'Copy',
    foot: 'Independent open-source project for CB27 radio links.',
  },
};

const IDS = ['arquitectura', 'cliente', 'hardware', 'instalacion', 'vox', 'problemas'];

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`transition-all duration-700 ease-out ${on ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'} ${className}`}>{children}</div>;
}

function Code({ code, label, t, id }: { code: string; label?: string; t: typeof T.es; id: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="rounded-lg overflow-hidden border border-[hsl(222_30%_25%)] bg-[hsl(222_47%_10%)] text-[hsl(40_38%_90%)] my-3">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10 text-[11px] font-mono uppercase tracking-wider text-white/50">
        <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-primary" />{label ?? 'shell'}</span>
        <button data-testid={`button-copy-${id}`} onClick={() => { navigator.clipboard.writeText(code); setOk(true); setTimeout(() => setOk(false), 1600); }}
          className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 text-white/80">
          {ok ? <Check className="w-3.5 h-3.5 text-[hsl(152_60%_55%)]" /> : <Copy className="w-3.5 h-3.5" />}{ok ? t.copied : t.copy}
        </button>
      </div>
      <pre className="p-4 text-[13px] font-mono overflow-x-auto leading-relaxed whitespace-pre"><code>{code}</code></pre>
    </div>
  );
}

function Head({ k, title, p }: { k: string; title: string; p?: string }) {
  return (
    <Reveal className="mb-10 max-w-3xl">
      <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary mb-3">{k}</div>
      <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.05]">{title}</h2>
      {p && <p className="mt-4 text-lg text-muted-foreground leading-relaxed">{p}</p>}
    </Reveal>
  );
}

function Meter({ n = 14 }: { n?: number }) {
  return (
    <div className="flex items-end gap-[3px] h-10">
      {Array.from({ length: n }).map((_, i) => (
        <span key={i} className="meter-bar w-[5px] rounded-sm" style={{ height: `${30 + i * 5}%`, animationDelay: `${(i * 83) % 900}ms`, background: i > n * 0.75 ? 'hsl(4 74% 52%)' : i > n * 0.5 ? 'hsl(45 90% 55%)' : 'hsl(152 60% 45%)' }} />
      ))}
    </div>
  );
}

export default function Home() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('eqsoweb-lang') === 'en' ? 'en' : 'es'));
  const [plat, setPlat] = useState(0);
  const [menu, setMenu] = useState(false);
  const t = T[lang];
  const call = lang === 'es' ? '0R-TUNOMBRE' : '0R-YOURCALL';
  const tok = lang === 'es' ? 'TU-TOKEN-DE-ACCESO' : 'YOUR-ACCESS-TOKEN';
  useEffect(() => { localStorage.setItem('eqsoweb-lang', lang); document.documentElement.lang = lang; }, [lang]);

  const json = `{
  "callsign": "${call}",
  "room": "CB",
  "password": "${tok}",
  "server": "app.eqsoweb.com",
  "port": 2172,
  "audio": {
    "vox": true,
    "voxThresholdRms": 800,
    "voxSustainRms": 150,
    "voxHangMs": 1800,
    "rxHangMs": 1200,
    "postRxSuppressMs": 2500,
    "postTxSuppressMs": 600
  }
}`;
  const archIcons = [Radio, Cpu, Server, Smartphone];
  const webIcons = [Hash, Users, Mic, Smartphone, ShieldCheck];
  const hwIcons = [Radio, Wifi, Speaker, Usb, Cable, KeyRound];
  const platIcons = [Monitor, Terminal, Cpu];
  const params: [string, string][] = [['voxThresholdRms', '800'], ['voxSustainRms', '150'], ['voxHangMs', '1800'], ['rxHangMs', '1200'], ['inputGain', '1.0'], ['outputGain', '1.0'], ['postRxSuppressMs', '2500'], ['postTxSuppressMs', '600']];

  const LangSw = () => (
    <div className="flex rounded-md border border-white/20 p-0.5 font-mono text-xs">
      {(['es', 'en'] as Lang[]).map((l) => (
        <button key={l} data-testid={`button-lang-${l}`} onClick={() => setLang(l)}
          className={`px-2.5 py-1 rounded transition-colors ${lang === l ? 'bg-primary text-primary-foreground font-semibold' : 'text-white/70 hover:text-white'}`}>{l.toUpperCase()}</button>
      ))}
    </div>
  );

  return (
    <div className="min-h-[100dvh]">
      {/* NAV */}
      <header className="sticky top-0 z-50 bg-[hsl(222_47%_11%/0.94)] backdrop-blur text-[hsl(40_38%_93%)] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center gap-6">
          <a href="#top" className="flex items-center gap-2.5 font-extrabold text-lg" data-testid="link-home">
            <span className="grid place-items-center w-8 h-8 rounded bg-primary text-primary-foreground"><Radio className="w-4.5 h-4.5" /></span>
            eqsoweb<span className="led w-1.5 h-1.5 rounded-full bg-[hsl(152_60%_50%)]" />
          </a>
          <nav className="hidden lg:flex items-center gap-5 text-sm text-white/70 ml-4">
            {t.nav.map((n, i) => <a key={n} href={`#${IDS[i]}`} className="hover:text-primary transition-colors" data-testid={`link-nav-${IDS[i]}`}>{n}</a>)}
            <Link href="/docs" className="inline-flex items-center gap-1.5 text-primary font-semibold hover:brightness-110 transition-colors" data-testid="link-nav-docs">
              <BookOpen className="w-3.5 h-3.5" />
              {lang === 'es' ? 'Documentación' : 'Docs'}
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <LangSw />
            <a href={APP} target="_blank" rel="noreferrer" data-testid="button-launch-nav" className="hidden sm:flex items-center gap-1.5 bg-primary text-primary-foreground font-semibold text-sm px-3.5 py-2 rounded-md hover:brightness-110">{t.launch}<ArrowRight className="w-4 h-4" /></a>
            <button className="lg:hidden p-2" onClick={() => setMenu(!menu)} data-testid="button-menu" aria-label="menu">{menu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}</button>
          </div>
        </div>
        {menu && (
          <nav className="lg:hidden border-t border-white/10 px-5 py-3 grid gap-2 text-sm">
            {t.nav.map((n, i) => <a key={n} href={`#${IDS[i]}`} onClick={() => setMenu(false)} className="py-1.5 text-white/80">{n}</a>)}
            <Link href="/docs" onClick={() => setMenu(false)} className="py-1.5 text-primary font-semibold inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4" />
              {lang === 'es' ? 'Documentación detallada' : 'Detailed docs'}
            </Link>
            <a href={APP} target="_blank" rel="noreferrer" className="py-1.5 text-primary font-semibold">{t.launch}</a>
          </nav>
        )}
      </header>

      {/* HERO */}
      <section id="top" className="relative bg-[hsl(222_47%_11%)] text-[hsl(40_38%_93%)] overflow-hidden">
        <img src={IMG} alt="" className="absolute inset-0 w-full h-full object-cover opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[hsl(222_47%_9%)] via-[hsl(222_47%_9%/0.85)] to-transparent" />
        <div className="absolute inset-0 panel-grid opacity-30" />
        <div className="relative max-w-7xl mx-auto px-5 pt-20 pb-16 md:pt-28 md:pb-24">
          <Reveal>
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] border border-primary/50 text-primary rounded px-3 py-1.5">
              <Activity className="w-3.5 h-3.5" />{t.tag}
            </div>
            <h1 className="mt-6 text-5xl md:text-7xl lg:text-8xl font-extrabold tracking-tight leading-[0.95] max-w-5xl">
              {t.h1a}<br /><span className="text-primary">{t.h1b}</span>
            </h1>
            <p className="mt-7 max-w-2xl text-lg md:text-xl text-white/75 leading-relaxed" data-testid="text-hero-lead">{t.lead}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <a href={APP} target="_blank" rel="noreferrer" data-testid="button-launch-hero" className="flex items-center gap-2 bg-primary text-primary-foreground font-bold px-6 py-3.5 rounded-md text-lg hover:brightness-110 transition"><Globe className="w-5 h-5" />{t.open}</a>
              <a href={REPO} target="_blank" rel="noreferrer" data-testid="link-repo-hero" className="flex items-center gap-2 border border-white/25 px-6 py-3.5 rounded-md text-lg hover:bg-white/10 transition"><Github className="w-5 h-5" />{t.repo}</a>
            </div>
          </Reveal>
          {/* Panel strip */}
          <Reveal className="mt-16">
            <div className="grid grid-cols-2 md:grid-cols-[auto_1fr_1fr_1fr_1fr] gap-px bg-white/10 rounded-lg overflow-hidden border border-white/10">
              <div className="hidden md:flex items-center gap-4 bg-[hsl(222_47%_8%)] px-5 py-4">
                <div className="font-mono text-[10px] text-white/40 leading-tight">S<br />METER</div><Meter />
              </div>
              {t.stats.map(([a, b]) => (
                <div key={a} className="bg-[hsl(222_47%_8%/0.9)] px-5 py-4">
                  <div className="font-mono text-xl md:text-2xl font-semibold text-[hsl(45_90%_60%)]">{a}</div>
                  <div className="text-xs uppercase tracking-wider text-white/50 mt-1">{b}</div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ARCH */}
      <section id="arquitectura" className="max-w-7xl mx-auto px-5 py-24 scroll-mt-16">
        <Head k={t.archK} title={t.archT} p={t.archP} />
        <div className="grid md:grid-cols-4 gap-4 relative">
          {t.arch.map(([h, p], i) => {
            const I = archIcons[i];
            return (
              <Reveal key={h} className="relative">
                <div className={`h-full rounded-lg border p-6 ${i === 2 ? 'bg-secondary text-secondary-foreground border-secondary' : 'bg-card'}`}>
                  <div className="flex items-center justify-between mb-6">
                    <I className={`w-7 h-7 ${i === 2 ? 'text-primary' : 'text-accent'}`} />
                    <span className="font-mono text-xs opacity-50">0{i + 1}</span>
                  </div>
                  <h3 className="font-bold text-lg mb-2">{h}</h3>
                  <p className={`text-sm leading-relaxed ${i === 2 ? 'text-white/70' : 'text-muted-foreground'}`}>{p}</p>
                </div>
                {i < 3 && <ArrowRight className="hidden md:block absolute -right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-primary z-10" />}
              </Reveal>
            );
          })}
        </div>
        <Reveal className="mt-6 flex flex-wrap gap-3 font-mono text-xs">
          {['VOX · CB → Internet', 'PTT RTS/DTR · Internet → CB', 'GSM 06.10', 'TCP :2172', 'HTTPS'].map((x) => <span key={x} className="px-3 py-1.5 rounded border bg-muted">{x}</span>)}
        </Reveal>
      </section>

      {/* WEB CLIENT */}
      <section id="cliente" className="bg-muted/60 border-y scroll-mt-16">
        <div className="max-w-7xl mx-auto px-5 py-24 grid lg:grid-cols-[1fr_1.05fr] gap-14 items-center">
          <div>
            <Head k={t.webK} title={t.webT} />
            <div className="space-y-5">
              {t.web.map(([h, p], i) => {
                const I = webIcons[i];
                return (
                  <Reveal key={h} className="flex gap-4">
                    <span className="shrink-0 grid place-items-center w-10 h-10 rounded-md bg-primary/15 text-primary"><I className="w-5 h-5" /></span>
                    <div><h3 className="font-bold">{h}</h3><p className="text-muted-foreground text-sm leading-relaxed">{p}</p></div>
                  </Reveal>
                );
              })}
            </div>
            <Reveal className="mt-7">
              <Link
                href="/docs/acceso-web"
                data-testid="link-deep-acceso-web"
                className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
              >
                <BookOpen className="w-4 h-4" />
                {lang === 'es'
                  ? 'Cómo registrarse, aprobación del administrador y primeros pasos'
                  : 'How to register, admin approval & first steps'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Reveal>
          </div>
          <Reveal>
            <div className="rounded-xl bg-[hsl(222_47%_11%)] text-[hsl(40_38%_93%)] p-5 shadow-2xl shadow-[hsl(222_47%_11%/0.3)] border border-white/10">
              <div className="flex items-center justify-between text-xs font-mono text-white/50 mb-4">
                <span className="flex items-center gap-2"><Wifi className="w-3.5 h-3.5 text-[hsl(152_60%_50%)]" />app.eqsoweb.com</span><span>#CB</span>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-4">
                <div className="space-y-1 text-sm font-mono">
                  {['#CB', '#GENERAL', '#PRUEBAS'].map((r, i) => <div key={r} className={`px-2 py-1.5 rounded ${i === 0 ? 'bg-primary text-primary-foreground' : 'text-white/60'}`}>{r}</div>)}
                </div>
                <div className="space-y-2 text-sm">
                  {[['0R-ALMERIA', true], ['0R-MURCIA', true], ['EA-OPERADOR', false], ['WEB-MOVIL', false]].map(([n, r]) => (
                    <div key={n as string} className="flex items-center justify-between rounded bg-white/5 px-3 py-2">
                      <span className="flex items-center gap-2 font-mono">{r ? <Radio className="w-3.5 h-3.5 text-primary" /> : <Globe className="w-3.5 h-3.5 text-white/50" />}{n as string}</span>
                      {n === '0R-ALMERIA' ? <Meter n={8} /> : <span className="w-2 h-2 rounded-full bg-[hsl(152_60%_50%)]" />}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-6 grid place-items-center">
                <div className="w-28 h-28 rounded-full bg-primary text-primary-foreground grid place-items-center font-extrabold text-xl ring-8 ring-primary/20">PTT</div>
                <div className="mt-3 font-mono text-xs text-white/50">[ SPACE ]</div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* HARDWARE */}
      <section id="hardware" className="max-w-7xl mx-auto px-5 py-24 scroll-mt-16">
        <Head k={t.hwK} title={t.hwT} />
        <div className="grid md:grid-cols-3 gap-4">
          {t.hw.map(([h, p], i) => {
            const I = hwIcons[i];
            const rec = HW_LINKS[i];
            return (
              <Reveal key={h}>
                <div className="h-full flex flex-col rounded-lg border bg-card p-6 hover:border-primary transition-colors">
                  <I className="w-6 h-6 text-primary mb-4" />
                  <h3 className="font-bold mb-1.5">{h}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{p}</p>
                  {i === 2 && <div className="mt-4 flex gap-3 text-xs font-mono"><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[hsl(330_75%_68%)]" />MIC</span><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[hsl(120_50%_45%)]" />OUT</span></div>}
                  {rec && (
                    <a
                      href={rec.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`link-hw-rec-${i}`}
                      className="mt-auto pt-4"
                    >
                      <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/60 hover:bg-primary/10 hover:border-primary/50 px-3 py-2.5 transition-colors">
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-primary">
                            {lang === 'es' ? rec.tagEs : rec.tagEn} · {rec.store}
                          </div>
                          <div className="text-xs font-semibold text-foreground truncate">{rec.name}</div>
                        </div>
                        <ExternalLink className="w-4 h-4 shrink-0 text-primary" />
                      </div>
                    </a>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>
        <Reveal className="mt-5 flex gap-3 items-start rounded-lg border border-[hsl(45_90%_50%)] bg-[hsl(45_90%_55%/0.15)] p-4 text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 text-[hsl(32_90%_40%)]" />{t.trrs}
        </Reveal>
        <Reveal className="mt-6">
          <Link
            href="/docs/hardware-cableado"
            data-testid="link-deep-hardware"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <BookOpen className="w-4 h-4" />
            {lang === 'es'
              ? 'Ver esquema de cableado CB y prueba aislada de audio y PTT'
              : 'View CB wiring map & isolated audio/PTT test'}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </Reveal>
      </section>

      {/* INSTALL */}
      <section id="instalacion" className="bg-[hsl(222_47%_13%)] text-[hsl(40_38%_93%)] scroll-mt-16">
        <div className="max-w-5xl mx-auto px-5 py-24">
          <Reveal className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary mb-3">{t.insK}</div>
              <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">{t.insT}</h2>
            </div>
            <Link
              href="/docs/token-radioenlace"
              data-testid="link-deep-token"
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline shrink-0"
            >
              <KeyRound className="w-4 h-4" />
              {lang === 'es' ? 'Guía de indicativo 0R-* y token en CB.json' : '0R-* callsign & CB.json token guide'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </Reveal>
          <div className="flex flex-wrap gap-2 mb-8 p-1 rounded-lg bg-white/5 border border-white/10 w-fit">
            {t.plat.map((p, i) => {
              const I = platIcons[i];
              return <button key={p} data-testid={`tab-platform-${i}`} onClick={() => setPlat(i)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-semibold transition-colors ${plat === i ? 'bg-primary text-primary-foreground' : 'text-white/70 hover:text-white'}`}><I className="w-4 h-4" />{p}</button>;
            })}
          </div>
          <div key={`${plat}-${lang}`} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
            {plat === 0 && (<>
              <p className="text-white/80">{t.win.s1}</p>
              <Code id="ps1" label="PowerShell (Admin)" code={PS1} t={t} />
              <ul className="my-6 space-y-2">{t.win.li.map((l) => <li key={l} className="flex gap-2 text-white/75"><Check className="w-4 h-4 mt-1 text-primary shrink-0" />{l}</li>)}</ul>
              <p className="text-white/80">{t.win.s2}</p>
              <Code id="win-json" label="C:\eqso-relay\CB.json" code={json} t={t} />
              <p className="text-white/80 mt-6">{t.win.s3}</p>
              <Code id="win-cmd" label="PowerShell" code={'Get-Content C:\\eqso-relay\\relay-CB.log -Wait -Tail 20\ncurl http://127.0.0.1:8009/status'} t={t} />
              <div className="mt-6 flex gap-3 rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm"><Wrench className="w-5 h-5 text-primary shrink-0" />{t.win.tip}</div>
            </>)}
            {plat === 1 && (<>
              <p className="text-white/80">{t.lin.s1}</p>
              <Code id="sh" label="bash" code={SH} t={t} />
              <ul className="my-6 space-y-2">{t.lin.li.map((l) => <li key={l} className="flex gap-2 text-white/75"><Check className="w-4 h-4 mt-1 text-primary shrink-0" />{l}</li>)}</ul>
              <p className="text-white/80">{t.lin.s2}</p>
              <Code id="alsa" label="ALSA" code={'arecord -l\naplay -l\nalsamixer -c 1\n# "audioDevice": "plughw:1,0"'} t={t} />
              <Code id="lin-json" label="/etc/eqso-relay/CB.json" code={json} t={t} />
              <p className="text-white/80 mt-6">{t.lin.s3}</p>
              <Code id="lin-cmd" label="bash" code={'sudo systemctl status eqso-relay@CB\nsudo journalctl -u eqso-relay@CB -f\ncurl http://127.0.0.1:8009/status'} t={t} />
            </>)}
            {plat === 2 && (<>
              <p className="text-white/80">{t.rpi.s1}</p>
              <Code id="rpi-sh" label="bash" code={SH} t={t} />
              <ul className="my-6 space-y-2">{t.rpi.li.map((l) => <li key={l} className="flex gap-2 text-white/75"><Check className="w-4 h-4 mt-1 text-primary shrink-0" />{l}</li>)}</ul>
              <p className="text-white/80">{t.rpi.s2}</p>
              <Code id="rpi-usb" label="bash" code={'lsusb\naplay -l\nls /dev/ttyACM* /dev/ttyUSB*'} t={t} />
              <p className="text-white/80 mt-6">{t.rpi.s3}</p>
              <Code id="rpi-busy" label="bash" code={'sudo systemctl stop brltty ModemManager\nsudo systemctl disable brltty ModemManager\nsudo systemctl restart eqso-relay@CB'} t={t} />
            </>)}
          </div>
        </div>
      </section>

      {/* VOX */}
      <section id="vox" className="max-w-7xl mx-auto px-5 py-24 scroll-mt-16">
        <Head k={t.voxK} title={t.voxT} p={t.voxP} />
        <Reveal className="rounded-lg border bg-card p-6 mb-8">
          <div className="flex items-center gap-2 mb-4 font-mono text-xs text-muted-foreground"><Gauge className="w-4 h-4" />RMS</div>
          <div className="relative h-10 rounded bg-muted overflow-hidden">
            <div className="absolute inset-y-0 left-0 w-[12%] bg-[hsl(152_60%_45%/0.5)]" />
            <div className="absolute inset-y-0 left-[40%] right-0 bg-primary/40" />
            <div className="absolute inset-y-0 left-[22%] w-1 bg-destructive" />
          </div>
          <div className="relative h-12 mt-2 font-mono text-xs">
            <span className="absolute left-0">50–300 · {t.idle}</span>
            <span className="absolute left-[22%] -translate-x-1/2 text-destructive font-semibold top-5 md:top-0">800 · {t.thr}</span>
            <span className="absolute right-0">5000–20000 · {t.active}</span>
          </div>
        </Reveal>
        <Reveal className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-secondary-foreground"><tr><th className="text-left p-3">{t.params}</th><th className="text-left p-3">{t.desc}</th><th className="text-right p-3">{t.rec}</th></tr></thead>
            <tbody>{params.map(([k, v]) => (
              <tr key={k} className="border-t bg-card even:bg-muted/40"><td className="p-3 font-mono text-primary font-semibold">{k}</td><td className="p-3 text-muted-foreground">{t.pd[k as keyof typeof t.pd]}</td><td className="p-3 text-right font-mono">{v}</td></tr>
            ))}</tbody>
          </table>
        </Reveal>
        <Reveal className="mt-6">
          <Link
            href="/docs/calibracion-vox"
            data-testid="link-deep-vox"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <BookOpen className="w-4 h-4" />
            {lang === 'es'
              ? 'Ver referencia completa de CB.json y calibración paso a paso'
              : 'View full CB.json reference & step-by-step calibration'}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </Reveal>
      </section>

      {/* TROUBLE */}
      <section id="problemas" className="bg-muted/60 border-y scroll-mt-16">
        <div className="max-w-7xl mx-auto px-5 py-24">
          <Head k={t.trK} title={t.trT} />
          <div className="grid md:grid-cols-2 gap-4">
            {t.tr.map(([s, f], i) => (
              <Reveal key={s}>
                <div className="h-full rounded-lg border bg-card p-5 flex gap-4" data-testid={`card-trouble-${i}`}>
                  <span className="font-mono text-xs text-primary pt-1">E{i + 1}</span>
                  <div><div className="font-mono font-semibold mb-1.5">{s}</div><p className="text-sm text-muted-foreground">{f}</p></div>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-6 flex flex-wrap gap-6">
            <Link
              href="/docs/diagnostico-actualizaciones"
              data-testid="link-deep-diagnostico"
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              <BookOpen className="w-4 h-4" />
              {lang === 'es'
                ? 'Guía de diagnóstico local (127.0.0.1:8009) y actualizaciones'
                : 'Local diagnostics (127.0.0.1:8009) & update guide'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/docs/operacion-sistemas"
              data-testid="link-deep-operacion"
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              <BookOpen className="w-4 h-4" />
              {lang === 'es'
                ? 'Operación avanzada en Windows, Linux y Raspberry Pi'
                : 'Deep OS operations: Windows, Linux & Raspberry Pi'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* CTA + ABOUT */}
      <section className="max-w-7xl mx-auto px-5 py-24">
        <Reveal className="rounded-2xl bg-primary text-primary-foreground p-10 md:p-14 flex flex-col md:flex-row md:items-center gap-8 justify-between">
          <div><h2 className="text-3xl md:text-5xl font-extrabold tracking-tight">{t.ctaT}</h2><p className="mt-3 text-lg opacity-80">{t.ctaP}</p></div>
          <div className="flex flex-wrap gap-3">
            <a href={APP} target="_blank" rel="noreferrer" data-testid="button-launch-cta" className="flex items-center gap-2 bg-secondary text-secondary-foreground font-bold px-6 py-3.5 rounded-md">{t.launch}<ArrowRight className="w-5 h-5" /></a>
            <a href={REPO} target="_blank" rel="noreferrer" data-testid="link-repo-cta" className="flex items-center gap-2 border-2 border-secondary px-6 py-3.5 rounded-md font-semibold"><Github className="w-5 h-5" />GitHub</a>
          </div>
        </Reveal>
        <Reveal className="mt-16 max-w-2xl">
          <div className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground mb-2">{t.abK}</div>
          <p className="text-muted-foreground leading-relaxed" data-testid="text-about">{t.ab}</p>
        </Reveal>
      </section>

      <footer className="bg-[hsl(222_47%_11%)] text-white/60 text-sm">
        <div className="max-w-7xl mx-auto px-5 py-8 flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="flex items-center gap-2"><Radio className="w-4 h-4 text-primary" /><span className="text-white font-bold">eqsoweb</span> · eqsoweb.com · {t.foot}</div>
          <div className="flex items-center gap-4"><Link href="/docs" className="hover:text-primary">{lang === 'es' ? 'Documentación' : 'Docs'}</Link><a href={APP} target="_blank" rel="noreferrer" className="hover:text-primary">app.eqsoweb.com</a><a href={REPO} target="_blank" rel="noreferrer" className="hover:text-primary">GitHub</a><LangSw /></div>
        </div>
      </footer>
    </div>
  );
}
