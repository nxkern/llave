# Matriz de cumplimiento — Servicio Soberano de Autenticación Multifactorial

Versión del proyecto: 1.0.1 · Pliego: Comité Organizador – Mincyt

> Estado: **implementado y verificado localmente**. Los ítems marcados con ⚠️ requieren
> configuración de despliegue (HTTPS/WAF) y no son responsabilidad del código de la app.

## 1. Buenas prácticas, limpieza y seguridad (7/7)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 1 | Código modular y fuertemente tipado | ✅ | `src/core/`, `src/storage/`, `src/screens/`, `server/`; `npm run typecheck` |
| 2 | Criptografía verificada con vectores oficiales | ✅ | `npm test`: RFC 2104/2202, 2898/6070, 4231 y 6238 (SHA-1/256/512) |
| 3 | Secretos fuera del repositorio | ✅ | `server/.keys/` y `server/.data/` en `.gitignore`, claves con permisos 0600 |
| 4 | Validación estricta de entradas | ✅ | `server/index.ts`: `alias`, `accountId`, `code`, tamaño máximo de cuerpo 8 KB |
| 5 | Cabeceras de seguridad HTTP | ✅ | `nosniff`, `DENY`, `no-referrer`, CSP, `no-store`, Permissions-Policy |
| 6 | Comparaciones en tiempo constante | ✅ | `constantTimeEqual`, `verifyTotp`, token de administración |
| 7 | Sin dependencias de servicios extranjeros | ✅ | Criptografía local (`@noble/*`), servidor propio, sin SDK de terceros |

## 2. Ejecución técnica y funcionalidad (4/4)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 8 | Generación y verificación TOTP | ✅ | `totp()` con SHA-1, SHA-256 y SHA-512; `verifyTotp()` con ventana ±1 |
| 9 | Sincronización de deriva temporal | ✅ | El servidor devuelve `driftSteps` y la app corrige `offsetSec` |
| 10 | Mitigación de replay | ✅ | Caché de pasos ya usados (TTL 2×período), `409 token_replayed` |
| 11 | Tokens firmados y sesión | ✅ | JWT EdDSA con claves locales, `exp`, `jti`, `scope`, `/api/session` y `/api/public-key` para que plataformas propias verifiquen la firma |

## 3. Uso e integración de Inteligencia Artificial (3/3)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 12 | Modelo local de riesgo | ✅ | `src/core/risk.ts`: regresión logística con 6 señales y explicación de motivos |
| 13 | Entrenamiento soberano | ✅ | `trainRiskModel()` (descenso de gradiente) + `sovereignRiskModel()` |
| 14 | Integración en la decisión | ✅ | `/api/verify` calcula riesgo y bloquea patrones con `423 risk_blocked` |

## 4. Impacto y viabilidad (3/3)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 15 | Infraestructura propia | ✅ | Servidor Node sin bases de datos ni servicios administrados |
| 16 | Ejecución reproducible | ✅ | `npm install`, `npm run server`, `npx expo start -c --tunnel ngrok` |
| 17 | Operabilidad y auditoría | ✅ | `GET /api/audit` protegido; `server/.data/audit.log` con datos seudonimizados |

## 5. Innovación y creatividad (3/3)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 18 | IA sin telemetría | ✅ | El modelo corre en el servidor propio; no envía datos a ningún proveedor |
| 19 | Doble capa de cifrado en reposo | ✅ | AES-256-GCM de la app sobre el almacén seguro del sistema, más respaldo cifrado versionado y bóveda on-prem opaca; PBKDF2 asíncrono con barra de progreso, manejo de errores y cerrojo que impide superponer exportaciones |
| 20 | Bucle de corrección de reloj | ✅ | Servidor detecta deriva y app la aplica automáticamente |

## 6. Diseño y experiencia de usuario (4/4)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 21 | Altura de PIN y bloqueo | ✅ | PIN de 6 dígitos, hash PBKDF2, bloqueo exponencial tras 5 fallos; biometría opcional con Face ID/Touch ID/huella como atajo, PIN como respaldo y sin guardar el PIN en el llavero |
| 22 | Códigos legibles, accesibles y copiables | ✅ | Interfaz renovada con tarjetas, código partido, barra de expiración, avatar por cuenta y copia con un toque; color/icono por emisor desde mapa local; ojito para ocultar códigos sin impedir copiar/generar TOTP; etiquetas explícitas para chips/controles, escalado tipográfico con tope, contraste >=4.5:1 en textos pequeños y área táctil mínima 44 px; con códigos ocultos el lector anuncia "Código oculto" sin exponer el valor; área segura global |
| 23 | Panel de servicio soberano y alta por QR | ✅ | `ServiceScreen`: URL, inscripción, validación, sesión y JSON; `ScanQrScreen` lee `otpauth://` con `expo-camera` y toma `x-llave-server`/`x-llave-account`/`issuer` para aplicar tema local |
| 24 | Fallos visibles | ✅ | Pantalla de error con mensaje y reintento; nunca spinner infinito |

## 7. Presentación (2/2)

| # | Ítem | Estado | Evidencia |
|---|---|---|---|
| 25 | Documentación funcional | ✅ | `README.md`, `server/README.md`, este documento |
| 26 | Guion de demostración | ✅ | Sección "Demo sugerida" más abajo |
| 27 | Verificación reproducible | ✅ | `npm test` (63 pruebas) y `npm run typecheck`; además el panel incluye un diagnóstico RFC 6238 en el propio dispositivo |

## Requisitos transversales del pliego

| Requisito | Estado | Detalle |
|---|---|---|
| CSPRNG para semillas | ✅ | `expo-crypto` en app; `node:crypto` en servidor; 20/32/64 bytes según SHA-1/256/512 |
| Análisis heurístico local de intentos anómalos | ✅ | Ráfagas, horario, dispositivo nuevo, orígenes distintos, deriva |
| Cifrado AES-256 en reposo | ✅ | AES-256-GCM con IV aleatorio y clave local de 32 bytes |
| Respaldo cifrado con PIN | ✅ | `llave-backup` v1, PBKDF2-HMAC-SHA1 con sal y 100 000 iteraciones, AES-GCM; exportar/importar en la app con progreso visible, interfaz bloqueada y cerrojo anti doble tap; bóveda opcional en el servidor |
| Identificación visual del emisor | ✅ | `src/theme.ts` expone un mapa local con bancos venezolanos y plataformas globales con 2FA; color/glifo incluido en Ionicons por `issuer` o alias, sin fetch ni logos remotos; útil también en modo solo app |
| Tema oscuro, claro y adaptativo | ✅ | Tokens por modo en `src/theme/tokens.ts`, provider reactivo en `src/theme/ThemeContext.tsx` y selector en Ajustes → Apariencia; "Sistema" sigue al dispositivo en vivo y la preferencia se guarda localmente sin tocar secretos ni criptografía |
| Animaciones ligeras y accesibles | ✅ | Solo `opacity`/`transform` con `useNativeDriver`, entradas de 180 ms y bucles lentos de fondo; se desactivan con “reducir movimiento” del sistema y no añaden dependencias ni recalculan layout |
| Anti-capturas en el dispositivo | ✅ | `expo-screen-capture`: `FLAG_SECURE` en Android, bloqueo en iOS 13+ y desenfoque del app switcher; indicador de estado en la pantalla principal |
| Replay attacks | ✅ | Bloqueo del paso ya consumido dentro de la ventana |
| OWASP: sesiones y endpoints | ✅ | JWT con expiración, control de acceso a auditoría, cabeceras, rate limit |
| OWASP Top 10: validación / DoS | ✅ | Validación de tipos y formatos, límite de cuerpo, ventanas deslizantes |
| Anonimización de metadatos | ✅ | IP, alias e identificadores se_hashan con HMAC local antes de persistir |
| Cifrado en tránsito | ⚠️ | En desarrollo se usa HTTP local; **en producción exigir HTTPS** en el reverse proxy |
| Protección DDoS a nivel de red | ⚠️ | Rate limiting en aplicación; **requiere WAF/CDN o firewall perimetral** |

## Demo sugerida (5 minutos)

1. `npm test` — mostrar los vectores oficiales y el test end-to-end del servicio.
2. `npm run server` en una terminal (levanta `http://0.0.0.0:8787`).
3. `npx expo start -c --tunnel ngrok` y abrir la app en el teléfono con Expo Go.
4. Crear PIN en la app → Ajustes → **Servicio soberano**.
5. Escribir la URL del servidor → **Registrar en el servidor** con alias `Banco VE`.
6. Mostrar que el código aparece en la lista principal y que la semilla no volvió a entregarse.
7. **Validar código actual** → responder `200` con JWT, deriva y riesgo.
8. Repetir validación → responder `409 token_replayed`.
9. **Verificar sesión (JWT)** → `200`; `curl http://localhost:8787/api/public-key` y verificar la firma con la clave pública local; manipular el token → `401`.
10. `curl -H 'x-admin-token: ...' http://localhost:8787/api/audit` → evento sin IP ni alias en claro.
11. En el servidor, enviar 6 códigos inválidos seguidos → `423 risk_blocked` con razones del modelo.
12. En el teléfono, intentar capturar la pantalla de códigos (`adb shell input keyevent 120` en Android o **Device → Trigger Screenshot** en iOS) → la imagen sale en blanco/negra y el indicador dice “Capturas bloqueadas”.
13. En **Servicio soberano** guarda el `BACKUP_TOKEN`; luego **Ajustes → Respaldo cifrado → Exportar** con el PIN → compartir/copiar el JSON `llave-backup` v1 y pulsar **Subir a la bóveda soberana**.
14. Mostrar el blob en el servidor (`GET /api/backup?accountId=...`) y comprobar que no aparece ni la semilla ni el PIN; la auditoría registra `backup_upload`.
15. Borrar los datos de la app, crear otro PIN y otro `deviceId`, entrar a **Importar → Bajar de la bóveda soberana**, escribir el PIN original y mostrar la cuenta restaurada sin sobrescribir secretos.

**Variante de integración (estilo GitHub):** en vez del paso 5, la plataforma llama a `POST /api/integrations/enroll` con `x-admin-token` y `issuer` (por ejemplo `Banco de Venezuela` o `GitHub`), muestra el campo `qr` en su página 2FA y el usuario pulsa **“+”** en Llave para escanear. La app configura sola la URL y el `accountId`, y pinta la tarjeta con el color/icono local del emisor; luego la plataforma valida con `/api/verify` o verifica el JWT con `/api/public-key`.

## Comandos de verificación

```bash
npm test              # 63 pruebas, incluye flujo HTTP, QR, anti-capturas, respaldo asíncrono, bóveda, issuers globales, cola de almacenamiento, biometría, accesibilidad, cerrojo anti doble tap, temas y movimiento sutil
npm run typecheck
npm run server:keys   # claves locales AES-256 y Ed25519
npm run server        # servicio on-prem
npx expo-doctor       # 20/20
```
