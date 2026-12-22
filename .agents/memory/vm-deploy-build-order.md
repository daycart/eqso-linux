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

## Publicaciones de la web

Los cambios exclusivos del sitio informativo pueden publicarse en `main`, pero
no deben iniciar el flujo de despliegue de la VM. El usuario ejecuta
`update.sh` desde la propia VM; no ejecutar ni habilitar un despliegue
automático de la VM como consecuencia de publicar la web.

**Why:** El usuario pidió publicar la web sin activar el flujo de la VM y
confirmó que siempre actualiza esa máquina manualmente.

**How to apply:** Limitar el disparador por push del flujo de VM a los cambios
del servidor, cliente de VM, base de datos y relay. Excluir cambios exclusivos
del sitio web y verificar los flujos iniciados después de cada publicación.

Si se compila manualmente fuera del script, siempre en este orden en la VM:

```bash
BASE_PATH=/ pnpm --filter @workspace/eqso-client run build
pnpm --filter @workspace/api-server run build
sudo systemctl restart eqso.service
```

**Why:** `artifacts/api-server/build.mjs` copia `../eqso-client/dist/public` al directorio de estáticos del servidor. Si el cliente no se recompila primero, el navegador ejecuta el JS antiguo aunque el servidor tenga código nuevo.

**How to apply:** Cualquier cambio en `artifacts/eqso-client/` requiere compilar el cliente explícitamente. El comando `pnpm --filter @workspace/api-server run build` solo no es suficiente.
