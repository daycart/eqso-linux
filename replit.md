# eQSO ASORAPA Linux — Documentación del Proyecto

Puerto completo del sistema eQSO VoIP de radioenlace a Linux, compatible con el cliente Windows eQSO v1.13.
Permite a estaciones CB27 comunicarse por internet a través de salas de voz compartidas.

---

## Contenido

1. [Arquitectura general](#arquitectura-general)
2. [Stack y estructura del monorepo](#stack-y-estructura-del-monorepo)
3. [Puertos y red](#puertos-y-red)
4. [Protocolo TCP eQSO (binario)](#protocolo-tcp-eqso-binario)
5. [Run & Operate (desarrollo)](#run--operate-desarrollo)
6. [Deploy en la VM (asorapa.sytes.net)](#deploy-en-la-vm-asorapasytesnet)
7. [Relay Daemon — nodos de radioenlace](#relay-daemon--nodos-de-radioenlace)
8. [Gotchas y decisiones de arquitectura](#gotchas-y-decisiones-de-arquitectura)
9. [Limitaciones conocidas](#limitaciones-conocidas)
10. [User preferences](#user-preferences)

---

## Arquitectura general

```
 Radio CB ←→ USB soundcard + Serial PTT
      │
      ▼
 Relay Daemon (Node.js, cada nodo)
 artifacts/relay-daemon
      │  TCP :2171
      ▼
┌─────────────────────────────────────────────────────┐
│                  api-server (Node.js)               │
│                                                     │
│  ┌────────────┐  ┌─────────────┐  ┌─────────────┐  │
│  │ TCP Server │  │  WS Bridge  │  │  REST API   │  │
│  │:2171/:8008 │  │    /ws      │  │   /api/*    │  │
│  └─────┬──────┘  └──────┬──────┘  └──────┬──────┘  │
│        └────────────────┼─────────────────┘         │
│                         │                           │
│                  ┌──────▼──────┐                    │
│                  │ RoomManager │                    │
│                  │  (en RAM)   │                    │
│                  └─────────────┘                    │
│                                                     │
│  ┌─────────────────────────────────────────────┐    │
│  │           EqsoProxy (saliente)              │    │
│  │  Browser WS → GSM encode → TCP eQSO externo│    │
│  └─────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────┘
         │ WebSocket /ws
         ▼
  Cliente web React (eqso-client)
  (HTTPS en asorapa.sytes.net)

  Cliente Windows eQSO v1.13
  (TCP :2171 / :8008)
```

**Componentes:**

| Artefacto | Descripción |
|---|---|
| `artifacts/api-server` | Servidor TCP eQSO + API REST + bridge WebSocket |
| `artifacts/eqso-client` | Cliente web React (eQSO ASORAPA) |
| `artifacts/relay-daemon` | Daemon de radioenlace físico (CB + USB soundcard) |

---

## Stack y estructura del monorepo

### Tecnologías

| Componente | Tecnología |
|---|---|
| Monorepo | pnpm workspaces |
| Runtime | Node.js 24, TypeScript 5.9 |
| Framework HTTP | Express 5 |
| WebSocket | `ws` library |
| TCP | Módulo `net` nativo Node.js |
| ORM / DB | Drizzle ORM + PostgreSQL |
| Validación | Zod (`zod/v4`), `drizzle-zod` |
| API Codegen | Orval (desde OpenAPI spec) |
| Build | esbuild (ESM bundle) |
| Codec audio | FFmpeg GSM 06.10 (proceso hijo, streaming) |

### Estructura de carpetas

```
artifacts/
  api-server/          — servidor Node.js (TCP + WS + REST)
  eqso-client/         — web app React + Vite
  relay-daemon/        — daemon de radioenlace físico
  relay-daemon/install/ — scripts e instalador
packages/
  db/                  — schema Drizzle + migraciones
  api-spec/            — contratos OpenAPI
public/                — assets estáticos (mic-worklet.js, etc.)
```

### Variables de entorno requeridas

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Cadena de conexión PostgreSQL |
| `SESSION_SECRET` | Secreto para sesiones HTTP |
| `EQSO_PASSWORD` | Contraseña para clientes TCP Windows |
| `RELAY_TOKENS` | Tokens de autenticación para relay daemons (comma-separated) |
| `EQSO_TCP_PORT` | Puerto TCP eQSO (default: 2171) |
| `SMTP_HOST` | _(Opcional)_ Servidor SMTP para avisos al admin en nuevos registros (p. ej. `smtp.ionos.es`, `smtp.gmail.com`) |
| `SMTP_PORT` | _(Opcional)_ Puerto SMTP (default: `587`; usar `465` para TLS implícito) |
| `SMTP_SECURE` | _(Opcional)_ `true` o `false` (por defecto `true` si el puerto es `465`) |
| `SMTP_USER` | _(Opcional)_ Usuario SMTP (obligatorio si el proveedor requiere autenticación) |
| `SMTP_PASS` | _(Opcional / secreto)_ Contraseña o app password SMTP (en Replit usar Secrets; en la VM, `/etc/eqso-api/env` con `chmod 600`) |
| `MAIL_FROM` | _(Opcional)_ Remitente de los correos (p. ej. `eqsoweb <notificaciones@eqsoweb.com>`; usa `SMTP_USER` si se omite) |
| `ADMIN_NOTIFY_EMAIL` | _(Opcional)_ Email(s) del administrador que recibe avisos de nuevos registros (separados por coma si hay varios) |
| `APP_PUBLIC_URL` | _(Opcional)_ URL pública de la app para el enlace directo del correo (default: `https://app.eqsoweb.com`) |

> **Verificar notificaciones de correo:** en el panel de administración (**Usuarios → Avisos por email**) se muestra el estado de la configuración (qué variables faltan o qué servidor/destinatario está activo) y el botón **Probar envío** para enviar un correo de verificación sin necesidad de registrar un usuario ficticio. También puede probarse desde la VM con `POST /api/admin/email/test` usando un token de administrador.

---

## Puertos y red

### En la VM (asorapa.sytes.net / VirtualBox)

| Puerto externo (router) | Destino interno LAN | Uso |
|---|---|---|
| `asorapa.sytes.net:80` | VM (192.168.1.25):80 | Web cliente HTTP |
| `asorapa.sytes.net:443` | VM (192.168.1.25):443 | Web cliente HTTPS + API REST + WS |
| `asorapa.sytes.net:2172` | VM (192.168.1.25):2171 | TCP eQSO — relay daemons externos y clientes Windows |
| `VM:2171` | — | Puerto TCP eQSO interno (solo LAN / relay local en la VM) |
| `VM:8008` | — | Puerto TCP alternativo ASORAPA-compatible (interno) |
| `VM:8009` | — | HTTP control del relay daemon (localhost only) |

> **Nota de convivencia**: El router NAT expone el puerto **2172** externamente y lo reenvía al puerto **2171** de la VM. El host físico (192.168.1.106) puede convivir usando otros puertos externos sin conflicto.

### Conexiones de los relay daemons

| Ubicación | Conecta a | Puerto externo |
|---|---|---|
| VM (relay local) | `127.0.0.1` | 2171 (interno, sin NAT) |
| Portátil / Raspi / PC externo | `asorapa.sytes.net` | **2172** (NAT → VM:2171) |

---

## Protocolo TCP eQSO (binario)

Protocolo binario propietario obtenido por ingeniería inversa del servidor ASORAPA (`193.152.83.229`).

### Opcodes

| Byte | Nombre | Dirección | Descripción |
|---|---|---|---|
| `0x01` | VOICE | C↔S | Trama de audio GSM (198 bytes de payload = 6 frames × 33 bytes) |
| `0x02` | SILENCE | C→S | Heartbeat de silencio (~150ms). Servidor responde `0x08` si el canal está ocupado |
| `0x06` | PTT_RELEASE_2 | S→C | `[0x06][nameLen][name]` — señal adicional de fin PTT |
| `0x08` | PTT_RELEASE_1 | S→C | 1 byte — fin PTT o canal ocupado |
| `0x09` | PTT_START | C→S | 1 byte — cliente solicita canal |
| `0x0a` | HANDSHAKE | C↔S | 5 bytes. Cliente: `[0x0a][var][0x00 0x00 0x00]`. Servidor: `[0x0a 0xfa 0x00 0x00 0x00]` |
| `0x0b` | SERVER_TEXT | S→C | `[0x0b][len][texto][0x03]` — mensaje de texto del servidor |
| `0x0c` | KEEPALIVE | C↔S | 1 byte — ping/pong, se devuelve tal cual |
| `0x0d` | RELEASE_PTT | C→S | 1 byte — cliente suelta el canal |
| `0x14` | ROOM_LIST | S→C | `[0x14][count][0x00 0x00 0x00][len name]*` |
| `0x15` | CLIENT_INFO | C→S | 9 bytes — información de versión (descartado por el servidor) |
| `0x16` | USER_UPDATE | S→C | Evento de usuarios (ver abajo) |
| `0x1a` | JOIN | C→S | `[0x1a][nickLen][nick][roomLen][room][msgLen][msg][pwdLen][pwd][0x00]` |

### Formato USER_UPDATE (0x16)

**Evento único (count=1):**
```
[0x16][0x01][0x00][0x00][0x00][action][0x00][0x00][0x00][nameLen][name]
  + si action=0x00: [msgLen][msg][0x00]
```

**Lista múltiple (count>1):** múltiples entradas concatenadas con mismo prefijo.

### Secuencia de handshake (orden crítico)

```
C→S: HANDSHAKE [0x0a][var][0x00 0x00 0x00]
S→C: HANDSHAKE [0x0a 0xfa 0x00 0x00 0x00]
S→C: ROOM_LIST
C→S: CLIENT_INFO
C→S: JOIN
S→C: USER_UPDATE (lista de usuarios en sala)
S→C: SERVER_TEXT (mensaje de bienvenida)
```

> El handshake acepta `0x78` (Windows v1.13) y `0x82` (proxy interno).

### Modo relay (prefijo `0R-`)

Los relay daemons se identifican con callsign `0R-CALLSIGN` (formato Maidenhead opcional: `0R-IN70WN`).
El servidor los autentica con un token de `RELAY_TOKENS`. El servidor NO devuelve su propio audio al relay emisor (se excluye del broadcast con `excludeId`).

---

## Run & Operate (desarrollo)

```bash
# Typecheck todos los paquetes
pnpm run typecheck

# Build todos los paquetes
pnpm run build

# Generar hooks React Query y schemas Zod desde OpenAPI
pnpm --filter @workspace/api-spec run codegen

# Push schema DB (solo dev)
pnpm --filter @workspace/db run push

# Arrancar servidor API en local
pnpm --filter @workspace/api-server run dev
```

---

## Deploy en la VM (asorapa.sytes.net)

El servicio `eqso.service` (systemd) sirve los estáticos del cliente React desde
`artifacts/api-server/dist/public`. **nginx NO es el servidor de estáticos** — hace
reverse proxy a Node.js (puerto 8080). Para actualizar el cliente:

```bash
cd /opt/eqso-asorapa
git pull
BASE_PATH=/ pnpm --filter @workspace/eqso-client run build
sudo cp -r artifacts/eqso-client/dist/public/* artifacts/api-server/dist/public/
sudo find artifacts/api-server/dist/public/assets/ -name "*.js" -not -name "index-<NEWHASH>.js" -delete
sudo systemctl restart eqso.service
```

Para actualizar el servidor API + relay daemon:
```bash
cd /opt/eqso-asorapa
git pull
pnpm install
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/relay-daemon run build
sudo systemctl restart eqso.service
sudo systemctl restart eqso-relay@CB
```

**nginx** — evitar caché del navegador en `index.html`:
```nginx
location = /index.html {
    add_header Cache-Control "no-store, no-cache, must-revalidate";
}
```

---

## Relay Daemon — nodos de radioenlace

### Concepto

Cada nodo de radioenlace es una instancia del relay daemon conectada a una radio CB física vía:
- **USB soundcard** (audio): captura voz de la radio → sala eQSO / reproduce sala eQSO → radio
- **Cable serie USB** (PTT): activa RTS/DTR para que la radio emita en RF

El daemon hace VOX automático: detecta audio de la radio y abre el canal sin intervención humana.

### Backends de audio

| Backend | Plataforma | Configuración |
|---|---|---|
| `alsa` (default) | Linux, Raspberry Pi | `captureDevice: "plughw:X,0"` |
| `ffmpeg` | Windows, Linux sin ALSA | `captureDevice: "USB Audio Device"`, `captureFormat: "dshow"`, `playbackFormat: "ffplay"` |

### Instalación en Linux / Raspberry Pi — script automático

Un solo comando instala todo de forma interactiva (pnpm, Node.js, compilación, config y servicio systemd):

Script descargable directamente:

```text
https://github.com/daycart/eqso-linux/raw/refs/heads/main/artifacts/relay-daemon/install/install-relay.sh
```

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/daycart/eqso-linux/main/artifacts/relay-daemon/install/install-relay.sh)
```

O si ya tienes el repo clonado:
```bash
bash artifacts/relay-daemon/install/install-relay.sh
```

El script:
1. Instala `ffmpeg`, `git`, `curl` y `alsa-utils` vía apt si faltan (`aplay`/`arecord`)
2. Instala `pnpm` y `Node.js LTS` en el home del usuario (sin tocar el sistema)
3. Clona o actualiza el repositorio en `~/eqso-linux`
4. Compila el relay daemon
5. Detecta tarjetas de audio USB y puertos serie disponibles
6. Pregunta callsign, sala, servidor, token y dispositivos
7. Crea `/etc/eqso-relay/<SALA>.json` con la configuración
8. Instala y activa el servicio systemd `eqso-relay@<SALA>`

**Instalación manual paso a paso** (si se prefiere):
```bash
git clone https://github.com/daycart/eqso-linux
cd eqso-linux
curl -fsSL https://get.pnpm.io/install.sh | sh -
source ~/.bashrc
pnpm env use --global lts
pnpm install
pnpm --filter @workspace/relay-daemon run build

# Identificar tarjeta USB: aplay -l y arecord -l  →  "plughw:X,0"
# Identificar puerto serie: ls /dev/ttyACM* /dev/ttyUSB*

sudo apt install ffmpeg alsa-utils
sudo mkdir -p /etc/eqso-relay
sudo cp artifacts/relay-daemon/install/config.example.json /etc/eqso-relay/CB.json
sudo nano /etc/eqso-relay/CB.json

# Instalar servicio systemd (ajustar User= y rutas según el equipo)
sudo nano /etc/systemd/system/eqso-relay@.service
sudo systemctl daemon-reload
sudo systemctl enable --now eqso-relay@CB
sudo journalctl -u eqso-relay@CB -f
```

### Configuración mínima (Linux/Raspi)

```json
{
  "callsign": "0R-CALLSIGN",
  "room": "CB",
  "password": "TOKEN-DEL-ADMIN",
  "server": "asorapa.sytes.net",
  "port": 2172,
  "audio": {
    "captureDevice": "plughw:1,0",
    "playbackDevice": "plughw:1,0",
    "vox": true,
    "voxThresholdRms": 1500,
    "voxHangMs": 800,
    "inputGain": 0.3,
    "outputGain": 1.0,
    "postRxSuppressMs": 2500,
    "postTxSuppressMs": 1000
  },
  "ptt": { "device": "/dev/ttyACM0", "method": "rts", "inverted": false }
}
```

### Administrar y actualizar el relay en Linux/Raspberry Pi

Sustituye `CB` por el nombre real de la sala. El servicio se llama
`eqso-relay@<SALA>` y está gestionado por `systemd`.

#### Actualizar el software

Ejecuta estos pasos cuando quieras traer una versión nueva del repositorio:

```bash
cd ~/eqso-linux
git pull
pnpm install
pnpm --filter @workspace/relay-daemon run build
sudo systemctl restart eqso-relay@CB
```

- `cd` entra en la copia local del proyecto.
- `git pull` descarga los cambios publicados en GitHub.
- `pnpm install` instala o actualiza las dependencias necesarias.
- `pnpm ... build` compila el relay daemon que ejecutará systemd.
- `systemctl restart` detiene la versión anterior y arranca la nueva. También
  aplica los cambios realizados en `/etc/eqso-relay/CB.json`.

#### Consultar el estado y los logs

```bash
sudo systemctl status eqso-relay@CB
sudo journalctl -u eqso-relay@CB -f
curl http://127.0.0.1:8009/status
```

- `systemctl status` muestra si está `active (running)`, el PID, el tiempo
  activo y las últimas líneas del servicio. Solo consulta; no cambia nada.
- `journalctl ... -f` muestra el log en tiempo real, incluidos errores de
  audio, conexión, VOX y PTT. Pulsa `Ctrl+C` para dejar de verlo; el relay
  continúa funcionando.
- `curl .../status` consulta el estado HTTP local del daemon, con información
  de conexión y contadores TX/RX. No reinicia ni modifica el servicio.

#### Parar, iniciar y reiniciar

```bash
sudo systemctl stop eqso-relay@CB
sudo systemctl start eqso-relay@CB
sudo systemctl restart eqso-relay@CB
```

- `stop` detiene temporalmente el relay para mantenimiento. El servicio sigue
  instalado; con la unidad actual, una parada manual no provoca un reinicio
  automático.
- `start` arranca un relay que estaba parado, sin recompilar ni modificar la
  configuración.
- `restart` hace `stop` y `start` seguidos. Úsalo después de cambiar el JSON o
  compilar una versión nueva.

Para volver a activar el arranque automático tras reiniciar la Raspberry Pi:

```bash
sudo systemctl enable eqso-relay@CB
```

`enable` no arranca el relay en ese momento; solo lo deja preparado para
iniciarse con systemd en el siguiente arranque. Para activarlo y arrancarlo
inmediatamente se puede usar:

```bash
sudo systemctl enable --now eqso-relay@CB
```

### Instalación en Windows — script automático

La opción recomendada es descargar el ZIP del lanzador de Windows:

```text
https://github.com/daycart/eqso-linux/raw/refs/heads/test/windows-relay-installer/artifacts/relay-daemon/install/install-relay-windows-v1.8.zip
```

Después de extraerlo, abre `install-relay-windows.cmd` con doble clic.

También se puede descargar directamente el archivo CMD:

```text
https://github.com/daycart/eqso-linux/raw/refs/heads/test/windows-relay-installer/artifacts/relay-daemon/install/install-relay-windows.cmd
```

El lanzador:

- Solicita permisos de Administrador automáticamente.
- Usa `install-relay.ps1` si está en la misma carpeta.
- Si se descarga solo, descarga el instalador actual desde GitHub.
- No requiere escribir comandos en PowerShell.

Si el navegador añade `.txt`, activa la visualización de extensiones en el Explorador de archivos y renombra el archivo para que termine exactamente en `.cmd`.

Alternativamente, PowerShell como **Administrador**:

```powershell
irm https://raw.githubusercontent.com/daycart/eqso-linux/main/artifacts/relay-daemon/install/install-relay.ps1 | iex
```

O clonando el repo primero:
```powershell
git clone https://github.com/daycart/eqso-linux
powershell -ExecutionPolicy Bypass -File eqso-linux\artifacts\relay-daemon\install\install-relay.ps1
```

El script:
1. Instala `git`, `Node.js LTS` y `ffmpeg` via `winget` si no están presentes
2. Instala las dependencias del relay mediante `npm`
3. Clona o actualiza el repositorio en `%USERPROFILE%\eqso-linux`
4. Compila el relay daemon (backend `ffmpeg` para Windows)
5. Lista entradas DirectShow, salidas de audio Windows y puertos COM disponibles
6. Pregunta por separado el dispositivo de captura y el de reproducción, además del callsign, sala, servidor, token y PTT
7. Pregunta si la instalación es para un PC físico o una máquina virtual
8. En PC físico ejecuta las pruebas de captura/reproducción y activa el relay automáticamente
9. En máquina virtual omite las pruebas activas y deja el relay detenido y el autoinicio desactivado
10. Genera `C:\eqso-relay\<SALA>.json` como UTF-8 sin BOM, lo valida y no continúa si es incorrecto
11. Registra una **tarea programada de Windows** que inicia el relay al iniciar sesión y se reinicia automáticamente si falla
12. Usa un lanzador oculto (`wscript.exe`) para que el daemon funcione en segundo plano sin dejar una ventana CMD visible

Al comienzo del instalador se elige el tipo de equipo:

- **PC físico**: automatización máxima, prueba ambos dispositivos, arranca el relay y activa el inicio de sesión.
- **Máquina virtual**: modo seguro, no abre los dispositivos de audio, no arranca el relay y deja la tarea desactivada.

En un PC físico se elige `1` para probar captura y reproducción, arrancar el relay y activar el inicio de sesión. En una VM se elige `2`; se detectan los dispositivos, pero no se abren ni se inicia la tarea.

Cuando el relay se inicia mediante la tarea programada no debe quedar ninguna
ventana de CMD en primer plano. Si se abre manualmente
`C:\eqso-relay\start-<SALA>.cmd`, sí es normal que la ventana permanezca
abierta mientras el daemon está funcionando; para ejecutarlo en segundo plano
se debe iniciar la tarea programada.

### Administrar y actualizar el relay en Windows

Sustituye `CB` por el nombre real de la sala. La instalación crea la tarea
programada `eQSO Relay CB`, el archivo de configuración
`C:\eqso-relay\CB.json` y el log `C:\eqso-relay\relay-CB.log`.
El instalador crea el archivo de log antes de arrancar la tarea. El script de
arranque añade una línea de inicio y otra de finalización con el código de
salida; de ese modo también queda registrado un error de Node o de la ruta de
audio.

#### Consultar el log

```powershell
Get-Content "C:\eqso-relay\relay-CB.log" -Wait -Tail 20
```

`Get-Content` muestra las últimas 20 líneas y, gracias a `-Wait`, sigue
mostrando las nuevas líneas en tiempo real. Pulsa `Ctrl+C` para salir de la
vista del log; no detiene el relay.
La sintaxis correcta es `Get-Content "C:\..."`; `Get-C:\...` no es un comando
válido de PowerShell.

Si quieres comprobar si existe el archivo y cuándo se ejecutó la tarea:

```powershell
Test-Path "C:\eqso-relay\relay-CB.log"
Get-ScheduledTaskInfo -TaskName "eQSO Relay CB"
```

`Test-Path` devuelve `True` si el archivo existe. `Get-ScheduledTaskInfo`
muestra la última ejecución y el último código de resultado de la tarea. Si
el log no existe después de instalar, vuelve a ejecutar el instalador
actualizado como Administrador.

#### Parar, iniciar y reiniciar

```powershell
powershell.exe -ExecutionPolicy Bypass -File "C:\eqso-relay\stop-CB.ps1"
Start-ScheduledTask -TaskName "eQSO Relay CB"
powershell.exe -ExecutionPolicy Bypass -File "C:\eqso-relay\stop-CB.ps1"; Start-ScheduledTask -TaskName "eQSO Relay CB"
```

- `stop-CB.ps1` detiene la tarea y también el proceso `node.exe` de esa sala,
  junto con sus procesos de audio FFmpeg/FFplay. La tarea sigue registrada y
  sus archivos no se borran.
- `Start-ScheduledTask` arranca la tarea registrada. Úsalo después de una
  parada manual o para iniciar una instalación hecha en modo máquina virtual.
- La línea con el script de parada y `Start` reinicia completamente el relay.
  Es útil después de modificar el JSON o actualizar el código.

No uses `Stop-ScheduledTask` por sí solo con el lanzador oculto: detiene la
tarea de Windows, pero puede dejar vivo el proceso hijo de Node. En ese caso
la tarea aparece parada mientras el log continúa recibiendo datos.

#### Actualizar el software

La forma recomendada es volver a ejecutar `install-relay-windows.cmd` como
administrador. El lanzador actualiza el repositorio y recompila el daemon.
Después, inicia la tarea si la instalación es para un PC físico.

#### Quitar el arranque automático

```powershell
powershell.exe -ExecutionPolicy Bypass -File "C:\eqso-relay\stop-CB.ps1"
Unregister-ScheduledTask -TaskName "eQSO Relay CB" -Confirm:$false
```

Primero se detiene el daemon y sus procesos de audio. Después,
`Unregister-ScheduledTask` elimina la tarea del Programador de tareas, por lo
que deja de iniciarse automáticamente al iniciar sesión. No borra el JSON,
los logs ni el código descargado. Para volver a registrarla hay que ejecutar
de nuevo el instalador.

### Configuración para Windows

```json
{
  "backend": "ffmpeg",
  "callsign": "0R-CALLSIGN",
  "room": "CB",
  "password": "TOKEN-DEL-ADMIN",
  "server": "asorapa.sytes.net",
  "port": 2172,
  "audio": {
    "captureDevice": "Microphone (USB Audio Device)",
    "playbackDevice": "Speakers (USB Audio Device)",
    "captureFormat": "dshow",
    "playbackFormat": "ffplay",
    "vox": true,
    "voxThresholdRms": 1500,
    "voxHangMs": 800,
    "inputGain": 0.3,
    "outputGain": 1.0,
    "postRxSuppressMs": 2500,
    "postTxSuppressMs": 1000
  },
  "ptt": { "device": "COM3", "method": "rts", "inverted": false }
}
```

> Para listar entradas en Windows: `ffmpeg -list_devices true -f dshow -i dummy`. Para salidas: `Get-PnpDevice -Class AudioEndpoint`. El instalador prueba ambos dispositivos antes de registrar la tarea.

### Referencia completa de parámetros `audio`

| Parámetro | Default | Descripción |
|---|---|---|
| `captureDevice` | `"plughw:1,0"` | Dispositivo de captura ALSA (Linux) o nombre DirectShow (Windows) |
| `playbackDevice` | `"plughw:1,0"` | Dispositivo de reproducción |
| `captureFormat` | _(auto)_ | Solo backend `ffmpeg`: `"dshow"` (Win), `"alsa"`, `"avfoundation"` (Mac) |
| `playbackFormat` | _(auto)_ | Solo backend `ffmpeg`: `"ffplay"` (Windows), `"alsa"`, `"coreaudio"` (Mac) |
| `vox` | `true` | Activar VOX automático |
| `voxThresholdRms` | `800` | Umbral RMS para abrir el canal. Ver logs `[nivel] pico RMS=XXX` para calibrar |
| `voxHangMs` | `800` | Cola del VOX: ms con audio bajo umbral antes de soltar PTT |
| `txGateRms` | `50` | Umbral mínimo de RMS para enviar un paquete (filtra silencio de fondo) |
| `inputGain` | `0.5` | Ganancia de captura (0.1–2.0). Subir si el nivel es bajo; bajar si hay distorsión |
| `outputGain` | `1.0` | Ganancia de reproducción hacia la radio |
| `postRxSuppressMs` | `2500` | Bloqueo VOX tras recibir audio de la sala (anti-feedback de altavoz) |
| `postTxSuppressMs` | `1000` | Bloqueo VOX tras fin de TX propio (anti-eco inmediato). Ver nota abajo |

> **Calibrar `voxThresholdRms`**: observar la línea `[nivel] pico RMS=XXX` en los logs durante silencio y durante transmisión. El umbral debe quedar entre ambos valores (ruido de fondo típico: <200; voz CB: >3000).
>
> **`postTxSuppressMs`**: si el relay retransmite solo justo al soltar el PTT (eco de altavoz que retriggeriza el VOX), subir a 2000–3000 ms. Con antena y altavoz bien separados, 500–1000 ms es suficiente.

### Actualizar config existente desde versiones anteriores

Si ya tienes un `/etc/eqso-relay/CB.json` de antes de Julio 2026, añade estos campos en la sección `audio` para aprovechar los nuevos defaults:

```json
"audio": {
  "voxHangMs": 800,
  "postRxSuppressMs": 2500,
  "postTxSuppressMs": 1000
}
```

Los parámetros que no aparezcan en tu JSON toman el valor del default del código.

### Diagnóstico del relay

```bash
# Estado HTTP (localhost) — muestra txPackets, rxPackets, estado conexión, etc.
curl http://127.0.0.1:8009/status | python3 -m json.tool

# PTT manual (prueba sin radio)
curl -X POST http://127.0.0.1:8009/ptt/start
curl -X POST http://127.0.0.1:8009/ptt/stop

# Forzar reconexión al servidor
curl -X POST http://127.0.0.1:8009/reconnect

# Ver nivel RMS en logs (cada 5s) para calibrar voxThresholdRms
# [nivel] pico RMS=XXX (XX.X dBFS)  VOXumbral=800

# Verificar que txPackets sube al hablar (confirma que el encoder GSM funciona)
watch -n2 'curl -s http://127.0.0.1:8009/status | python3 -m json.tool | grep -E "txPackets|rxPackets|state"'
```

---

## Gotchas y decisiones de arquitectura

### Audio

- **PTT Race Condition**: Audio chunks que llegan antes de `ptt_granted` se bufferean y envían, no se descartan.
- **CM108 USB 8kHz Playback en VirtualBox**: El CM108 no acepta 8kHz en ALSA bajo VirtualBox. `AlsaAudio` hace upsample ×6 (8kHz→48kHz) en Node.js antes de enviar a `aplay`. En hardware real (portátil, Raspi) `plughw` hace la conversión automáticamente.
- **VirtualBox USB Audio Cuts (TX)**: El controlador USB 1.1/2.0 de VirtualBox provoca dropouts ~80-100ms en el stream CM108. **Solución**: cambiar a **xHCI (USB 3.0)** en Configuración → USB de la VM. No intentar frame-hold/concealment por software (la amplitud natural de la voz confunde el detector RMS).
- **Relay Daemon `arecord` stability**: `arecord` puede crashear en VirtualBox. El backoff de 2s y el reinicio automático en `alsa-audio.ts` es crítico.
- **Soft-clipping TX**: `WaveShaperNode` con función `tanh` en el cliente web reemplaza `DynamicsCompressor` para evitar hard clipping severo.
- **PCM to Float32 Normalization**: División fija por `/32768` en lugar de normalización per-packet, evita artefactos de distorsión en pausas.
- **Semi-duplex ALSA**: El CM108 USB no soporta captura y reproducción simultánea en el mismo dispositivo ALSA. `AlsaAudio` / `FfmpegAudio` implementan half-duplex: SIGTERM a `arecord` antes de abrir `aplay`, y viceversa.

### Cliente web

- **PTT Serial Context**: `usePTTSerial` debe ser un React Context compartido (`PTTSerialProvider` en `hooks/PTTSerialProvider.tsx`), no un hook independiente. Si `PTTConfigModal` y `home.tsx` llaman `usePTTSerial()` por separado, cada uno obtiene una instancia diferente — el modal abre el puerto y lo cierra al desmontarse, dejando `home.tsx` con `portRef = null`. El provider mantiene una referencia compartida durante toda la vida de la app.
- **AudioWorklet**: El `mic-worklet.js` implementa anti-aliasing y carry buffer para PCM 8kHz suave, evitando discontinuidades de muestra en PTT.

### Servidor

- **RoomManager unificado**: TCP server, WS bridge y Relay Manager comparten el mismo `RoomManager`. El relay emisor se excluye del broadcast (`excludeId`) para que no reciba su propio eco.
- **GSM Codec**: `GsmEncoder` / `GsmDecoder` (ffmpeg) para cliente web. El relay daemon usa los mismos codecs vía procesos ffmpeg hijo.
- **Handshake flexible**: Acepta `0x78` (Windows v1.13) y `0x82` (proxy interno EqsoProxy).
- **EqsoProxy.sendJoin()**: Bufferiza el paquete JOIN hasta que el handshake con el servidor externo esté completo.
- **InactivityManager**: Detecta silencio por sala (timer configurable, default admin panel). Genera audio WAV → GSM y lo emite como transmisor `SERVIDOR` a todos los clientes.

### Backend ffmpeg multiplataforma

- En Windows, `FfmpegAudio` (`artifacts/relay-daemon/src/ffmpeg-audio.ts`) prioriza el binario de `ffmpeg-static` que ya funcionaba con DirectShow en VirtualBox; `FFMPEG_PATH` queda solo como fallback cuando no existe el binario incluido.
- `main.ts` inyecta el directorio resuelto en `PATH`, pero **solo cuando `backend = "ffmpeg"`**. En Linux/alsa NO se inyecta: el pnpm content-store de `ffmpeg-static` puede carecer de `libgsm` aunque el `/usr/bin/ffmpeg` del sistema sí lo tenga. Inyectarlo siempre lo pondría por delante del sistema y rompería el encoder GSM.
- `gsm-codec.ts` usa `spawn("ffmpeg", ...)` literal (no `ffmpeg-static`). En Linux/alsa encuentra el ffmpeg del sistema; en Windows/ffmpeg-audio, el PATH inyectado por `main.ts` apunta a `ffmpeg-static`.
- Si `backend` no se especifica en el JSON → usa `"alsa"` (comportamiento anterior sin cambios).

### VOX timing — retardo entre transmisiones

El retardo TX→TX está controlado por dos parámetros acumulativos:

| Parámetro config | Descripción | Default |
|---|---|---|
| `voxHangMs` | Cola del VOX: tiempo desde que el audio baja del umbral hasta soltar PTT | 800 ms |
| `postTxSuppressMs` | Bloqueo VOX tras fin de TX propio (anti-eco inmediato) | 1000 ms |
| `postRxSuppressMs` | Bloqueo VOX tras recibir audio de la sala (anti-feedback) | 2500 ms |

- Si el relay empieza a "eco-loopearse" (se oye a sí mismo y retransmite), subir `postTxSuppressMs` a 2000–3000 ms.
- `voxHangMs` por debajo de 500 ms da PTT nervioso si la radio tiene squelch lento.

---

## Limitaciones conocidas

| Limitación | Detalle |
|---|---|
| Sesiones en RAM | Las sesiones de usuario se pierden al reiniciar el servidor |
| Audio requiere HTTPS | `getUserMedia` no disponible en HTTP puro (aviso amarillo en el cliente web) |
| Un transmisor por sala | Canal half-duplex; solo una estación puede transmitir simultáneamente |
| Web Serial solo Chromium | El PTT por puerto serie solo funciona en Chrome/Edge |
| GSM sin VAD | No hay detección de actividad de voz; el cliente envía audio siempre que PTT esté activo |

---

## User preferences

- _Populate as you build_

---

## Changelog

### v1.3 — Julio 2026
- **Fix GsmEncoder en Linux**: `ffmpeg-static` del pnpm store carecía de `libgsm`; se inyectaba en PATH delante del sistema → encoder fallaba silenciosamente con exit 8 (`txPackets=0`). Fix: inyección de PATH condicionada a `backend="ffmpeg"` (solo Windows/macOS).
- **`postTxSuppressMs` configurable**: bloqueo VOX tras TX propio, antes hardcodeado a 5000 ms. Ahora campo en `audio` config (default 1000 ms). Reduce el retardo entre transmisiones de ~6 s a ~1-2 s.
- **`voxHangMs` default ajustado**: 1500 ms → 800 ms. Cola de VOX más corta para CB.

### Relay Daemon — Backend multiplataforma (Junio 2026)
- Nuevo `FfmpegAudio` (`ffmpeg-audio.ts`): backend multiplataforma (Windows/Linux/Raspi/macOS)
- Campo `backend: "alsa" | "ffmpeg"` en config (opcional, default "alsa" — sin cambios en VM)
- Campos `captureFormat` / `playbackFormat` para seleccionar formato ffmpeg por plataforma
- Config de ejemplo para Windows (`install/config-windows.example.json`)

### v1.2 — Abril 2026
- **InactivityManager**: detecta silencio por sala y reproduce aviso de audio (WAV→GSM)
  - Timer por sala configurable (1-120 min), emite como transmisor `SERVIDOR`
- **Admin API inactividad**: `GET/PATCH /api/admin/inactivity`, upload WAV, trigger manual
- **Panel admin** — pestaña "Inactividad": toggle, tiempo configurable, subida WAV, prueba por sala

### v1.1 — Abril 2026
- `PATCH /api/admin/users/:id/relay` — cambiar tipo radio-enlace de un usuario
- Botón "Hacer enlace / Quitar enlace" en panel de admin (color naranja para enlaces)

### v1.0 — Abril 2026
- Servidor TCP eQSO compatible con Windows eQSO v1.13 (ingeniería inversa)
- Cliente web React (eQSO ASORAPA)
- Soporte puertos 2171 (estándar) y 8008 (ASORAPA)
- Handshake flexible: `0x78` (Windows v1.13) y `0x82` (proxy interno)
- Sistema autenticación: registro, aprobación admin, roles (user/admin/relay)
- EqsoProxy: conexión a servidores externos con transcoding GSM↔PCM
- Despliegue en VM Ubuntu + systemd + nginx
