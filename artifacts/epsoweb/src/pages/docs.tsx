import { useEffect, useState } from 'react';
import { Link, useRoute } from 'wouter';
import {
  Radio, ArrowLeft, ArrowRight, BookOpen, Globe, KeyRound, Sliders,
  Check, Copy, ShieldAlert, Mic, Smartphone, Monitor, Terminal,
  Clock, AlertTriangle, CheckCircle2, Lock, Volume2, Layers, Menu, X,
} from 'lucide-react';
import {
  ALL_DOCS,
  PHASE1_DOCS,
  PHASE2_DOCS,
  CB_JSON_WINDOWS,
  CB_JSON_LINUX,
  CB_JSON_WINDOWS_EN,
  CB_JSON_LINUX_EN,
  type DocSlug,
  type Lang,
} from '@/data/docs-phase1';
import {
  GuideHardwareCableado,
  GuideOperacionSistemas,
  GuideDiagnosticoActualizaciones,
} from '@/components/docs-phase2-guides';

const APP = 'https://asorapa.sytes.net';
const REPO = 'https://github.com/daycart/eqso-linux';

function CodeBlock({ label, code, lang }: { label: string; code: string; lang: Lang }) {
  const [ok, setOk] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(code);
    setOk(true);
    setTimeout(() => setOk(false), 1600);
  };
  return (
    <div className="rounded-lg border border-white/15 bg-[hsl(222_47%_9%)] text-[hsl(40_38%_93%)] overflow-hidden my-4">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-xs font-mono text-white/60">
        <span>{label}</span>
        <button
          onClick={copy}
          className="flex items-center gap-1.5 text-white/80 hover:text-primary transition-colors"
        >
          {ok ? <Check className="w-3.5 h-3.5 text-[hsl(152_60%_50%)]" /> : <Copy className="w-3.5 h-3.5" />}
          {ok ? (lang === 'es' ? 'Copiado' : 'Copied') : (lang === 'es' ? 'Copiar' : 'Copy')}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs md:text-sm font-mono leading-relaxed text-[hsl(40_38%_92%)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Callout({
  tone = 'amber',
  title,
  children,
}: {
  tone?: 'amber' | 'danger' | 'info';
  title: string;
  children: React.ReactNode;
}) {
  const styles =
    tone === 'danger'
      ? 'border-destructive/40 bg-destructive/10 text-foreground'
      : tone === 'info'
        ? 'border-accent/40 bg-accent/10 text-foreground'
        : 'border-[hsl(45_90%_50%)] bg-[hsl(45_90%_55%/0.15)] text-foreground';
  const Icon = tone === 'danger' ? ShieldAlert : tone === 'info' ? CheckCircle2 : AlertTriangle;
  const iconColor =
    tone === 'danger'
      ? 'text-destructive'
      : tone === 'info'
        ? 'text-accent'
        : 'text-[hsl(32_90%_40%)]';
  return (
    <div className={`my-5 flex gap-3 items-start rounded-lg border p-4 text-sm leading-relaxed ${styles}`}>
      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
      <div>
        <div className="font-bold mb-1">{title}</div>
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

function GuideAccesoWeb({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '1. Cómo solicitar tu cuenta' : '1. How to request your account'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          {es
            ? 'El cliente web funciona directamente en el navegador del ordenador o del móvil, sin instalar programas. Para entrar por primera vez necesitas crear un usuario con tu indicativo y esperar a que el administrador active la cuenta.'
            : 'The web client runs directly in your desktop or mobile browser with nothing to install. To join for the first time, create an account with your callsign and wait for the administrator to activate it.'}
        </p>
        <ol className="space-y-3">
          {(es
            ? [
                ['Abre la aplicación web', 'Entra en asorapa.sytes.net desde Chrome, Edge, Firefox o Safari.'],
                ['Pulsa la pestaña «Registrarse»', 'Junto a «Iniciar sesión» verás el formulario de solicitud de acceso.'],
                ['Introduce tu indicativo y contraseña', 'El indicativo admite hasta 20 caracteres y se guarda en mayúsculas (indicativos CB como 30RC1184 o de radioaficionado). Introduce y confirma tu contraseña (mínimo 4 caracteres).'],
                ['Elige el tipo de usuario', 'Marca «Usuario normal» si solo vas a entrar a las salas desde el navegador o el móvil, o «Radio-enlace (0R-)» si solicitas acceso como operador de radioenlace (añade el prefijo 0R- automáticamente).'],
                ['Pulsa «Solicitar acceso»', 'El formulario indica que el acceso queda pendiente hasta que el administrador apruebe tu registro desde el panel de administración.'],
              ]
            : [
                ['Open the web application', 'Go to asorapa.sytes.net from Chrome, Edge, Firefox, or Safari.'],
                ['Switch to the Register tab', 'Next to Sign In you will see the access request form.'],
                ['Enter your callsign and password', 'Callsigns allow up to 20 characters and are stored in uppercase (CB callsigns such as 30RC1184 or amateur callsigns). Enter and confirm your password (at least 4 characters).'],
                ['Choose the user type', 'Select "Normal user" to talk in rooms from a browser or phone, or "Radio-link (0R-)" to request relay-operator access (adds the 0R- prefix automatically).'],
                ['Click "Request access"', 'The form confirms that access remains pending until the administrator approves your registration from the admin panel.'],
              ]
          ).map(([h, p], i) => (
            <li key={h} className="flex gap-3.5 rounded-lg border bg-card p-4">
              <span className="shrink-0 grid place-items-center w-7 h-7 rounded font-mono text-xs font-bold bg-primary text-primary-foreground">
                0{i + 1}
              </span>
              <div>
                <div className="font-bold">{h}</div>
                <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{p}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '2. Aprobación por el administrador' : '2. Administrator approval'}
        </h2>
        <p className="text-muted-foreground leading-relaxed">
          {es
            ? 'Para mantener las salas CB libres de accesos anónimos y evitar interferencias sobre las emisoras físicas enlazadas, las cuentas nuevas no se activan automáticamente. El administrador revisa y aprueba o rechaza cada solicitud desde el panel de administración de la propia aplicación.'
            : 'To keep CB rooms free of anonymous access and prevent interference on linked physical transceivers, new accounts are not activated automatically. The administrator reviews and approves or rejects each request from the app’s admin panel.'}
        </p>
        <Callout
          tone="amber"
          title={es ? '¿Qué pasa si intento entrar antes de ser aprobado?' : 'What happens if I sign in before approval?'}
        >
          {es
            ? 'El servidor te avisará de que tu cuenta sigue pendiente de aprobación. No hace falta registrarse de nuevo: en cuanto el administrador la apruebe, podrás iniciar sesión con el mismo indicativo y contraseña.'
            : 'The server will let you know your account is still pending approval. You do not need to register again: as soon as the administrator approves it, you can sign in with the same callsign and password.'}
        </Callout>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '3. Permiso de micrófono en móvil y ordenador' : '3. Microphone permissions on mobile & desktop'}
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 font-bold mb-2">
              <Monitor className="w-4 h-4 text-primary" />
              {es ? 'Ordenador (Chrome / Edge / Firefox)' : 'Desktop (Chrome / Edge / Firefox)'}
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'La primera vez que pulses PTT el navegador pedirá permiso para usar el micrófono. Si lo rechazaste por error, pulsa el icono de candado o ajustes junto a la barra de dirección, permite el micrófono y recarga la página.'
                : 'The first time you press PTT, the browser will ask for microphone access. If you denied it by mistake, click the lock or site-settings icon next to the address bar, allow the microphone, and reload the page.'}
            </p>
          </div>
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 font-bold mb-2">
              <Smartphone className="w-4 h-4 text-primary" />
              {es ? 'Móvil (Android / iOS)' : 'Mobile (Android / iOS)'}
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'Accede siempre por HTTPS para que el navegador habilite el micrófono. Si no escuchas audio al entrar, toca una vez en la pantalla o cambia de sala para desbloquear la reproducción automática del navegador móvil.'
                : 'Always connect over HTTPS so the browser enables microphone capture. If you hear no audio right after joining, tap once on the screen or switch rooms to unlock mobile autoplay.'}
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '4. Uso diario de salas y Push-to-Talk (PTT)' : '4. Daily room & Push-to-Talk (PTT) operation'}
        </h2>
        <ul className="space-y-2.5 text-sm text-muted-foreground">
          {(es
            ? [
                ['Salas disponibles:', 'cambia entre #CB, #GENERAL o #PRUEBAS desde la barra lateral (en móvil, desde el selector superior).'],
                ['Identificar nodos CB:', 'los indicativos que empiezan por 0R- son radioenlaces físicos conectados a una emisora CB27 real. Cuando hablas en esa sala, tu voz sale al aire por RF.'],
                ['Transmitir (PTT):', 'mantén pulsado el botón central PTT o la barra espaciadora. Suelta cuando termines de hablar y deja una pausa breve de 1–2 segundos para que los radioenlaces liberen el PTT físico y reciban la respuesta de radio.'],
                ['Lista de usuarios en móvil:', 'pulsa sobre el contador de usuarios conectados para desplegar la lista integrada sin que se salga de la pantalla.'],
                ['Protección frente a ráfagas:', 'el sistema limita pulsaciones repetidas muy rápidas del PTT por conexión para evitar retardos o saturación en los radioenlaces de radio.'],
              ]
            : [
                ['Available rooms:', 'switch between #CB, #GENERAL, or #PRUEBAS from the sidebar (or top selector on mobile).'],
                ['Spotting CB nodes:', 'callsigns starting with 0R- are physical radio-link nodes wired to a real CB27 transceiver. Speaking in that room transmits your voice over RF.'],
                ['Transmitting (PTT):', 'hold the central PTT button or Spacebar. Release when finished and leave a short 1–2 second pause so physical radio links drop their PTT and pick up RF replies.'],
                ['Mobile participant list:', 'tap the connected-users counter to expand the inline dropdown cleanly inside the phone screen.'],
                ['Burst protection:', 'per-connection rate limits prevent rapid-fire PTT tapping from queuing stale audio or stalling CB radio relays.'],
              ]
          ).map(([b, rest]) => (
            <li key={b} className="flex gap-2.5">
              <Mic className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span><strong className="text-foreground">{b}</strong> {rest}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function GuideTokenRadioenlace({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const call = es ? '0R-TUNOMBRE' : '0R-YOURCALL';
  const tok = es ? 'TU-TOKEN-DE-ACCESO' : 'YOUR-ACCESS-TOKEN';
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '1. Dos pasos: solicitud web de operador y token del nodo autónomo' : '1. Two steps: web operator request & autonomous node token'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          {es
            ? 'Puedes solicitar tu alta de operador de radioenlace directamente desde el formulario «Registrarse» de la app web marcando el tipo de usuario «Radio-enlace (0R-)» (añade el prefijo 0R- de forma automática y queda pendiente de aprobación del administrador). Además, para ejecutar el nodo autónomo 24/7 (Relay Daemon en Windows, Linux o Raspberry Pi), el administrador te facilitará un token individual de radioenlace para CB.json.'
            : 'You can request relay-operator access directly from the web app’s Register form by selecting the "Radio-link (0R-)" user type (which adds the 0R- prefix automatically and waits for administrator approval). In addition, to run the 24/7 autonomous Relay Daemon on Windows, Linux, or Raspberry Pi, the administrator will provide an individual relay token for CB.json.'}
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border bg-card p-5">
            <div className="font-mono text-xs uppercase tracking-wider text-primary mb-1">
              {es ? '1 · Registro web como Radio-enlace (0R-)' : '1 · Web sign-up as Radio-link (0R-)'}
            </div>
            <div className="font-mono text-lg font-bold mb-2">{call}</div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'En asorapa.sytes.net → Registrarse, elige «Radio-enlace (0R-)» y pulsa «Solicitar acceso». El prefijo 0R- se añade automáticamente y tu cuenta se activa cuando el administrador la aprueba en el panel.'
                : 'At asorapa.sytes.net → Register, select "Radio-link (0R-)" and click "Request access". The 0R- prefix is added automatically and your account activates once approved in the admin panel.'}
            </p>
          </div>
          <div className="rounded-lg border bg-card p-5">
            <div className="font-mono text-xs uppercase tracking-wider text-primary mb-1">
              {es ? '2 · Token individual para el Relay Daemon' : '2 · Individual token for Relay Daemon'}
            </div>
            <div className="font-mono text-lg font-bold mb-2">{tok}</div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'Para el servicio autónomo que conecta por TCP (puerto 2172), el administrador genera un token único asociado a tu 0R-* desde el panel y te lo entrega una sola vez. No es tu contraseña de inicio de sesión web.'
                : 'For the autonomous TCP daemon (port 2172), the administrator generates a unique token bound to your 0R-* callsign from the admin panel and shares it once. It is separate from your web login password.'}
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '2. Dónde colocar el token en CB.json' : '2. Where to place the token in CB.json'}
        </h2>
        <p className="text-muted-foreground leading-relaxed">
          {es
            ? 'Durante la instalación interactiva el script te pedirá el indicativo y el token. Si necesitas introducirlo o cambiarlo manualmente después, el campo correcto dentro de CB.json se llama password:'
            : 'During interactive installation the script asks for your callsign and token. If you need to enter or update it manually later, the exact field name inside CB.json is password:'}
        </p>
        <CodeBlock
          lang={lang}
          label="CB.json (fragmento / excerpt)"
          code={`{\n  "callsign": "${call}",\n  "room": "CB",\n  "password": "${tok}",\n  "server": "asorapa.sytes.net",\n  "port": 2172\n}`}
        />
        <div className="grid md:grid-cols-2 gap-4 mt-4">
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 font-bold text-sm mb-2">
              <Terminal className="w-4 h-4 text-primary" />
              Linux / Ubuntu / Raspberry Pi
            </div>
            <CodeBlock
              lang={lang}
              label="bash"
              code={'sudo nano /etc/eqso-relay/CB.json\nsudo systemctl restart eqso-relay@CB\nsudo journalctl -u eqso-relay@CB -n 30 --no-pager'}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 font-bold text-sm mb-2">
              <Monitor className="w-4 h-4 text-primary" />
              Windows 10 / 11
            </div>
            <CodeBlock
              lang={lang}
              label="PowerShell"
              code={'notepad C:\\eqso-relay\\CB.json\n# Reinicia la tarea tras guardar:\nStop-ScheduledTask -TaskName "eQSO Relay CB"\nStart-ScheduledTask -TaskName "eQSO Relay CB"'}
            />
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '3. Comprobar que el token ha sido aceptado' : '3. Verify the token was accepted'}
        </h2>
        <p className="text-muted-foreground leading-relaxed">
          {es
            ? 'Tras reiniciar el servicio, consulta el estado local en el mismo equipo. El campo connected debe aparecer en true y tu indicativo 0R-* debe verse dentro de la sala #CB en el cliente web.'
            : 'After restarting the service, query the local status endpoint on the same machine. The connected field must show true and your 0R-* callsign should appear inside room #CB in the web client.'}
        </p>
        <CodeBlock lang={lang} label="Terminal / PowerShell" code={'curl http://127.0.0.1:8009/status'} />
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '4. Rotación, revocación y seguridad' : '4. Rotation, revocation & security'}
        </h2>
        <Callout
          tone="danger"
          title={es ? 'No publiques nunca tu CB.json ni capturas con el token' : 'Never share your CB.json or screenshots showing the token'}
        >
          {es
            ? 'Si alguna vez compartes tu configuración o logs para pedir ayuda, sustituye el valor de password por TU-TOKEN-DE-ACCESO. Si sospechas que tu token se ha filtrado, pide al administrador que lo revoque y emita uno nuevo: el cambio desconecta la sesión anterior al instante.'
            : 'Whenever you share config files or logs for troubleshooting, replace the password value with YOUR-ACCESS-TOKEN. If you suspect a leak, ask the administrator to revoke it and issue a new one — revocation disconnects the old session immediately.'}
        </Callout>
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li className="flex gap-2.5">
            <Lock className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              {es
                ? 'En Linux/Raspberry Pi, limita los permisos de /etc/eqso-relay/CB.json para que solo el usuario del servicio pueda leerlo.'
                : 'On Linux/Raspberry Pi, keep /etc/eqso-relay/CB.json readable only by the service user.'}
            </span>
          </li>
          <li className="flex gap-2.5">
            <KeyRound className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              {es
                ? 'No utilices el mismo indicativo 0R-* en dos equipos a la vez ni en el cliente web mientras el radioenlace esté activo.'
                : 'Never run the same 0R-* callsign on two machines simultaneously or inside the web client while the relay is active.'}
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}

function GuideCalibracionVox({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [osTab, setOsTab] = useState<'win' | 'lin'>('win');

  const sampleLogs = es
    ? `[nivel] pico RMS=115   (-49.1 dBFS)  VOXumbral=800  gain=0.3   <- silencio (squelch cerrado)\n[nivel] pico RMS=11840 (-8.8 dBFS)   VOXumbral=800  gain=0.3   <- emisora CB recibiendo voz\n[main] VOX: PTT activado -- inicio transmision\n[main] VOX: PTT liberado -- fin transmision`
    : `[nivel] pico RMS=115   (-49.1 dBFS)  VOXumbral=800  gain=0.3   <- idle silence (squelch closed)\n[nivel] pico RMS=11840 (-8.8 dBFS)   VOXumbral=800  gain=0.3   <- CB radio receiving voice\n[main] VOX: PTT activado -- transmission started\n[main] VOX: PTT liberado -- transmission ended`;

  const timingRows: [string, string, string, string][] = es
    ? [
        ['voxThresholdRms', '800 (Win) / 1500 (Linux)', 'El VOX dispara solo con ruido de fondo', 'Súbelo gradualmente (p. ej. 1200 → 2000). Si no abre con voz suave, bájalo hacia 500–800.'],
        ['voxSustainRms', '150', 'Una transmisión ya iniciada se corta en sílabas suaves', 'Mantenlo por encima del ruido en reposo (p. ej. 30–100) y claramente por debajo de la voz.'],
        ['voxHangMs', '1800 ms', 'Se corta y vuelve a abrir entre palabras o pausas', 'Súbelo a 2000–2500 ms. Si el cambio de turno se siente lento, bájalo hacia 1000–1500 ms.'],
        ['rxHangMs', '1200 ms', 'La emisora CB tarda demasiado en soltar el PTT tras hablar desde la web', '1200 ms da un cambio ágil. Valores antiguos de 4000 ms hacían lento el turno.'],
        ['postRxSuppressMs', '2500 (Win) / 6000 (Linux)', 'Al terminar una recepción de sala, el eco del altavoz vuelve a disparar el VOX', 'Súbelo a 6000–8000 ms y revisa que outputGain no sature el micrófono.'],
        ['postTxSuppressMs', '600 ms', 'Tras terminar una transmisión de radio, se pierde el arranque de la respuesta', '600–1000 ms protege frente al golpe de squelch sin alargar la espera.'],
        ['inputGain', '0.3', 'El audio de la radio llega saturado o distorsionado a la sala', 'Baja a 0.15–0.2. Si llega muy bajo, sube progresivamente hacia 0.5–1.0.'],
        ['outputGain', '1.0', 'La emisora CB modula bajo cuando hablan desde la web', 'Sube hacia 1.5–2.0 (si distorsiona o acopla, vuelve a 1.0 o baja el mezclador del sistema).'],
      ]
    : [
        ['voxThresholdRms', '800 (Win) / 1500 (Linux)', 'VOX false-triggers on background noise', 'Raise gradually (e.g. 1200 → 2000). If soft speech fails to open VOX, lower toward 500–800.'],
        ['voxSustainRms', '150', 'Active transmission drops during quiet syllables', 'Keep it above idle noise floor (e.g. 30–100) and well below normal voice peaks.'],
        ['voxHangMs', '1800 ms', 'Audio chops during brief pauses between words', 'Raise to 2000–2500 ms. If turn-around feels sluggish, lower toward 1000–1500 ms.'],
        ['rxHangMs', '1200 ms', 'CB transceiver holds PTT too long after web speech ends', '1200 ms gives crisp turn-around. Older 4000 ms defaults felt unnecessarily slow.'],
        ['postRxSuppressMs', '2500 (Win) / 6000 (Linux)', 'Speaker echo re-triggers VOX right after room RX ends', 'Raise to 6000–8000 ms and make sure outputGain is not overdriving the mic input.'],
        ['postTxSuppressMs', '600 ms', 'Start of an incoming reply is clipped right after radio TX', '600–1000 ms filters squelch tail without delaying the next turn.'],
        ['inputGain', '0.3', 'Radio audio sounds clipped or distorted in the room', 'Lower to 0.15–0.2. If audio arrives too quiet, raise gradually toward 0.5–1.0.'],
        ['outputGain', '1.0', 'CB radio modulation is too quiet when web users talk', 'Raise toward 1.5–2.0 (if it distorts or feeds back, reduce back to 1.0 or trim OS mixer).'],
      ];

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '1. Plantilla real completa de CB.json' : '1. Complete real CB.json template'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          {es
            ? 'El archivo CB.json concentra el indicativo, el token, los dispositivos de audio, el puerto serie del PTT y los parámetros de VOX. Los parámetros de audio van siempre dentro del bloque audio.'
            : 'CB.json holds your callsign, token, audio devices, serial PTT port, and VOX settings. All audio and timing parameters live inside the audio object.'}
        </p>
        <div className="flex gap-2 p-1 rounded-lg bg-muted border w-fit mb-2">
          <button
            onClick={() => setOsTab('win')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${osTab === 'win' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Windows 10 / 11
          </button>
          <button
            onClick={() => setOsTab('lin')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${osTab === 'lin' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Linux / Ubuntu / Raspberry Pi
          </button>
        </div>
        {osTab === 'win' ? (
          <CodeBlock
            lang={lang}
            label="C:\eqso-relay\CB.json"
            code={es ? CB_JSON_WINDOWS : CB_JSON_WINDOWS_EN}
          />
        ) : (
          <CodeBlock
            lang={lang}
            label="/etc/eqso-relay/CB.json"
            code={es ? CB_JSON_LINUX : CB_JSON_LINUX_EN}
          />
        )}
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '2. Calibración paso a paso leyendo el RMS en vivo' : '2. Step-by-step live RMS calibration'}
        </h2>
        <ol className="space-y-3">
          {(es
            ? [
                ['Ajusta primero la emisora CB física', 'Cierra el squelch justo por encima del ruido de banda y deja el volumen de la radio en un punto medio (alrededor de 1/3 a 1/2). No pongas el volumen al máximo.'],
                ['Abre los logs en tiempo real', 'En Linux/Raspi ejecuta sudo journalctl -u eqso-relay@CB -f. En Windows ejecuta Get-Content C:\\eqso-relay\\relay-CB.log -Wait -Tail 20.'],
                ['Anota el RMS en reposo (silencio)', 'Sin nadie hablando y con squelch cerrado verás lecturas bajas, normalmente entre 25 y 300 RMS.'],
                ['Habla desde otra radio CB o walkie cercano', 'Observa el pico RMS al recibir voz limpia: suele situarse entre 5.000 y 20.000 RMS. Si se queda fijo en 6–10, el cable está en el jack equivocado.'],
                ['Fija los umbrales y reinicia el servicio', 'Coloca voxThresholdRms holgadamente por encima del reposo y muy por debajo de la voz (800–1500) y voxSustainRms en ~150. Guarda CB.json y reinicia el relay.'],
              ]
            : [
                ['Set the physical CB radio first', 'Close squelch just above band noise and set transceiver volume to a moderate level (around 1/3 to 1/2). Avoid cranking volume to maximum.'],
                ['Watch live logs', 'On Linux/Pi run sudo journalctl -u eqso-relay@CB -f. On Windows run Get-Content C:\\eqso-relay\\relay-CB.log -Wait -Tail 20.'],
                ['Record idle RMS (silence)', 'With nobody talking and squelch closed, idle readings usually sit between 25 and 300 RMS.'],
                ['Transmit from a nearby CB radio or handheld', 'Note the RMS peak during clear speech: typically 5,000 to 20,000 RMS. If it stays stuck at 6–10, check the pink MIC jack wiring.'],
                ['Set thresholds and restart', 'Set voxThresholdRms comfortably above idle and well below speech (800–1500), and voxSustainRms around 150. Save CB.json and restart the relay.'],
              ]
          ).map(([h, p], i) => (
            <li key={h} className="flex gap-3.5 rounded-lg border bg-card p-4">
              <span className="shrink-0 grid place-items-center w-7 h-7 rounded font-mono text-xs font-bold bg-secondary text-secondary-foreground">
                0{i + 1}
              </span>
              <div>
                <div className="font-bold">{h}</div>
                <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{p}</p>
              </div>
            </li>
          ))}
        </ol>
        <CodeBlock lang={lang} label={es ? 'Ejemplo de log sano' : 'Healthy log example'} code={sampleLogs} />
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '3. Ajuste fino de audio y tiempos por síntoma' : '3. Fine-tuning audio & timings by symptom'}
        </h2>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-secondary-foreground">
              <tr>
                <th className="text-left p-3">{es ? 'Parámetro' : 'Parameter'}</th>
                <th className="text-left p-3">{es ? 'Base' : 'Baseline'}</th>
                <th className="text-left p-3">{es ? 'Si notas esto…' : 'If you observe…'}</th>
                <th className="text-left p-3">{es ? 'Cómo ajustarlo' : 'How to adjust'}</th>
              </tr>
            </thead>
            <tbody>
              {timingRows.map(([k, base, sym, fix]) => (
                <tr key={k} className="border-t bg-card even:bg-muted/40 align-top">
                  <td className="p-3 font-mono text-primary font-semibold whitespace-nowrap">{k}</td>
                  <td className="p-3 font-mono text-xs whitespace-nowrap">{base}</td>
                  <td className="p-3 text-muted-foreground">{sym}</td>
                  <td className="p-3">{fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '4. Mezclador del sistema operativo' : '4. Operating system audio mixer'}
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 font-bold mb-2">
              <Volume2 className="w-4 h-4 text-primary" />
              Linux / Raspberry Pi (ALSA)
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed mb-3">
              {es
                ? 'Ajusta el volumen de captura y salida de la tarjeta USB con alsamixer y guárdalo para que sobreviva a los reinicios:'
                : 'Tune capture and playback levels of the USB card in alsamixer and store them so they persist across reboots:'}
            </p>
            <CodeBlock lang={lang} label="bash" code={'alsamixer -c 1\nsudo alsactl store 1'} />
          </div>
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 font-bold mb-2">
              <Sliders className="w-4 h-4 text-primary" />
              Windows 10 / 11
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'En Sonido (mmsys.cpl), desactiva la amplificación de micrófono (+20 dB) y los efectos de mejora de audio en la tarjeta USB del radioenlace. Empieza con el nivel de grabación en torno a 50–60 y afina con inputGain en CB.json.'
                : 'In Sound settings (mmsys.cpl), disable microphone boost (+20 dB) and audio enhancements on the relay’s USB sound card. Start recording level around 50–60 and fine-tune using inputGain in CB.json.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function Docs() {
  const [match, params] = useRoute('/docs/:slug');
  const [lang, setLang] = useState<Lang>(() =>
    localStorage.getItem('eqsoweb-lang') === 'en' ? 'en' : 'es',
  );
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    localStorage.setItem('eqsoweb-lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMobileNav(false);
  }, [params?.slug]);

  const es = lang === 'es';
  const activeSlug: DocSlug | null =
    match && ALL_DOCS.some((d) => d.slug === params?.slug)
      ? (params?.slug as DocSlug)
      : null;

  const activeDoc = activeSlug ? ALL_DOCS.find((d) => d.slug === activeSlug) ?? null : null;
  const activeIdx = activeSlug ? ALL_DOCS.findIndex((d) => d.slug === activeSlug) : -1;
  const prevDoc = activeIdx > 0 ? ALL_DOCS[activeIdx - 1] : null;
  const nextDoc = activeIdx >= 0 && activeIdx < ALL_DOCS.length - 1 ? ALL_DOCS[activeIdx + 1] : null;

  const LangSw = () => (
    <div className="flex rounded-md border border-white/20 p-0.5 font-mono text-xs">
      {(['es', 'en'] as Lang[]).map((l) => (
        <button
          key={l}
          data-testid={`button-docs-lang-${l}`}
          onClick={() => setLang(l)}
          className={`px-2.5 py-1 rounded transition-colors ${
            lang === l
              ? 'bg-primary text-primary-foreground font-semibold'
              : 'text-white/70 hover:text-white'
          }`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground">
      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-[hsl(222_47%_11%/0.95)] backdrop-blur text-[hsl(40_38%_93%)] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 h-16 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-extrabold text-lg" data-testid="link-docs-home">
            <span className="grid place-items-center w-8 h-8 rounded bg-primary text-primary-foreground">
              <Radio className="w-4.5 h-4.5" />
            </span>
            eqsoweb
            <span className="led w-1.5 h-1.5 rounded-full bg-[hsl(152_60%_50%)]" />
          </Link>
          <span className="text-white/25 hidden sm:inline">/</span>
          <Link
            href="/docs"
            className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-primary hover:brightness-110"
            data-testid="link-docs-root"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {es ? 'Documentación' : 'Docs'}
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href="/"
              className="hidden md:inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {es ? 'Volver a portada' : 'Back to home'}
            </Link>
            <LangSw />
            <a
              href={APP}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:flex items-center gap-1.5 bg-primary text-primary-foreground font-semibold text-sm px-3.5 py-2 rounded-md hover:brightness-110"
            >
              {es ? 'Entrar en eqsoweb' : 'Launch eqsoweb'}
              <ArrowRight className="w-4 h-4" />
            </a>
            <button
              className="lg:hidden p-2"
              onClick={() => setMobileNav(!mobileNav)}
              aria-label="menu"
            >
              {mobileNav ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        {mobileNav && (
          <div className="lg:hidden border-t border-white/10 px-5 py-4 space-y-2 text-sm bg-[hsl(222_47%_11%)]">
            <Link href="/docs" className="block py-1.5 text-primary font-semibold">
              {es ? 'Índice de documentación' : 'Documentation index'}
            </Link>
            {ALL_DOCS.map((d) => (
              <Link
                key={d.slug}
                href={`/docs/${d.slug}`}
                className={`block py-1.5 ${activeSlug === d.slug ? 'text-white font-semibold' : 'text-white/75'}`}
              >
                {d.number} · {d.shortTitle[lang]}
              </Link>
            ))}
            <Link href="/" className="block py-1.5 text-white/60 border-t border-white/10 mt-2 pt-2">
              {es ? '← Volver a la portada' : '← Back to home'}
            </Link>
          </div>
        )}
      </header>

      {/* BODY */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-5 py-10 lg:py-14 grid lg:grid-cols-[270px_1fr] gap-10 items-start">
        {/* SIDEBAR */}
        <aside className="hidden lg:block sticky top-24 space-y-6">
          <div>
            <Link
              href="/docs"
              className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-semibold transition-colors ${
                !activeSlug ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <BookOpen className="w-4 h-4 text-primary" />
              {es ? 'Inicio de guías' : 'Guides overview'}
            </Link>
          </div>

          <div>
            <div className="px-3 mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {es ? 'Fase 1 — Guías esenciales' : 'Phase 1 — Core guides'}
            </div>
            <nav className="space-y-1">
              {PHASE1_DOCS.map((d) => {
                const active = activeSlug === d.slug;
                return (
                  <Link
                    key={d.slug}
                    href={`/docs/${d.slug}`}
                    data-testid={`sidebar-doc-${d.slug}`}
                    className={`flex items-start gap-2.5 px-3 py-2.5 rounded-md text-sm transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-foreground/80 hover:bg-muted'
                    }`}
                  >
                    <span className={`font-mono text-xs mt-0.5 ${active ? 'opacity-90' : 'text-primary'}`}>
                      {d.number}
                    </span>
                    <span className="leading-snug">{d.shortTitle[lang]}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t pt-5">
            <div className="px-3 mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {es ? 'Fase 2 — Operación y soporte' : 'Phase 2 — Operations & support'}
            </div>
            <nav className="space-y-1">
              {PHASE2_DOCS.map((d) => {
                const active = activeSlug === d.slug;
                return (
                  <Link
                    key={d.slug}
                    href={`/docs/${d.slug}`}
                    data-testid={`sidebar-doc-${d.slug}`}
                    className={`flex items-start gap-2.5 px-3 py-2.5 rounded-md text-sm transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'text-foreground/80 hover:bg-muted'
                    }`}
                  >
                    <span className={`font-mono text-xs mt-0.5 ${active ? 'opacity-90' : 'text-primary'}`}>
                      {d.number}
                    </span>
                    <span className="leading-snug">{d.shortTitle[lang]}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="min-w-0">
          {!activeDoc ? (
            <div className="space-y-10">
              <div className="rounded-2xl bg-[hsl(222_47%_11%)] text-[hsl(40_38%_93%)] p-8 md:p-10 border border-white/10">
                <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-primary mb-3">
                  <Layers className="w-3.5 h-3.5" />
                  {es ? 'Centro de documentación · CB27' : 'Documentation Hub · CB27'}
                </div>
                <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight">
                  {es
                    ? 'Guías prácticas para operar en eqsoweb'
                    : 'Hands-on guides for operating eqsoweb'}
                </h1>
                <p className="mt-4 text-white/75 max-w-2xl leading-relaxed">
                  {es
                    ? 'Todo lo necesario para pedir acceso a la app web o poner en marcha, autenticar y calibrar tu propio nodo de radioenlace CB27 en Windows, Linux o Raspberry Pi.'
                    : 'Everything you need to request web app access or deploy, authenticate, and calibrate your own CB27 radio-link node on Windows, Linux, or Raspberry Pi.'}
                </p>
              </div>

              {/* TWO ROLE PATHS */}
              <div className="grid md:grid-cols-2 gap-5">
                <Link
                  href="/docs/acceso-web"
                  data-testid="card-track-web"
                  className="group rounded-xl border bg-card p-6 hover:border-primary transition-colors block"
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="grid place-items-center w-10 h-10 rounded-md bg-primary/15 text-primary">
                      <Globe className="w-5 h-5" />
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {es ? 'RECORRIDO A' : 'PATH A'}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold mb-2 group-hover:text-primary transition-colors">
                    {es ? 'Soy operador web' : 'I am a web operator'}
                  </h2>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                    {es
                      ? 'Registro de indicativo, aprobación por el administrador, permisos de micrófono y uso del PTT en ordenador y móvil.'
                      : 'Callsign registration, administrator approval, microphone permissions, and PTT usage on desktop and mobile.'}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                    {es ? 'Empezar guía de acceso' : 'Start access guide'}
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </Link>

                <Link
                  href="/docs/token-radioenlace"
                  data-testid="card-track-relay"
                  className="group rounded-xl border bg-card p-6 hover:border-primary transition-colors block"
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="grid place-items-center w-10 h-10 rounded-md bg-secondary text-primary">
                      <Radio className="w-5 h-5" />
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {es ? 'RECORRIDO B' : 'PATH B'}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold mb-2 group-hover:text-primary transition-colors">
                    {es ? 'Soy operador de radioenlace CB' : 'I run a CB radio-link node'}
                  </h2>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                    {es
                      ? 'Solicitud del indicativo 0R-* y token, configuración completa de CB.json y calibración del VOX leyendo el RMS en vivo.'
                      : 'Requesting a 0R-* callsign and token, complete CB.json setup, and live RMS VOX calibration.'}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                    {es ? 'Configurar mi nodo CB' : 'Set up my CB node'}
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </Link>
              </div>

              {/* PHASE 1 LIST */}
              <div>
                <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary mb-3">
                  {es ? 'Fase 1 — Disponible ahora' : 'Phase 1 — Available now'}
                </div>
                <div className="space-y-3">
                  {PHASE1_DOCS.map((doc) => (
                    <Link
                      key={doc.slug}
                      href={`/docs/${doc.slug}`}
                      data-testid={`card-doc-${doc.slug}`}
                      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border bg-card p-5 hover:border-primary transition-colors"
                    >
                      <div className="flex items-start gap-4">
                        <span className="font-mono text-sm font-bold text-primary pt-0.5">
                          {doc.number}
                        </span>
                        <div>
                          <h3 className="font-bold text-lg group-hover:text-primary transition-colors">
                            {doc.title[lang]}
                          </h3>
                          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                            {doc.summary[lang]}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {doc.readTime[lang]}
                        </span>
                        <ArrowRight className="w-4 h-4 text-primary" />
                      </div>
                    </Link>
                  ))}
                </div>
              </div>

              {/* PHASE 2 LIST */}
              <div>
                <div className="font-mono text-xs uppercase tracking-[0.2em] text-primary mb-3">
                  {es ? 'Fase 2 — Hardware, operación y soporte' : 'Phase 2 — Hardware, operations & support'}
                </div>
                <div className="space-y-3">
                  {PHASE2_DOCS.map((doc) => (
                    <Link
                      key={doc.slug}
                      href={`/docs/${doc.slug}`}
                      data-testid={`card-doc-${doc.slug}`}
                      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border bg-card p-5 hover:border-primary transition-colors"
                    >
                      <div className="flex items-start gap-4">
                        <span className="font-mono text-sm font-bold text-primary pt-0.5">
                          {doc.number}
                        </span>
                        <div>
                          <h3 className="font-bold text-lg group-hover:text-primary transition-colors">
                            {doc.title[lang]}
                          </h3>
                          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                            {doc.summary[lang]}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {doc.readTime[lang]}
                        </span>
                        <ArrowRight className="w-4 h-4 text-primary" />
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <article className="max-w-3xl">
              <div className="mb-8 pb-6 border-b">
                <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground mb-3">
                  <Link href="/docs" className="text-primary hover:underline">
                    {es ? 'Documentación' : 'Docs'}
                  </Link>
                  <span>/</span>
                  <span>{activeDoc.number}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {activeDoc.readTime[lang]}
                  </span>
                </div>
                <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight leading-tight">
                  {activeDoc.title[lang]}
                </h1>
                <p className="mt-3 text-base text-muted-foreground leading-relaxed">
                  {activeDoc.summary[lang]}
                </p>
              </div>

              {activeDoc.slug === 'acceso-web' && <GuideAccesoWeb lang={lang} />}
              {activeDoc.slug === 'token-radioenlace' && <GuideTokenRadioenlace lang={lang} />}
              {activeDoc.slug === 'calibracion-vox' && <GuideCalibracionVox lang={lang} />}
              {activeDoc.slug === 'hardware-cableado' && <GuideHardwareCableado lang={lang} />}
              {activeDoc.slug === 'operacion-sistemas' && <GuideOperacionSistemas lang={lang} />}
              {activeDoc.slug === 'diagnostico-actualizaciones' && <GuideDiagnosticoActualizaciones lang={lang} />}

              {/* PREV / NEXT */}
              <div className="mt-12 pt-6 border-t grid sm:grid-cols-2 gap-4">
                {prevDoc ? (
                  <Link
                    href={`/docs/${prevDoc.slug}`}
                    className="rounded-lg border bg-card p-4 hover:border-primary transition-colors"
                  >
                    <div className="font-mono text-xs text-muted-foreground mb-1">
                      ← {es ? 'Anterior' : 'Previous'}
                    </div>
                    <div className="font-bold text-sm">{prevDoc.shortTitle[lang]}</div>
                  </Link>
                ) : (
                  <Link
                    href="/docs"
                    className="rounded-lg border bg-card p-4 hover:border-primary transition-colors"
                  >
                    <div className="font-mono text-xs text-muted-foreground mb-1">
                      ← {es ? 'Índice' : 'Index'}
                    </div>
                    <div className="font-bold text-sm">{es ? 'Todas las guías' : 'All guides'}</div>
                  </Link>
                )}
                {nextDoc ? (
                  <Link
                    href={`/docs/${nextDoc.slug}`}
                    className="rounded-lg border bg-card p-4 hover:border-primary transition-colors sm:text-right"
                  >
                    <div className="font-mono text-xs text-muted-foreground mb-1">
                      {es ? 'Siguiente' : 'Next'} →
                    </div>
                    <div className="font-bold text-sm">{nextDoc.shortTitle[lang]}</div>
                  </Link>
                ) : (
                  <a
                    href={APP}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-primary/50 bg-primary/10 p-4 hover:border-primary transition-colors sm:text-right"
                  >
                    <div className="font-mono text-xs text-primary mb-1">
                      {es ? 'Probar ahora' : 'Try it now'} →
                    </div>
                    <div className="font-bold text-sm">{es ? 'Entrar en eqsoweb' : 'Launch eqsoweb'}</div>
                  </a>
                )}
              </div>
            </article>
          )}
        </main>
      </div>

      {/* FOOTER */}
      <footer className="bg-[hsl(222_47%_11%)] text-white/60 text-sm mt-auto">
        <div className="max-w-7xl mx-auto px-5 py-7 flex flex-col md:flex-row gap-4 justify-between items-center">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-primary" />
            <span className="text-white font-bold">eqsoweb</span> · eqsoweb.com
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:text-primary">{es ? 'Portada' : 'Home'}</Link>
            <Link href="/docs" className="hover:text-primary">{es ? 'Documentación' : 'Docs'}</Link>
            <a href={APP} target="_blank" rel="noreferrer" className="hover:text-primary">asorapa.sytes.net</a>
            <a href={REPO} target="_blank" rel="noreferrer" className="hover:text-primary">GitHub</a>
            <LangSw />
          </div>
        </div>
      </footer>
    </div>
  );
}
