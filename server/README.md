# Servicio Soberano de Autenticación Multifactorial (on-prem)

Servicio Node independiente que genera semillas, valida códigos TOTP y emite sesiones firmadas con claves generadas en la propia infraestructura. No usa bases de datos administradas, proveedores de identidad ni servicios en la nube.

## Arranque

```bash
npm install
npm run server:keys     # opcional: Genera AES-256 + Ed25519 en server/.keys (modo 600)
npm run server          # http://0.0.0.0:8787
```

Verificación rápida:

```bash
curl http://localhost:8787/health
```

Variables de entorno (todas opcionales):

| Variable | Default | Uso |
|---|---|---|
| `HOST` / `PORT` | `0.0.0.0` / `8787` | Escucha del servicio |
| `KEYS_DIR` | `server/.keys` | Clave maestra AES-256 y par Ed25519 |
| `DATA_DIR` | `server/.data` | Estado cifrado y registro de auditoría |
| `ADMIN_TOKEN` | vacío | Token para `GET /api/audit` y, si no hay `BACKUP_TOKEN`, para la bóveda |
| `BACKUP_TOKEN` | vacío | Token propio para `PUT/GET /api/backup`; el cliente acepta cualquiera de los dos tokens |
| `ALLOWED_ORIGIN` | `http://localhost:8081` | Origen CORS permitido |
| `PUBLIC_URL` | vacío | URL pública incrustada en los QR de integración; si está vacía se toma del `Host` de la petición |
| `JWT_TTL_SEC` | `300` | Caducidad del JWT |

## API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Estado del servicio (sin datos sensibles) |
| `GET` | `/api/public-key` | Clave pública Ed25519 (`kid`, `pem`) para que plataformas propias verifiquen los JWT sin proveedores externos |
| `POST` | `/api/enroll` | `{ alias, issuer? }` → `{ accountId, uri, issuer, algorithm, period, digits }`. La semilla se entrega **una sola vez** y se guarda cifrada con AES-256-GCM. |
| `POST` | `/api/integrations/enroll` | Requiere `x-admin-token`. `{ alias, issuer? }` → `{ accountId, uri, issuer, qr, serverUrl, ... }`. Igual que `/api/enroll`, pero la URI incluye `x-llave-server` y `x-llave-account`, y `qr` es un SVG en data-URI listo para mostrar a la app. |
| `POST` | `/api/verify` | `{ accountId, code, deviceId }` → `200` con JWT, o `401`, `409` (replay) y `423` (riesgo). |
| `POST` | `/api/session` | `{ token }` → valida firma Ed25519, `exp` y `scope`. |
| `PUT` | `/api/backup` | Requiere `x-backup-token` o `x-admin-token`. `{ accountId, deviceId, backup }` guarda el JSON cifrado de Llave como blob opaco. |
| `GET` | `/api/backup?accountId=...` | Devuelve `{ backup, createdAt }`. El `deviceId` es opcional: la clave es el `accountId`, para recuperar tras reinstalar. |
| `GET` | `/api/audit` | Requiere cabecera `x-admin-token`. Eventos con aliases, IPs e ids seudonimizados. |

Ejemplo completo:

```bash
# 1. Inscribir (guarda la uri devuelta)
curl -s -X POST http://localhost:8787/api/enroll \
  -H 'Content-Type: application/json' -d '{"alias":"Banco VE"}'

# 2. Calcular el código actual con la semilla de la uri (SHA256, 30 s, 6 dígitos)
#    En la app: Ajustes → Servicio soberano → Validar código actual

# 3. Validar y obtener JWT
curl -s -X POST http://localhost:8787/api/verify \
  -H 'Content-Type: application/json' \
  -d '{"accountId":"<id>","code":"<codigo>","deviceId":"movil-1"}'
```

También puedes hacer todo desde la app: **Ajustes → Servicio soberano (servidor)**.

### Integración con una plataforma (como hace GitHub)

La plataforma que quiera usar Llave como segundo factor debe llamar al endpoint protegido, no pedirle al usuario que escriba la URL del servidor:

```bash
curl -s -X POST http://127.0.0.1:8787/api/integrations/enroll \
  -H 'Content-Type: application/json' \
  -H 'x-admin-token: demo-token' \
  -d '{"alias":"Banco demo","issuer":"Banco de Venezuela"}'
```

Respuesta (resumida):

```json
{
  "accountId": "3456cb5e37cf9d01d32f7293",
  "issuer": "Banco de Venezuela",
  "uri": "otpauth://totp/Banco%20de%20Venezuela:Banco%20demo?secret=...&issuer=Banco%20de%20Venezuela&algorithm=SHA256&x-llave-server=http%3A%2F%2F127.0.0.1%3A8787&x-llave-account=3456cb5e37cf9d01d32f7293",
  "qr": "data:image/svg+xml;base64,...",
  "serverUrl": "http://127.0.0.1:8787"
}
```

La plataforma muestra `qr` en su página de configuración 2FA. El usuario pulsa **“+”** en Llave y escanea: la app guarda el secreto cifrado, toma `serverUrl` y `accountId` de la URI y aplica el color/icono local según `issuer` (por ejemplo, `Banco de Venezuela`). No hay consulta a Internet ni descarga de logos. Después, en cada login, la plataforma envía el código a `/api/verify` con ese `accountId` y consume el JWT (o lo verifica con `/api/public-key`).

En producción define `PUBLIC_URL=https://auth.tu-dominio.ve` para que el QR no quede apuntando a un `Host` interno.

### Bóveda de respaldos cifrados

La app exporta un JSON `llave-backup` v1 cifrado con una clave derivada del PIN. El servidor solo comprueba la cabecera (`format` y `version`) y guarda el blob sin descifrarlo:

```bash
# Subir (el contenido de backup es el JSON generado por la app)
curl -s -X PUT http://localhost:8787/api/backup \
  -H 'Content-Type: application/json' \
  -H 'x-backup-token: cambia-este-secreto' \
  -d '{"accountId":"3456cb5e37cf9d01d32f7293","deviceId":"movil-1","backup":"{\"format\":\"llave-backup\",\"version\":1,...}"}'

# Bajar (deviceId opcional)
curl -s -H 'x-backup-token: cambia-este-secreto' \
  'http://localhost:8787/api/backup?accountId=3456cb5e37cf9d01d32f7293'
```

El límite de cuerpo para este endpoint es 256 KB (configurable con `BACKUP_MAX_BYTES`). Se guardan como máximo 50 bóvedas, se registran `backup_upload`/`backup_download` en la auditoría y la clave interna es un HMAC del `accountId`. El PIN nunca llega al servidor; quien conozca el token puede reemplazar el blob, así que debe ser un secreto de administración.

## Seguridad implementada

- **Semillas CSPRNG** de 32 bytes (`node:crypto`) para HMAC-SHA256.
- **Cifrado en reposo** AES-256-GCM con clave maestra local e IV aleatorio por registro.
- **JWT EdDSA (Ed25519)** con `kid`, `iat`, `exp`, `jti` y `scope=mfa`; firma verificada en cada sesión.
- **Anti-replay**: el paso TOTP ya consumido se bloquea durante 2 períodos.
- **Rate limiting** global, por IP seudonimizada y por cuenta (ventana deslizante).
- **IA local**: regresión logística con 6 señales (ráfaga, horario, dispositivo nuevo, orígenes, deriva, tasa de fallos) entrenada al arrancar; bloquea patrones con `423` y explica motivos.
- **Seudonimización**: IP, alias e ids se guardan como HMAC-SHA256 truncado con la clave maestra; el audit.log nunca contiene datos en claro.
- **Cabeceras**: `no-store`, `nosniff`, `X-Frame-Options: DENY`, CSP, `Referrer-Policy` y `Permissions-Policy`.
- **Validación estricta** de cuerpo (8 KB; 256 KB solo en `/api/backup`), formatos y longitud antes de cualquier operación; comparaciones en tiempo constante.
- **Bóveda opaca**: el respaldo se guarda tal cual, cifrado en el teléfono con PBKDF2 + AES-GCM; ni el PIN ni las semillas pasan por el servidor.

## Producción

Este servicio escucha HTTP para el desarrollo local con Expo Go. En producción:

1. Termina TLS en un reverse proxy propio (nginx/Caddy) con certificado nacional o interno.
2. Coloca el servicio detrás de un firewall/WAF para defender contra DDoS de red (el rate limiting de aplicación es una segunda capa, no la primera).
3. Sirve `server/.keys/` desde disco cifrado o módulo HSM; no lo incluyas en copias sin cifrar.
4. Define `ADMIN_TOKEN` y `BACKUP_TOKEN` con secretos largos y restringe `/api/audit` y `/api/backup` a la red de administración. La bóveda no compensa un token filtrado: protégelo como una clave más.

## Pruebas

```bash
npm test    # incluye server/*.test.ts (flujo HTTP, QR, token de servicio y bóveda de respaldos)
```
