import { useState, type ReactNode } from 'react';
import {
  Cable, Usb, Radio, Wifi, Monitor, Terminal, Cpu, Wrench, Activity,
  RefreshCw, AlertTriangle, ShieldAlert, CheckCircle2, Copy, Check, ExternalLink,
} from 'lucide-react';
import type { Lang } from '@/data/docs-phase1';

function CodeBlock({ label, code, lang }: { label: string; code: string; lang: Lang }) {
  const [ok, setOk] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(code);
    setOk(true);
    setTimeout(() => setOk(false), 1600);
  };
  return (
    <div className="rounded-lg border border-white/15 bg-[hsl(259_27%_12%)] text-[hsl(41_42%_91%)] overflow-hidden my-4">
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
      <pre className="p-4 overflow-x-auto text-xs md:text-sm font-mono leading-relaxed text-[hsl(41_42%_91%)]">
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
  children: ReactNode;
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

export function GuideHardwareCableado({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const recommendedGear = [
    {
      category: es ? 'EMISORA CB27 RECOMENDADA' : 'RECOMMENDED CB27 TRANSCEIVER',
      name: 'President Teddy II+ ASC',
      store: 'LocuraDigital',
      url: 'https://www.locuradigital.com/emisoras_c_b_27_mhz/president/tedd-ii-asc-president-emisora-cb-27-mhz.htm',
      desc: es
        ? 'Emisora CB 27 MHz compacta con squelch automático ASC, muy práctica para montar un radioenlace estable.'
        : 'Compact 27 MHz CB transceiver with ASC automatic squelch — practical and reliable for a 24/7 radio-link node.',
      Icon: Radio,
    },
    {
      category: es ? 'ANTENA BALCONERA CB27' : 'CB27 BALCONY ANTENNA',
      name: 'Sirio Thunder 27',
      store: 'Ondamania',
      url: 'https://www.ondamania.com/b2c/producto/sirio_thunder27/1/sirio-antena-thunder-27-antena-cb-27-mhz',
      desc: es
        ? 'Antena balconera compacta de 27 MHz para instalaciones domésticas donde no se puede montar antena en tejado.'
        : 'Compact 27 MHz balcony antenna ideal for home setups where a rooftop mast is not possible.',
      Icon: Wifi,
    },
    {
      category: es ? 'TARJETA DE SONIDO USB' : 'USB SOUND CARD',
      name: 'Sound Blaster Play! 3',
      store: 'Astroradio',
      url: 'https://www.astroradio.com/p/tarjeta-de-sonido-sound-blaster-play-3/',
      desc: es
        ? 'Tarjeta USB con jacks 3,5 mm separados de micrófono (rosa) y salida (verde), probada en Windows, Linux y Raspberry Pi.'
        : 'USB sound card with separate 3.5 mm pink MIC and green OUT jacks, tested across Windows, Linux, and Raspberry Pi.',
      Icon: Usb,
    },
    {
      category: es ? 'CABLE / ADAPTADOR SERIE PTT' : 'SERIAL PTT ADAPTER / CABLE',
      name: 'Sound Card Adapter 3002 USB',
      store: 'Astroradio',
      url: 'https://www.astroradio.com/p/sound_card_adapter_3002_usb/',
      desc: es
        ? 'Adaptador USB diseñado para enlazar la emisora con el PC o Raspberry Pi y gestionar el PTT serie de forma limpia.'
        : 'USB radio interface designed to link the transceiver to a PC or Raspberry Pi with clean serial PTT control.',
      Icon: Cable,
    },
  ];
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? 'Hardware recomendado para el montaje' : 'Recommended hardware for your setup'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          {es
            ? 'Si estás montando tu primer nodo CB27 y buscas material probado y fácil de conseguir, aquí tienes cuatro referencias directas en tienda:'
            : 'If you are building your first CB27 node and want proven, easy-to-source hardware, here are four direct store references:'}
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          {recommendedGear.map(({ category, name, store, url, desc, Icon }) => (
            <a
              key={name}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col rounded-lg border bg-card p-5 hover:border-primary transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="flex items-center gap-2 font-mono text-[11px] font-semibold text-primary">
                  <Icon className="w-4 h-4" />
                  {category}
                </span>
                <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
              <div className="font-bold text-base mb-1.5">{name}</div>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{desc}</p>
              <div className="mt-auto inline-flex items-center gap-1.5 text-xs font-semibold text-primary group-hover:underline">
                {es ? `Ver en ${store}` : `View at ${store}`}
                <ExternalLink className="w-3.5 h-3.5" />
              </div>
            </a>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '1. Esquema de cables de audio (CB ↔ Tarjeta USB)' : '1. Audio wiring map (CB ↔ USB sound card)'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          {es
            ? 'El error más frecuente al montar un radioenlace CB es cruzar los jacks de audio. Usa siempre una tarjeta de sonido USB dedicada con dos jacks 3,5 mm separados (por ejemplo Sound Blaster Play! 3 o CM108):'
            : 'The most common mistake when building a CB radio link is swapping the audio jacks. Always use a dedicated USB sound card with two separate 3.5 mm jacks (such as Sound Blaster Play! 3 or CM108):'}
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold mb-2">
              <span className="w-3 h-3 rounded-full bg-[hsl(330_75%_68%)]" />
              {es ? 'JACK MIC (ROSA) · RADIO → PC' : 'MIC JACK (PINK) · RADIO → PC'}
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'Conecta la salida de altavoz externo / auricular de tu emisora CB27 al jack de micrófono (rosa) de la tarjeta USB. Por este cable entra la voz de RF que dispara el VOX.'
                : 'Connect your CB27 transceiver’s external speaker / headphone jack to the USB card’s pink microphone input. RF voice enters here and triggers VOX.'}
            </p>
          </div>
          <div className="rounded-lg border bg-card p-5">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold mb-2">
              <span className="w-3 h-3 rounded-full bg-[hsl(120_50%_45%)]" />
              {es ? 'JACK AURICULAR (VERDE) · PC → RADIO' : 'HEADPHONE JACK (GREEN) · PC → RADIO'}
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {es
                ? 'Conecta la salida de auriculares (verde) de la tarjeta USB a la entrada de micrófono de tu emisora CB27 (o al interfaz de radio). Por aquí sale el audio que llega de Internet.'
                : 'Connect the USB card’s green headphone output to your CB27 transceiver’s microphone input (or radio interface). Incoming internet voice exits here.'}
            </p>
          </div>
        </div>
        <Callout
          tone="amber"
          title={es ? 'Si tu tarjeta USB tiene un único jack combo (TRRS)' : 'If your USB card has a single combo jack (TRRS)'}
        >
          {es
            ? 'Necesitas un adaptador divisor TRRS macho a 2×TRS hembra (micrófono rosa + auricular verde). Conectar un cable TRS directamente a un puerto combo suele dejar el RMS clavado en 6–10 sin señal real.'
            : 'You need a TRRS male to 2×TRS female splitter adapter (pink mic + green headphone). Plugging a TRS cable straight into a combo port usually leaves RMS stuck at 6–10 with no real audio.'}
        </Callout>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '2. Ajuste previo en la emisora CB27' : '2. Pre-setting your physical CB27 transceiver'}
        </h2>
        <ul className="space-y-2.5 text-sm text-muted-foreground">
          {(es
            ? [
                ['Squelch:', 'ajústalo justo por encima del ruido estático del canal CB. Si queda abierto, el VOX verá señal continua y bloqueará la sala.'],
                ['Volumen de la radio:', 'déjalo entre un tercio y la mitad. Un volumen al máximo satura la entrada MIC USB y produce audio distorsionado.'],
                ['Aislamiento físico:', 'si usas una emisora con altavoz interno activo, mantén el micrófono de mano desconectado o apartado para evitar acoples.'],
              ]
            : [
                ['Squelch:', 'set it just above the CB channel static floor. If left open, VOX sees constant signal and ties up the room.'],
                ['Radio volume:', 'keep it around one-third to half. Maxing out volume overdrives the USB MIC input and causes clipped audio.'],
                ['Acoustic isolation:', 'if the transceiver’s internal speaker stays active, keep any hand mic disconnected or isolated to avoid feedback.'],
              ]
          ).map(([b, r]) => (
            <li key={b} className="flex gap-2.5">
              <Radio className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span><strong className="text-foreground">{b}</strong> {r}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '3. Identificar dispositivos antes de arrancar el relay' : '3. Detect devices before starting the relay'}
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 font-bold text-sm mb-1">
              <Terminal className="w-4 h-4 text-primary" />
              Linux / Ubuntu / Raspberry Pi
            </div>
            <CodeBlock
              lang={lang}
              label="bash"
              code={'# Tarjetas de audio USB (apunta el número card X)\narecord -l\naplay -l\n\n# Puertos serie USB (CH340/CH341/CP2102)\nlsusb\nls /dev/ttyACM* /dev/ttyUSB* 2>/dev/null'}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 font-bold text-sm mb-1">
              <Monitor className="w-4 h-4 text-primary" />
              Windows 10 / 11
            </div>
            <CodeBlock
              lang={lang}
              label="PowerShell"
              code={'# Entradas DirectShow (captureDevice)\nffmpeg -list_devices true -f dshow -i dummy 2>&1 | findstr /i "audio"\n\n# Salidas de audio (playbackDevice)\nGet-PnpDevice -Class AudioEndpoint\n\n# Puertos COM (Administrador de dispositivos -> Puertos COM)'}
            />
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '4. Prueba aislada de audio y PTT serie' : '4. Isolated audio & serial PTT test'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-3">
          {es
            ? 'Antes de culpar a CB.json, comprueba en 10 segundos que el ordenador graba de la tarjeta USB y que el cable CH340/CH343 activa la emisión de la radio al levantar RTS:'
            : 'Before debugging CB.json, spend 10 seconds confirming your machine records from the USB sound card and that your CH340/CH343 cable keys the radio when RTS goes high:'}
        </p>
        <CodeBlock
          lang={lang}
          label={es ? 'Prueba rápida de grabación en Linux (card 1)' : 'Quick Linux recording test (card 1)'}
          code={'arecord -D plughw:1,0 -r 48000 -f S16_LE -d 3 /tmp/test.wav && aplay -D plughw:1,0 /tmp/test.wav'}
        />
        <CodeBlock
          lang={lang}
          label={es ? 'Prueba física de PTT serie con Python (2 segundos)' : 'Physical serial PTT test with Python (2 seconds)'}
          code={'python3 -c "\nimport serial, time\np = serial.Serial(\'/dev/eqso-ptt\')  # En Windows usa \'COM5\'\np.setRTS(True); print(\'PTT ON\'); time.sleep(2)\np.setRTS(False); print(\'PTT OFF\'); p.close()\n"'}
        />
        <Callout
          tone="info"
          title={es ? 'Si la radio no entra en TX con RTS' : 'If the radio does not key with RTS'}
        >
          {es
            ? 'Algunos interfaces cablean el PTT en el pin DTR o con lógica invertida. Cambia method a "dtr" o prueba inverted: true en el bloque ptt de CB.json.'
            : 'Some interfaces wire PTT to the DTR pin or use inverted logic. Switch method to "dtr" or try inverted: true in the ptt section of CB.json.'}
        </Callout>
      </section>
    </div>
  );
}

export function GuideOperacionSistemas({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [tab, setTab] = useState<'win' | 'lin' | 'rpi'>('win');

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2 p-1 rounded-lg bg-muted border w-fit">
        {[
          { id: 'win', label: 'Windows 10 / 11', Icon: Monitor },
          { id: 'lin', label: 'Linux / Ubuntu', Icon: Terminal },
          { id: 'rpi', label: 'Raspberry Pi', Icon: Cpu },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id as 'win' | 'lin' | 'rpi')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
              tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'win' && (
        <div className="space-y-8">
          <section>
            <h2 className="text-2xl font-extrabold tracking-tight mb-3">
              {es ? 'Control del servicio y scripts dedicados' : 'Service control & dedicated scripts'}
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              {es
                ? 'El instalador oficial de Windows registra el relay como la Tarea Programada «eQSO Relay CB» y genera scripts dedicados en C:\\eqso-relay\\. Usa esa tarea o el script de parada dedicado para detenerlo limpiamente (no Stop-Service ni NSSM).'
                : 'The official Windows installer registers the relay as Scheduled Task "eQSO Relay CB" and creates dedicated helper scripts in C:\\eqso-relay\\. Use the Scheduled Task or dedicated stop script to stop it cleanly (not Stop-Service or NSSM).'}
            </p>
            <CodeBlock
              lang={lang}
              label="PowerShell"
              code={'# Parar y arrancar el relay\nStop-ScheduledTask -TaskName "eQSO Relay CB"\nStart-ScheduledTask -TaskName "eQSO Relay CB"\n\n# Ver logs en directo\nGet-Content "C:\\eqso-relay\\relay-CB.log" -Wait -Tail 30'}
            />
            <ul className="space-y-2 text-sm text-muted-foreground mt-4">
              <li className="flex gap-2.5">
                <Wrench className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong className="text-foreground">{es ? 'DirectShow + FFplay/SDL:' : 'DirectShow + FFplay/SDL:'}</strong>{' '}
                  {es
                    ? 'en Windows la captura usa captureFormat: "dshow" y la reproducción usa playbackFormat: "ffplay" (no wasapi). El relay resuelve automáticamente nombres de dispositivos con acentos (como Micrófono / MicrÃ³fono).'
                    : 'on Windows, capture uses captureFormat: "dshow" and playback uses playbackFormat: "ffplay" (not wasapi). The relay automatically resolves accented device names across Windows code pages.'}
                </span>
              </li>
              <li className="flex gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong className="text-foreground">{es ? 'Bloqueo de instancia única:' : 'Single-instance lock:'}</strong>{' '}
                  {es
                    ? 'el daemon bloquea CB.json para que no arranquen dos copias a la vez sobre el mismo puerto COM. Si hubo un cierre brusco, el bloqueo huérfano se limpia solo al comprobar que el PID anterior ya no existe.'
                    : 'the daemon locks CB.json so two copies never fight over the same COM port. After a crash, stale locks recover automatically once the previous PID is gone.'}
                </span>
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-extrabold tracking-tight mb-3">
              {es ? 'Convivencia con el cliente clásico eQSO 1.13 en el mismo PC' : 'Coexisting with classic eQSO 1.13 on the same PC'}
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              {es
                ? 'Puedes ejecutar el Relay Daemon y el cliente clásico eQSO 1.13 a la vez siempre que no compartan tarjeta de sonido, puerto COM ni indicativo:'
                : 'You can run the Relay Daemon and the classic eQSO 1.13 client side by side as long as they never share a sound card, COM port, or callsign:'}
            </p>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-secondary text-secondary-foreground">
                  <tr>
                    <th className="text-left p-3">{es ? 'Programa' : 'Application'}</th>
                    <th className="text-left p-3">{es ? 'Audio' : 'Audio device'}</th>
                    <th className="text-left p-3">{es ? 'Puerto serie' : 'Serial port'}</th>
                    <th className="text-left p-3">{es ? 'Indicativo' : 'Callsign'}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t bg-card">
                    <td className="p-3 font-semibold">Relay Daemon</td>
                    <td className="p-3 text-muted-foreground">Sound Blaster Play! 3 (USB)</td>
                    <td className="p-3 font-mono text-primary">COM5 (RTS)</td>
                    <td className="p-3 font-mono">0R-WINPC</td>
                  </tr>
                  <tr className="border-t bg-muted/40">
                    <td className="p-3 font-semibold">eQSO 1.13</td>
                    <td className="p-3 text-muted-foreground">{es ? 'Realtek / audio integrado' : 'Realtek / onboard audio'}</td>
                    <td className="p-3 text-muted-foreground">{es ? 'Ninguno (desactivar RTS/DTR)' : 'None (disable RTS/DTR)'}</td>
                    <td className="p-3 text-muted-foreground">{es ? 'Otro indicativo distinto' : 'Different authorized callsign'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <Callout
              tone="amber"
              title={es ? 'Si eQSO 1.13 ignora la asignación por aplicación de Windows' : 'If eQSO 1.13 ignores per-app Windows audio routing'}
            >
              {es
                ? 'Cierra eQSO 1.13 por completo, ejecuta mmsys.cpl, fija Realtek como dispositivo predeterminado y de comunicación predeterminado (en reproducción y grabación) y vuelve a abrir eQSO 1.13.'
                : 'Close eQSO 1.13 completely, run mmsys.cpl, set Realtek as both Default Device and Default Communication Device (playback and recording), then relaunch eQSO 1.13.'}
            </Callout>
          </section>
        </div>
      )}

      {tab === 'lin' && (
        <div className="space-y-8">
          <section>
            <h2 className="text-2xl font-extrabold tracking-tight mb-3">
              {es ? 'Servicio systemd eqso-relay@CB' : 'systemd service eqso-relay@CB'}
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              {es
                ? 'El instalador deja el demonio como servicio de systemd vinculado a /etc/eqso-relay/CB.json, con arranque automático al encender el equipo.'
                : 'The installer registers the daemon as a systemd unit bound to /etc/eqso-relay/CB.json with automatic start on boot.'}
            </p>
            <CodeBlock
              lang={lang}
              label="bash"
              code={'sudo systemctl enable eqso-relay@CB\nsudo systemctl status eqso-relay@CB --no-pager\nsudo systemctl restart eqso-relay@CB\nsudo journalctl -u eqso-relay@CB -f'}
            />
          </section>

          <section>
            <h2 className="text-2xl font-extrabold tracking-tight mb-3">
              {es ? 'Regla udev para fijar /dev/eqso-ptt' : 'udev rule to pin /dev/eqso-ptt'}
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              {es
                ? 'Si conectas otros dispositivos USB, Linux puede cambiar /dev/ttyACM0 por ttyACM1 al reiniciar. La regla udev fija un nombre estable /dev/eqso-ptt para tu adaptador CH340/CH341:'
                : 'If you plug in other USB devices, Linux may shift /dev/ttyACM0 to ttyACM1 after reboot. The udev rule creates a stable /dev/eqso-ptt symlink for your CH340/CH341 adapter:'}
            </p>
            <CodeBlock
              lang={lang}
              label="/etc/udev/rules.d/99-eqso-ptt.rules"
              code={'SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", SYMLINK+="eqso-ptt"\n# Recargar reglas:\nsudo udevadm control --reload-rules && sudo udevadm trigger\nls -la /dev/eqso-ptt'}
            />
          </section>

          <section>
            <h2 className="text-2xl font-extrabold tracking-tight mb-3">
              {es ? 'Evitar conflictos con brltty y ModemManager' : 'Prevent brltty & ModemManager conflicts'}
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              {es
                ? 'En Ubuntu de escritorio y servidor, brltty o ModemManager suelen secuestrar adaptadores CH340 recién conectados provocando «Device or resource busy». Desactívalos si no los utilizas:'
                : 'On Ubuntu, brltty or ModemManager often grab freshly plugged CH340 adapters, causing "Device or resource busy". Disable them if unused:'}
            </p>
            <CodeBlock
              lang={lang}
              label="bash"
              code={'sudo systemctl stop brltty ModemManager\nsudo systemctl disable brltty ModemManager\nsudo systemctl restart eqso-relay@CB'}
            />
          </section>
        </div>
      )}

      {tab === 'rpi' && (
        <div className="space-y-8">
          <section>
            <h2 className="text-2xl font-extrabold tracking-tight mb-3">
              {es ? 'Nodo CB27 autónomo 24/7 en Raspberry Pi' : '24/7 autonomous CB27 node on Raspberry Pi'}
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              {es
                ? 'Raspberry Pi OS (Debian ARM) utiliza exactamente el mismo instalador, la misma configuración /etc/eqso-relay/CB.json y el mismo servicio systemd que Ubuntu. Es la opción más práctica y silenciosa para dejar un radioenlace CB encendido todo el año.'
                : 'Raspberry Pi OS (Debian ARM) uses the exact same installer, /etc/eqso-relay/CB.json config, and systemd service as Ubuntu. It is the quietest, lowest-power way to run a CB radio link year-round.'}
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-lg border bg-card p-5">
                <div className="flex items-center gap-2 font-bold mb-2">
                  <Usb className="w-4 h-4 text-primary" />
                  {es ? 'Alimentación USB estable' : 'Stable USB power'}
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {es
                    ? 'Usa la fuente de alimentación oficial (5 V / 3 A o superior). Una fuente justa provoca microcortes en la tarjeta de sonido USB o reinicios del adaptador CH340 cuando la emisora transmite.'
                    : 'Use an official stable power supply (5 V / 3 A or higher). Under-voltage causes USB sound-card dropouts or CH340 resets right when the CB radio transmits.'}
                </p>
              </div>
              <div className="rounded-lg border bg-card p-5">
                <div className="flex items-center gap-2 font-bold mb-2">
                  <Cable className="w-4 h-4 text-primary" />
                  {es ? 'Red y reconexión automática' : 'Network & auto-reconnect'}
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {es
                    ? 'Siempre que puedas, conecta la Pi por cable Ethernet. Ante un corte del router, el relay reintenta automáticamente entre reconnectMinMs (3 s) y reconnectMaxMs (60 s) y recupera la sesión 0R-* sin intervención.'
                    : 'Prefer wired Ethernet whenever possible. If the router drops, the relay retries automatically between reconnectMinMs (3 s) and reconnectMaxMs (60 s) and takes over the 0R-* session without manual intervention.'}
                </p>
              </div>
            </div>
            <CodeBlock
              lang={lang}
              label={es ? 'Comprobación rápida en Raspberry Pi' : 'Quick Raspberry Pi health check'}
              code={'vcgencmd get_throttled          # Debe devolver 0x0 (sin subtensión)\nsudo systemctl status eqso-relay@CB --no-pager\ncurl http://127.0.0.1:8009/status'}
            />
          </section>
        </div>
      )}
    </div>
  );
}

export function GuideDiagnosticoActualizaciones({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const statusJson = `{
  "connected": true,
  "callsign": "${es ? '0R-TUNOMBRE' : '0R-YOURCALL'}",
  "room": "CB",
  "pttActive": false,
  "rxPackets": 42,
  "txPackets": 15
}`;

  const issues: [string, string, string][] = es
    ? [
        ['RMS fijo en 6–10 y el VOX nunca abre', 'Cable conectado en el jack equivocado o en un puerto combo TRRS sin divisor.', 'Conecta el altavoz de la radio al jack MIC rosa. Si es puerto combo, añade divisor TRRS → 2×TRS.'],
        ['La radio no entra en TX al hablar desde la web', 'Puerto serie ocupado (brltty/ModemManager en Linux o cliente web en Windows) o pin PTT incorrecto.', 'Cierra cualquier otro programa que use el puerto serie. Prueba method: "dtr" o inverted: true en CB.json.'],
        ['El enlace se realimenta al acabar una recepción', 'El eco del altavoz CB o la cola de audio vuelve a disparar el VOX.', 'Sube postRxSuppressMs a 6000–8000 ms y reduce outputGain o el volumen físico de la radio.'],
        ['connected: false en /status', 'Token inválido/revocado o puerto TCP saliente 2172 bloqueado.', 'Comprueba conectividad con nc -zv app.eqsoweb.com 2172 y revisa el campo password en CB.json.'],
        ['Audio saliente muy bajo en la emisora CB', 'outputGain bajo o nivel de salida del sistema operativo bajo.', 'Sube outputGain hacia 1.5–2.0 y revisa alsamixer -c 1 (Linux) o el mezclador de sonido (Windows).'],
      ]
    : [
        ['RMS stuck at 6–10 and VOX never opens', 'Cable plugged into the wrong jack or into a TRRS combo port without a splitter.', 'Plug the radio speaker into the pink MIC jack. On a combo port, add a TRRS → 2×TRS splitter.'],
        ['Radio does not key TX when web users speak', 'Serial port is busy (brltty/ModemManager on Linux or web client on Windows) or wrong PTT pin.', 'Close any other program holding the serial port. Try method: "dtr" or inverted: true in CB.json.'],
        ['Relay loops/re-triggers right after RX ends', 'CB speaker echo or audio tail re-triggers VOX.', 'Raise postRxSuppressMs to 6000–8000 ms and lower outputGain or transceiver volume.'],
        ['connected: false in /status', 'Invalid/revoked token or outbound TCP port 2172 blocked.', 'Test connectivity with nc -zv app.eqsoweb.com 2172 and verify the password field in CB.json.'],
        ['Outgoing audio on CB radio is too quiet', 'Low outputGain or low OS playback mixer level.', 'Raise outputGain toward 1.5–2.0 and check alsamixer -c 1 (Linux) or Windows volume mixer.'],
      ];

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '1. Consola HTTP local de diagnóstico (127.0.0.1:8009)' : '1. Local HTTP diagnostic API (127.0.0.1:8009)'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-3">
          {es
            ? 'Cada nodo expone un pequeño servidor HTTP escuchando únicamente en 127.0.0.1:8009 (no accesible desde Internet) para consultar estado, probar el PTT manual y forzar una reconexión sin reiniciar el sistema:'
            : 'Each node exposes a lightweight HTTP control server bound strictly to 127.0.0.1:8009 (never exposed to the internet) to check status, test manual PTT, and trigger a reconnect:'}
        </p>
        <CodeBlock
          lang={lang}
          label="Terminal / PowerShell"
          code={'# Estado general y contadores TX/RX\ncurl http://127.0.0.1:8009/status\n\n# Probar activación y liberación manual del PTT\ncurl -X POST http://127.0.0.1:8009/ptt/start\ncurl -X POST http://127.0.0.1:8009/ptt/stop\n\n# Forzar reconexión limpia al servidor\ncurl -X POST http://127.0.0.1:8009/reconnect'}
        />
        <CodeBlock lang={lang} label={es ? 'Respuesta esperada de /status' : 'Expected /status response'} code={statusJson} />
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '2. Solución de incidencias por síntoma' : '2. Symptom-based troubleshooting'}
        </h2>
        <div className="space-y-3">
          {issues.map(([sym, cause, fix], i) => (
            <div key={sym} className="rounded-lg border bg-card p-5">
              <div className="flex items-center gap-2 font-mono text-xs text-primary mb-1">
                <Activity className="w-3.5 h-3.5" />
                {es ? `SÍNTOMA 0${i + 1}` : `SYMPTOM 0${i + 1}`}
              </div>
              <div className="font-bold text-base mb-2">{sym}</div>
              <p className="text-sm text-muted-foreground mb-1.5">
                <strong className="text-foreground">{es ? 'Causa probable:' : 'Likely cause:'}</strong> {cause}
              </p>
              <p className="text-sm text-muted-foreground">
                <strong className="text-foreground">{es ? 'Solución:' : 'Fix:'}</strong> {fix}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-extrabold tracking-tight mb-3">
          {es ? '3. Actualizar el nodo sin perder tu CB.json' : '3. Updating your node without losing CB.json'}
        </h2>
        <p className="text-muted-foreground leading-relaxed mb-3">
          {es
            ? 'Tu archivo CB.json vive fuera del repositorio de código (/etc/eqso-relay/CB.json en Linux/Raspi y C:\\eqso-relay\\CB.json en Windows), así que actualizar el daemon no borra tu token ni tu calibración:'
            : 'Your CB.json lives outside the code repository (/etc/eqso-relay/CB.json on Linux/Pi and C:\\eqso-relay\\CB.json on Windows), so updating the daemon preserves your token and calibration:'}
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 font-bold text-sm mb-1">
              <RefreshCw className="w-4 h-4 text-primary" />
              Linux / Ubuntu / Raspberry Pi
            </div>
            <CodeBlock
              lang={lang}
              label="bash"
              code={'cd ~/eqso-linux-client && git pull\npnpm install\npnpm --filter @workspace/relay-daemon run build\nsudo systemctl restart eqso-relay@CB\nsudo journalctl -u eqso-relay@CB -n 30 --no-pager'}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-2 font-bold text-sm mb-1">
              <RefreshCw className="w-4 h-4 text-primary" />
              Windows 10 / 11 (PowerShell Admin)
            </div>
            <CodeBlock
              lang={lang}
              label="PowerShell"
              code={'cd $env:USERPROFILE\\eqso-linux\ngit pull\npnpm install\npnpm --filter "@workspace/relay-daemon" run build\nStop-ScheduledTask -TaskName "eQSO Relay CB"\nStart-ScheduledTask -TaskName "eQSO Relay CB"'}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
