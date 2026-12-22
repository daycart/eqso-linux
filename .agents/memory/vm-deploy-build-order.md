---
name: VM deployment policy and build order
description: El push a main no publica en la VM; se actualiza manualmente desde la propia VM con update.sh.
---

## Regla

El `push` a `main` solo deja el código disponible en GitHub; no considerar
publicada la VM hasta que el usuario ejecute allí
`bash /opt/eqso-asorapa/artifacts/api-server/install/update.sh`.
Aunque exista un workflow de despliegue por push, el SSH de la VM no está
habilitado y ese mecanismo no funciona. No intentar acceder por SSH.

**Why:** El usuario confirmó que siempre actualiza desde la propia VM; el
workflow existente puede dar una falsa impresión de despliegue automático.

**How to apply:** Tras subir cambios, proporcionar el comando local de la VM
y distinguir claramente el estado del repositorio del estado de producción.

## Publicación en GitHub y actualización de la VM

Los workflows de GitHub para `eqsoweb.com` y GitHub Pages siguen publicando
automáticamente desde `main`. El flujo de la VM no se inicia con pushes; la VM
la actualiza el usuario ejecutando `update.sh` desde la propia máquina.

**Why:** El usuario aclaró que el proceso habitual es actualizar todo en GitHub
y ejecutar personalmente `update.sh` en la VM.

**How to apply:** Mantener automáticos los workflows de la web y GitHub Pages.
El workflow de la VM debe quedar solo manual (`workflow_dispatch`); no ejecutar
ni habilitar un despliegue SSH de la VM como consecuencia de un push.

Si se compila manualmente fuera del script, siempre en este orden en la VM:

```bash
BASE_PATH=/ pnpm --filter @workspace/eqso-client run build
pnpm --filter @workspace/api-server run build
sudo systemctl restart eqso.service
```

**Why:** `artifacts/api-server/build.mjs` copia `../eqso-client/dist/public` al directorio de estáticos del servidor. Si el cliente no se recompila primero, el navegador ejecuta el JS antiguo aunque el servidor tenga código nuevo.

**How to apply:** Cualquier cambio en `artifacts/eqso-client/` requiere compilar el cliente explícitamente. El comando `pnpm --filter @workspace/api-server run build` solo no es suficiente.
