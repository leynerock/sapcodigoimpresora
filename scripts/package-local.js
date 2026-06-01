const fs = require('node:fs/promises');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const PACKAGE_NAME = 'sap-codigo-impresora-local';
const PACKAGE_DIR = path.join(DIST_DIR, PACKAGE_NAME);
const ROOT_DOWNLOAD_NAME = 'DESCARGAR_sap-codigo-impresora-local.zip';

const COPY_ITEMS = [
  'package.json',
  'README.md',
  '.env.example',
  'src',
  'public',
  'scripts/package-local.js',
];

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function copyItem(relativePath) {
  const from = path.join(ROOT, relativePath);
  const to = path.join(PACKAGE_DIR, relativePath);
  const stat = await fs.stat(from);
  if (stat.isDirectory()) {
    await fs.cp(from, to, { recursive: true });
    return;
  }
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(from, to);
}

async function writeLocalReadme() {
  const content = `# SAP Código Impresora - paquete local\n\nEste paquete contiene el programa listo para ejecutarse en una computadora local con Node.js 18 o superior.\n\n## Pasos rápidos\n\n1. Instala Node.js 18+ si todavía no está instalado.\n2. Copia \`.env.example\` como \`.env\`.\n3. Edita \`.env\` con la URL, compañía, usuario y contraseña reales de SAP Service Layer.\n4. Ejecuta uno de estos archivos:\n   - Windows: doble clic en \`INICIAR_WINDOWS.bat\`.\n   - Linux/macOS: \`./INICIAR_LINUX_MAC.sh\`.\n5. Abre \`http://localhost:3000\`.\n\n## Auditoría\n\nLos cambios exitosos se guardan en \`data/audit-log.jsonl\`. Ese archivo se crea automáticamente en la primera actualización.\n\n## Nota de seguridad\n\nNo compartas tu archivo \`.env\` porque contiene credenciales.\n`;
  await fs.writeFile(path.join(PACKAGE_DIR, 'LEEME_LOCAL.md'), content, 'utf8');
}

async function writeLaunchers() {
  const windows = `@echo off\r\nsetlocal\r\ncd /d "%~dp0"\r\nif not exist .env (\r\n  echo No existe .env. Copiando .env.example a .env...\r\n  copy .env.example .env >nul\r\n  echo Edita el archivo .env con tus datos reales de SAP antes de continuar.\r\n  notepad .env\r\n)\r\necho Iniciando SAP Codigo Impresora...\r\necho Abre http://localhost:3000 en tu navegador.\r\nnode src\\server.js\r\npause\r\n`;

  const unix = `#!/usr/bin/env sh\nset -eu\ncd "$(dirname "$0")"\nif [ ! -f .env ]; then\n  echo "No existe .env. Copiando .env.example a .env..."\n  cp .env.example .env\n  echo "Edita el archivo .env con tus datos reales de SAP y vuelve a ejecutar este script."\n  exit 1\nfi\necho "Iniciando SAP Código Impresora..."\necho "Abre http://localhost:3000 en tu navegador."\nnode src/server.js\n`;

  const windowsPath = path.join(PACKAGE_DIR, 'INICIAR_WINDOWS.bat');
  const unixPath = path.join(PACKAGE_DIR, 'INICIAR_LINUX_MAC.sh');
  await fs.writeFile(windowsPath, windows, 'utf8');
  await fs.writeFile(unixPath, unix, 'utf8');
  await fs.chmod(unixPath, 0o755);
}

function runArchiveCommand(command, args) {
  const result = spawnSync(command, args, {
    cwd: DIST_DIR,
    encoding: 'utf8',
  });
  return {
    ok: result.status === 0,
    output: `${result.stdout || ''}${result.stderr || ''}`.trim(),
  };
}

async function createArchive() {
  const zipPath = path.join(DIST_DIR, `${PACKAGE_NAME}.zip`);
  const tarPath = path.join(DIST_DIR, `${PACKAGE_NAME}.tar.gz`);

  if (await exists(zipPath)) await fs.rm(zipPath);
  if (await exists(tarPath)) await fs.rm(tarPath);

  const zip = runArchiveCommand('zip', ['-qr', `${PACKAGE_NAME}.zip`, PACKAGE_NAME]);
  if (zip.ok) {
    return zipPath;
  }

  const tar = runArchiveCommand('tar', ['-czf', `${PACKAGE_NAME}.tar.gz`, PACKAGE_NAME]);
  if (tar.ok) {
    return tarPath;
  }

  throw new Error(`No se pudo crear ZIP ni TAR.GZ. zip: ${zip.output || 'no disponible'} tar: ${tar.output || 'no disponible'}`);
}

async function main() {
  await fs.rm(PACKAGE_DIR, { recursive: true, force: true });
  await fs.mkdir(PACKAGE_DIR, { recursive: true });

  for (const item of COPY_ITEMS) {
    await copyItem(item);
  }

  await writeLocalReadme();
  await writeLaunchers();
  const archivePath = await createArchive();
  const rootDownloadPath = path.join(ROOT, ROOT_DOWNLOAD_NAME);
  await fs.copyFile(archivePath, rootDownloadPath);

  const relativeArchive = path.relative(ROOT, archivePath);
  const relativeRootDownload = path.relative(ROOT, rootDownloadPath);
  const relativeFolder = path.relative(ROOT, PACKAGE_DIR);

  console.log(`Paquete local creado: ${relativeArchive}`);
  console.log(`Copia visible para descargar: ${relativeRootDownload}`);
  console.log(`Carpeta preparada: ${relativeFolder}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
