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
| `ADMIN_TOKEN` | vacío | Token para `GET /api/audit` (si está vacío, el endpoint está cerrado) |
| `ALLOWED_ORIGIN` | `http://localhost:8081` | Origen CORS permitido |
| `JWT_TTL_SEC` | `300` | Caducidad del JWT |

## API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Estado del servicio (sin datos sensibles) |
| `GET` | `/api/public-key` | Clave pública Ed25519 (`kid`, `pem`) para que plataformas propias verifiquen los JWT sin proveedores externos |
| `POST` | `/api/enroll` | `{ alias }` → `{ accountId, uri, algorithm, period, digits }`. La semilla se entrega **una sola vez** y se guarda cifrada con AES-256-GCM. |
| `POST` | `/api/verify` | `{ accountId, code, deviceId }` → `200` con JWT, o `401`, `409` (replay) y `423` (riesgo). |
| `POST` | `/api/session` | `{ token }` → valida firma Ed25519, `exp` y `scope`. |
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

## Seguridad implementada

- **Semillas CSPRNG** de 32 bytes (`node:crypto`) para HMAC-SHA256.
- **Cifrado en reposo** AES-256-GCM con clave maestra local e IV aleatorio por registro.
- **JWT EdDSA (Ed25519)** con `kid`, `iat`, `exp`, `jti` y `scope=mfa`; firma verificada en cada sesión.
- **Anti-replay**: el paso TOTP ya consumido se bloquea durante 2 períodos.
- **Rate limiting** global, por IP seudonimizada y por cuenta (ventana deslizante).
- **IA local**: regresión logística con 6 señales (ráfaga, horario, dispositivo nuevo, orígenes, deriva, tasa de fallos) entrenada al arrancar; bloquea patrones con `423` y explica motivos.
- **Seudonimización**: IP, alias e ids se guardan como HMAC-SHA256 truncado con la clave maestra; el audit.log nunca contiene datos en claro.
- **Cabeceras**: `no-store`, `nosniff`, `X-Frame-Options: DENY`, CSP, `Referrer-Policy` y `Permissions-Policy`.
- **Validación estricta** de cuerpo (8 KB máximo), formatos y longitud antes de cualquier operación; comparaciones en tiempo constante.

## Producción

Este servicio escucha HTTP para el desarrollo local con Expo Go. En producción:

1. Termina TLS en un reverse proxy propio (nginx/Caddy) con certificado nacional o interno.
2. Coloca el servicio detrás de un firewall/WAF para defender contra DDoS de red (el rate limiting de aplicación es una segunda capa, no la primera).
3. Sirve `server/.keys/` desde disco cifrado o módulo HSM; no lo incluyas en copias sin cifrar.
4. Define `ADMIN_TOKEN` con un secreto largo y restringe `/api/audit` a la red de administración.

## Pruebas

```bash
npm test    # incluye server/server.test.ts: enroll → verify → replay → session → audit
```
