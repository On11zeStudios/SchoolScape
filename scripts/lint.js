/* Lint mínimo, sem dependências: sintaxe + regras básicas de higiene. */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const sourceDir = path.join(root, 'src');
const failures = [];

const TEXT_EXTENSIONS = new Set(['.md', '.js', '.html', '.json']);
const SKIP_DIRECTORIES = new Set(['node_modules', '.git', 'data']);
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function listJs(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return listJs(full);
        return entry.isFile() && entry.name.endsWith('.js') ? [full] : [];
    });
}

function listTextFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (SKIP_DIRECTORIES.has(entry.name)) return [];
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return listTextFiles(full);
        return entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name)) ? [full] : [];
    });
}

const files = listJs(sourceDir);

for (const file of files) {
    const relative = path.relative(root, file);

    try {
        execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (error) {
        failures.push(`${relative}: erro de sintaxe\n${error.stderr ? error.stderr.toString() : error.message}`);
        continue;
    }

    const source = fs.readFileSync(file, 'utf8');

    if (/^\s*debugger\s*;?\s*$/m.test(source)) {
        failures.push(`${relative}: remova instruções "debugger"`);
    }

    if (/^[ \t]*console\.log\(/m.test(source)) {
        failures.push(`${relative}: evite "console.log" no código de produção`);
    }
}

// Rejeita texto que não seja UTF-8 válido (ex.: Windows-1252 misturado).
const textFiles = listTextFiles(root);
for (const file of textFiles) {
    const relative = path.relative(root, file);
    try {
        utf8Decoder.decode(fs.readFileSync(file));
    } catch {
        failures.push(`${relative}: encoding inválido (esperado UTF-8 sem bytes corrompidos)`);
    }
}

// Garante que todos os scripts carregados pelo index.html existem.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scriptSources = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((match) => match[1]);
for (const src of scriptSources) {
    // Scripts externos (CDN) não são arquivos locais.
    if (/^(https?:)?\/\//.test(src)) continue;
    const target = path.resolve(root, src.replace(/^\.\//, ''));
    if (!fs.existsSync(target)) {
        failures.push(`index.html referencia script inexistente: ${src}`);
    }
}

if (failures.length) {
    console.error(`Lint falhou (${failures.length} problema(s)):`);
    for (const failure of failures) console.error(`- ${failure}`);
    process.exit(1);
}

console.log(
    `Lint OK: ${files.length} arquivo(s) JavaScript, ${scriptSources.length} script(s) do HTML e ${textFiles.length} arquivo(s) de texto em UTF-8.`
);
