# Descargar / generar el programa local

GitHub no permite revisar bien archivos binarios `.zip` dentro de un Pull Request. Por eso el ZIP **no se sube al PR**; se genera localmente con un comando.

## Opción recomendada: generar el ZIP local

Desde la carpeta del proyecto ejecuta:

```bash
npm run package:local
```

Ese comando crea el archivo:

```txt
DESCARGAR_sap-codigo-impresora-local.zip
```

También crea una carpeta lista para copiar en:

```txt
dist/sap-codigo-impresora-local/
```

## Cómo usar el ZIP generado

1. Genera `DESCARGAR_sap-codigo-impresora-local.zip` con `npm run package:local`.
2. Descomprímelo en una carpeta local, por ejemplo `C:\sap-codigo-impresora`.
3. Entra a la carpeta descomprimida.
4. Copia `.env.example` como `.env`.
5. Edita `.env` y coloca tus datos reales de SAP Service Layer.
6. En Windows ejecuta `INICIAR_WINDOWS.bat`.
7. Abre el navegador en `http://localhost:3000`.

## Si necesitas compartirlo con otra persona

Después de correr `npm run package:local`, comparte el archivo generado localmente:

```txt
DESCARGAR_sap-codigo-impresora-local.zip
```

No compartas tu `.env`, porque contiene credenciales.
