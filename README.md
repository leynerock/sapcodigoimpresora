# SAP Código Impresora

Programa pequeño para consultar y actualizar campos en SAP Business One por medio del **Service Layer**, dejando auditoría local de cada cambio exitoso.

El primer caso cubierto es la tabla `RSDATAPSJ` y el campo `U_rslote`, usado como código de impresión.


## Cómo obtener el archivo para usar localmente

GitHub no permite revisar bien archivos binarios `.zip` dentro de un Pull Request. Por eso el ZIP no se sube al PR; se genera localmente con:

```bash
npm run package:local
```

Ese comando crea `DESCARGAR_sap-codigo-impresora-local.zip` en tu carpeta local. También hay una guía corta en `DESCARGAR.md`.

## Qué hace

- Inicia sesión contra `/b1s/v1/Login` usando variables de ambiente.
- Permite consultar un registro de una tabla/entity set del Service Layer.
- Permite actualizar un campo específico, por ejemplo `U_rslote`.
- Guarda auditoría en formato JSON Lines (`data/audit-log.jsonl` por defecto) con usuario, motivo, valor anterior y valor nuevo.
- Incluye una interfaz web simple en `http://localhost:3000`.

## Configuración

> Importante: no guardes contraseñas reales en Git. Usa `.env`, que está ignorado por el repositorio.

1. Copia el ejemplo:

   ```bash
   cp .env.example .env
   ```

2. Edita `.env` con los datos reales:

   ```env
   SAP_SERVICE_LAYER_URL=https://TU_SERVIDOR:50000/b1s/v1
   SAP_COMPANY_DB=TU_COMPANY_DB
   SAP_USERNAME=TU_USUARIO
   SAP_PASSWORD=TU_PASSWORD_REAL
   SAP_TLS_REJECT_UNAUTHORIZED=false
   PORT=3000
   AUDIT_LOG_PATH=./data/audit-log.jsonl
   ```

`SAP_TLS_REJECT_UNAUTHORIZED=false` ayuda cuando el Service Layer usa un certificado interno o self-signed.

## Ejecutar

```bash
npm start
```

Luego abre:

```txt
http://localhost:3000
```


## Descargar / preparar paquete local

Si quieres entregar el programa como un archivo para copiarlo a otra computadora, genera un paquete local:

```bash
npm run package:local
```

Ese comando crea:

- `DESCARGAR_sap-codigo-impresora-local.zip` en tu carpeta local. Este archivo se genera, pero no se versiona en Git.
- `dist/sap-codigo-impresora-local.zip` como copia técnica local dentro de `dist/` si el sistema tiene `zip` disponible.
- `dist/sap-codigo-impresora-local.tar.gz` si no hay `zip` pero sí `tar`.
- `dist/sap-codigo-impresora-local/` como carpeta lista para copiar.

Dentro del paquete vienen estos archivos de arranque:

- `INICIAR_WINDOWS.bat` para Windows.
- `INICIAR_LINUX_MAC.sh` para Linux/macOS.
- `LEEME_LOCAL.md` con instrucciones cortas para el usuario final.

El paquete no incluye `.env` ni auditorías locales; cada instalación debe crear su propio `.env` desde `.env.example`.

## Uso recomendado para RSDATAPSJ / U_rslote

En la pantalla inicial deja estos valores:

- **Tabla / EntitySet:** `RSDATAPSJ`
- **Usar prefijo `U_`:** marcado
- **Campo llave:** `Code`
- **Valor llave:** código del registro que quieres editar
- **Campo a modificar:** `U_rslote`

El programa enviará la operación al entity set `U_RSDATAPSJ`, que es el nombre común expuesto por Service Layer para tablas de usuario de SAP Business One. Si tu Service Layer expone la entidad con otro nombre, desmarca el prefijo automático o escribe directamente el entity set correcto.

## API local

### Probar configuración local

```bash
curl http://localhost:3000/api/health
```

### Login manual

```bash
curl -X POST http://localhost:3000/api/login
```

### Consultar registro

```bash
curl "http://localhost:3000/api/record?table=RSDATAPSJ&keyField=Code&keyValue=CODIGO&fieldName=U_rslote&prependUserTablePrefix=true"
```

### Actualizar campo

```bash
curl -X PATCH http://localhost:3000/api/field \
  -H "Content-Type: application/json" \
  -d '{
    "table": "RSDATAPSJ",
    "prependUserTablePrefix": true,
    "keyField": "Code",
    "keyValue": "CODIGO",
    "fieldName": "U_rslote",
    "newValue": "NUEVO-CODIGO-IMPRESION",
    "requestedBy": "Luis Ortiz",
    "reason": "Corrección de código de impresión"
  }'
```

## Auditoría

Cada cambio exitoso genera una línea JSON en `data/audit-log.jsonl`. Ejemplo:

```json
{"timestamp":"2026-06-01T00:00:00.000Z","action":"UPDATE_FIELD","requestedBy":"Luis Ortiz","reason":"Corrección","table":"RSDATAPSJ","entitySet":"U_RSDATAPSJ","keyField":"Code","keyValue":"CODIGO","effectiveCode":"CODIGO","fieldName":"U_rslote","oldValue":"ANTERIOR","newValue":"NUEVO","status":"SUCCESS"}
```

También puedes verla desde:

```txt
http://localhost:3000/api/audit
```

## Validaciones de seguridad

- Los nombres de tabla, campo y llave solo aceptan letras, números y `_`.
- La contraseña real debe vivir en `.env`, no en archivos versionados.
- La auditoría local queda fuera de Git por `.gitignore`.
