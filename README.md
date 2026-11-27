# Llave — Servicio Soberano de Autenticación Multifactorial

**Versión 1.0.1** · Implementación propia de TOTP (RFC 6238) con servicio on-prem, IA local y cero dependencias de autenticación extranjeras.

> No está afiliada a Authy ni copia su marca. Es una implementación abierta pensada para que el ciclo completo de identidad y las semillas permanezcan bajo control nacional e institucional.

## Participantes

- Russmann Libre (Developer)
- Adrialbert Gonzalez (Developer / Graphic designer / QA)
- Francisco Mendoza (Product designer)
- Dylan Marcano (Dev lead / Developer / DevOps)
- Oliver Lanten (Product designer)

## Descripción

Muchos servicios piden un código de doble factor que hoy depende de una app o un SMS de terceros: eso obliga a confiar en una nube ajena y deja el secreto fuera de nuestro control. Llave resuelve eso generando el código directamente en el teléfono, con un PIN local que nunca se guarda y semillas cifradas en el dispositivo. Funciona sin internet; si hace falta validar un código o guardar un respaldo, existe un servidor propio y opcional.

## Arquitectura

```
Teléfono (Expo / React Native)        Servidor propio (Node)
┌────────────────────────────┐        ┌─────────────────────────────┐
│ PIN PBKDF2 + bloqueo       │        │ /api/enroll  → semilla      │
│ TOTP SHA-1/256/512 offline │  HTTP  │ /api/verify  → JWT Ed25519  │
│ AES-256-GCM en reposo      │◄──────►│ /api/session → validar JWT  │
│ Respaldo cifrado con PIN   │        │ /api/backup → bóveda opaca  │
│ Escáner QR (expo-camera)   │        │ /api/integrations/enroll    │
│ Panel "Servicio soberano"  │        │ /api/audit   → seudonimizado│
└────────────────────────────┘        └─────────────────────────────┘
```

La app genera códigos **offline**, y opcionalmente los valida contra el servidor propio para obtener una sesión firmada, corregir deriva de reloj y alimentar el modelo de riesgo.

## Funcionalidades

- **PIN local de 6 dígitos** guardado como hash PBKDF2-HMAC-SHA1 con sal aleatoria; bloqueo exponencial tras 5 fallos. **Biometría opcional** (Face ID, Touch ID o huella) para desbloqueo rápido con `expo-local-authentication`; el PIN sigue siendo el respaldo y Llave no guarda el PIN en el llavero.
- **TOTP estándar**: SHA-1, SHA-256 y SHA-512; 6–8 dígitos; períodos de 15–120 s; ventana de verificación ±1 paso. SHA-1 es el valor por defecto al pegar una clave manual (compatibilidad con apps antiguas); una URI `otpauth://` trae su algoritmo y se respeta.
- **Semillas CSPRNG** de 20/32/64 bytes según SHA-1/SHA-256/SHA-512 (`expo-crypto` en móvil, `node:crypto` en servidor).
- **Cifrado en reposo** AES-256-GCM sobre el almacén seguro del sistema (Keychain / keystore). Web usa `localStorage` **solo para pruebas**.
- **Escáner QR**: la pantalla “+” lee `otpauth://` con la cámara (`expo-camera`); si el QR viene de `/api/integrations/enroll`, configura automáticamente la URL y el `accountId` del servicio. Hay un campo manual como respaldo para web o sin cámara.
- **Respaldo cifrado con PIN**: exporta e importa todas las cuentas en un JSON versionado; la clave AES-256-GCM se deriva del PIN con PBKDF2-HMAC-SHA1 y sal aleatoria. La derivación de 100 000 iteraciones cede turnos al event loop y muestra una barra de progreso que bloquea toda la interfaz, así un doble tap no puede superponer dos exportaciones. Opcionalmente el mismo blob se guarda en una bóveda on-prem: el servidor nunca recibe el PIN ni puede leer las semillas.
- **Iconos y colores por emisor**: mapa local en `src/theme.ts` con bancos venezolanos (Banesco, Banco de Venezuela, Bancamiga, Banco del Tesoro, BNC, BIC y Mercado Pago) y plataformas globales con 2FA (GitHub, GitLab, Discord, Google, Microsoft, Apple, Amazon, Meta, X, Slack, Dropbox, PayPal, Cloudflare, Steam, Figma, Notion, Vercel y otras). Usa glifos incluidos en Ionicons y colores constantes: sin descargar logos ni hacer `fetch` externo. El `issuer` conocido gana sobre el alias; si no está en el mapa se usa el alias y, si tampoco, un tema neutro. Funciona igual usando **solo la app**, sin servidor: se pueden pegar URIs `otpauth://` y exportar/importar el respaldo cifrado por PIN offline.
- **Servicio soberano**: inscripción, verificación, JWT EdDSA con claves locales, anti-replay, rate limiting, auditoría anonimizada e IA de riesgo.
- **Corrección de deriva**: el servidor devuelve `driftSteps` y la app ajusta el reloj automáticamente.
- **Anti-capturas**: al abrir la app se activa `FLAG_SECURE` en Android y el bloqueo de capturas/grabaciones en iOS 13+, más un desenfoque del app switcher en iOS. La pantalla principal muestra el estado real de la protección. En web el navegador no ofrece esta API y la app lo indica.
- **Bloqueo automático** al enviar la app a segundo plano y pantalla de error visible si falla el arranque. Al volver, se puede pedir Face ID/huella solo si el usuario la activó en Ajustes; si falla, se usa el PIN.
- **Interfaz renovada**: fondo con gradiente, tarjetas translúcidas, iconos vectoriales, códigos grandes, panel de ajustes tipo hoja inferior y diálogos propios compatibles con web y móvil (`expo-linear-gradient`, `@expo/vector-icons`, `expo-font`). Incluye ojito para ocultar/mostrar códigos y evitar miradas laterales, sin impedir copiar ni generar el TOTP.
- **Accesibilidad fina**: etiquetas explícitas para chips, botones de desfase y controles críticos; escalado tipográfico con el tamaño del sistema (`useWindowDimensions().fontScale`) y tope para evitar desbordes; contraste reforzado con tokens aditivos para texto pequeño (objetivo >=4.5:1); áreas táctiles mínimas de 44 px. Es una capa offline de interfaz y no cambia la seguridad, la criptografía ni el flujo TOTP. Si los códigos están ocultos, el lector de pantalla anuncia "Código oculto" y nunca expone el valor real.
- **Tema oscuro, claro y adaptativo**: en **Ajustes → Apariencia** eliges **Oscuro**, **Claro** o **Sistema**. El modo "Sistema" sigue la preferencia del dispositivo en vivo; la elección se guarda localmente y se conserva incluso tras borrar todos los datos. Es solo presentación: no altera secretos, TOTP ni el formato del respaldo.
- **Animaciones sutiles**: halos del fondo que respiran muy lentamente, pulsación suave de botones, entrada corta del menú de ajustes, diálogos y barra de carga, y un “pop” mínimo en los puntos del PIN. Solo usan `opacity` y `transform` con `useNativeDriver`: no recalculan layout, no añaden dependencias y se desactivan por completo si el dispositivo tiene activado “reducir movimiento”.
- **Área segura global**: `SafeAreaProvider` envuelve la app y `Background` usa `SafeAreaView`, así el encabezado nunca queda debajo de la barra de notificaciones, el recorte de la cámara o la barra de gestos, en cualquier tamaño de pantalla.

## Alcance

**Implementado en el hackathon:** PIN local con bloqueo, TOTP SHA-1/256/512 sin conexión, cifrado AES-256-GCM, lectura de QR `otpauth://`, respaldo cifrado con barra de progreso y cerrojo contra doble tap, panel de servicio soberano con JWT Ed25519, anti-replay, auditoría y modelo de riesgo local, tema claro/oscuro/sistema y animaciones ligeras.

**Limitaciones y módulos fuera de alcance:** la versión web es solo entorno de prueba (`localStorage`, sin secretos reales); HTTP se usa únicamente en desarrollo y producción exige HTTPS con WAF; no hay recuperación automática si se desinstala la app sin exportar el respaldo; las anti-capturas no protegen contra dispositivos rooteados ni cámaras externas; no hay integración con Google Authenticator, Authy, SMS ni nubes de terceros.

## Requerimientos del sistema

- **Lenguaje y runtime:** Node.js 20+ y npm para el servidor y las herramientas; TypeScript 6.0, Expo SDK 58 y React Native 0.88.1 para la app.
- **Dispositivo:** Expo Go **actualizado**, emulador Android o simulador iOS; teléfono y computadora en la misma Wi-Fi o modo túnel. Permiso de cámara en Expo Go para el escáner QR (opcional; existe entrada manual).
- **Base de datos:** no hay servicio de base de datos externo. El estado cifrado y la auditoría se guardan en archivos locales bajo `server/.data`, y las claves en `server/.keys` con permisos `0600` y excluidas de Git.
- **Contenedores:** el modelo de entrega previsto es una imagen Docker: cada institución la descarga y la hostea en su propia infraestructura para conectar sus servicios al doble factor. Durante el hackathon el servidor se ejecuta directamente con Node (`npm run server`); el empaquetado y publicación de la imagen es el siguiente paso de distribución.
- **Dependencias externas:** bibliotecas abiertas que viajan dentro de la app (`@noble/hashes`, `@noble/ciphers` y módulos `expo-*`). No hay API externa: ni para generar códigos, cifrar, reconocer emisores ni guardar respaldos.

## Instalación y despliegue

1. **Clonar el repositorio:**
   ```bash
   git clone https://gitlab.nube.gob.ve/nxkern/apolo-mobilke.git
   cd apolo-mobilke
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Configurar variables de entorno (opcionales):** se leen del entorno del sistema, sin archivos `.env` versionados. Las principales son `HOST` y `PORT` (por defecto `0.0.0.0:8787`), `KEYS_DIR` y `DATA_DIR` (por defecto `server/.keys` y `server/.data`), y `ADMIN_TOKEN` / `BACKUP_TOKEN` para auditoría y bóveda. Genera tus propios tokens, nunca los subas al repo y consulta el detalle en [`server/README.md`](server/README.md).

4. **Ejecutar la aplicación:** `npm run server` para el servicio propio y `npx expo start -c` para la app móvil (o `npm run web` para probar en navegador). El detalle está en las secciones siguientes.

La distribución prevista del servicio es una imagen Docker: la institución que quiera integrar el doble factor descarga la imagen, la arranca en su infraestructura y apunta sus servicios al endpoint de verificación. Así el despliegue no depende de una nube ajena ni de una base de datos administrada. Hoy la ejecución de referencia es la de Node indicada arriba; el `Dockerfile` y la publicación de la imagen quedan como paso de empaquetado.

### Servidor (validación, JWT, auditoría)

```bash
npm install
npm run server:keys     # opcional: claves locales AES-256 + Ed25519
npm run server          # http://0.0.0.0:8787
# Opcional: habilita la bóveda de respaldos con un token propio
BACKUP_TOKEN=cambia-este-secreto npm run server
```

Ver detalle de API, variables de entorno y despliegue en [`server/README.md`](server/README.md).

### App móvil

```bash
npx expo start -c
```

Escanea el QR con Expo Go. Si el celular usa datos móviles o la red bloquea LAN:

```bash
npx expo start -c --tunnel ngrok
```

> En Expo SDK 58, `--tunnel` solo usa el túnel firmado de Expo y pide `npx expo login`. La variante `--tunnel ngrok` usa `@expo/ngrok`, que ya está instalado como dependencia de desarrollo del proyecto, así que no necesita permisos globales ni `sudo`.

Para conectar la app al servidor, dentro del teléfono usa la IP local de la computadora, por ejemplo `http://192.168.1.10:8787`. En la app: **Ajustes → Servicio soberano (servidor)**. Si usas túnel, el servidor propio debe estar expuesto por HTTPS o detrás de la misma VPN; el túnel de Expo solo expone Metro.

Si la plataforma integrada entrega un QR, no hace falta escribir nada: pulsa **“+”**, escanea y Llave toma el secreto, el algoritmo, la URL del servicio y el `accountId` desde la propia URI. Para probarlo desde la misma PC:

```bash
curl -s -X POST http://127.0.0.1:8787/api/integrations/enroll \
  -H 'Content-Type: application/json' \
  -H 'x-admin-token: demo-token' \
  -d '{"alias":"Banco demo","issuer":"Banco de Venezuela"}'
```

La respuesta trae `uri` y `qr` (SVG en data-URI). El `issuer` opcional viaja dentro del `otpauth://` como parámetro estándar: la app lo lee y aplica el color/icono local correspondiente antes de guardar. Muestra ese QR a la app y después valida con `/api/verify` usando el `accountId` devuelto. Ver el detalle en [`server/README.md`](server/README.md).

Si Expo Go marca el proyecto incompatible, actualiza Expo Go (el proyecto usa SDK 58).

### Web

```bash
npm run web
```

La web usa `localStorage` porque `expo-secure-store` no tiene implementación web: **no guardes secretos reales ahí**.

### Biometría opcional (móvil)

En **Ajustes → Desbloqueo biométrico** puedes activar Face ID, Touch ID o huella si el dispositivo tiene hardware y una biometría enrolada. Es un atajo de desbloqueo: la verificación la hace el sistema operativo, Llave no guarda el PIN en Keychain/keystore y el PIN de 6 dígitos sigue siendo el respaldo. En web o en dispositivos sin biometría, el ajuste aparece desactivado y el acceso sigue siendo por PIN.

### Anti-capturas (móvil)

La protección se activa sola al abrir la app (`src/core/screenGuard.ts`, basado en `expo-screen-capture`, incluido en Expo Go):

- **Android**: `FLAG_SECURE` impide capturas, grabaciones y la miniatura en la lista de apps recientes.
- **iOS 13+**: bloquea capturas y grabaciones; además difumina la vista previa al cambiar de app o abrir el centro de control.
- **Web**: el navegador no expone esta API; la app lo indica en pantalla y sigue sirviendo solo para pruebas.

Para comprobarlo en un emulador Android:

```bash
adb shell input keyevent 120   # intenta tomar captura
```

En iOS Simulator usa **Device → Trigger Screenshot**. En ambos casos la imagen resultante debe quedar en blanco/negra, y la lista principal debe mostrar **“Capturas bloqueadas”**. Si en el teléfono aparece “Anti-capturas: solo en móvil”, actualiza Expo Go a una versión de SDK 58.

### Respaldo cifrado y bóveda soberana

En **Ajustes → Respaldo cifrado**:

1. **Exportar**: escribe tu PIN actual. Se genera `llave-backup` v1 con sal de 16 bytes, 100 000 iteraciones PBKDF2-HMAC-SHA1 y AES-256-GCM; el JWT del servicio queda fuera. Verás una barra de progreso y la pantalla quedará bloqueada mientras se deriva la clave; el bloqueo se aplica en el mismo toque, antes de que React pinte la barra, para que no quede un instante en el que puedas pulsar otro botón. Si algo falla, se muestra el error y puedes reintentar sin que quede una operación a medias. En móvil se abre el menú para compartir el `.json`; en web se muestra el texto para copiar.
2. **Bóveda opcional**: en **Servicio soberano** guarda el `BACKUP_TOKEN` (o el `ADMIN_TOKEN`) y pulsa **Subir a la bóveda soberana**. El servidor guarda el blob tal cual; la clave de la bóveda depende del `accountId`, no del `deviceId`, así que sobrevive a una reinstalación.
3. **Restaurar**: tras reinstalar, elige **Importar**, pulsa **Bajar de la bóveda soberana** (o selecciona/pega el archivo) y escribe el PIN con el que se creó. Las cuentas se fusionan por `id`: las que ya existen no se sobrescriben.

El PIN nunca se envía ni se guarda en el archivo. Un PIN erróneo y un archivo modificado producen el mismo error, para no filtrar cuál falló. La bóveda no sustituye al token: quien tenga el token puede reemplazar el blob cifrado, así que guárdalo como un secreto de administración y protege el endpoint con HTTPS.

## Verificación

```bash
npm test              # 63 pruebas: RFC 2104/2202, 2898/6070, 4231, 6238, cola, flujo HTTP, QR, anti-capturas, respaldo asíncrono, bóveda, issuers, biometría, accesibilidad, cerrojo contra doble tap, temas y movimiento sutil
npm run typecheck
npx expo-doctor       # 20/20
npx expo export --platform android
npx expo export --platform web
```

La matriz completa de cumplimiento del pliego está en [`CUMPLIMIENTO.md`](CUMPLIMIENTO.md).

## Estructura

```
src/core/       SHA-1/256/512, HMAC, PBKDF2, Base32, TOTP, AES-256-GCM, riesgo, PIN, biometría, anti-capturas, respaldo, issuers
src/storage/    secure-store + cifrado local + configuración del servicio + archivos y bóveda de respaldos
src/screens/    PIN, desbloqueo, cuentas, escáner QR, alta de cuenta, panel soberano, respaldo
src/components/ teclado numérico del PIN y diálogos
server/         servicio on-prem: JWT, replay, rate limit, auditoría, IA, QR SVG y bóveda cifrada
test/           pruebas de núcleo y criptografía
server/*.test.ts prueba end-to-end del servicio
```

## Solución de problemas

- **Los códigos no coinciden con otra app**: si pegaste una clave Base32 sin URI, el algoritmo por defecto es SHA-1. Cambia a SHA-256/512 solo si el servicio lo indica. Si usas una URI `otpauth://`, el algoritmo se toma de ella. En **Ajustes → Servicio soberano → Diagnóstico TOTP** puedes ver los vectores RFC 6238 calculados en el propio dispositivo.
- **"Borrar datos" parecía no borrar las claves**: las operaciones de almacenamiento pasan ahora por una cola, así que una escritura pendiente ya no puede recrear `llave.accounts` después del borrado. El borrado también se espera antes de pasar a la pantalla de PIN nuevo.
- **La “x” de una cuenta no hacía nada en web**: `Alert.alert` de React Native Web ignora los botones del diálogo. Ahora el borrado individual y el borrado total usan un modal propio (`ConfirmDialog`) que funciona igual en web y móvil.
- **Semilla SHA-512**: el botón “Generar semilla local” usa ahora 64 bytes cuando el algoritmo elegido es SHA-512 (20 para SHA-1, 32 para SHA-256).

## Notas de seguridad

- El PIN y las comparaciones de códigos usan tiempo constante.
- La semilla entregada por `/api/enroll` se muestra **una sola vez**; después solo existe cifrada.
- HTTP se usa solo en desarrollo local. En producción, exige **HTTPS** en un proxy propio y protege el perímetro con WAF/firewall (ver `server/README.md`).
- `server/.keys/` y `server/.data/` están en `.gitignore`; las claves se crean con permisos `0600`.
- El bloqueo anti-capturas protege el contenido de Llave, pero no puede evitar que un dispositivo **rooteado/jailbreakeado** o una cámara externa registre lo que muestra la pantalla. Es una capa más, no una garantía absoluta.
- Si desinstalas la app sin exportar ni subir el respaldo cifrado, las semillas se pierden: no hay recuperación automática. Es una decisión de soberanía, no un olvido. Con el respaldo y su PIN, la restauración es local o desde la bóveda propia.
