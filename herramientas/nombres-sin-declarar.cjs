// Nombres usados y no declarados en una Edge Function (3-12-2026).
//   node --expose-internals herramientas/nombres-sin-declarar.cjs ruta/index.ts
// Lo llama supabase-deploy.sh antes de subir: un nombre que no existe (un módulo
// que no entró en el empaquetado, una función renombrada) no se ve al arrancar,
// solo cuando una petición llega a esa línea. Usa el analizador (acorn) que trae
// node; análisis sencillo: junta todas las declaraciones del archivo sin distinguir
// ámbito, así que caza lo que no existe en ningún sitio, no un nombre fuera de su ámbito.
const fs = require('fs');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const walk = require('internal/deps/acorn/acorn-walk/dist/walk');
const { stripTypeScriptTypes } = require('node:module');
let src = fs.readFileSync(process.argv[2], 'utf8');
if (process.argv[2].endsWith('.ts')) src = stripTypeScriptTypes(src);
const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
const decl = new Set();
function pat(p) {
  if (!p) return;
  if (p.type === 'Identifier') decl.add(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => pat(q.type === 'RestElement' ? q.argument : q.value));
  else if (p.type === 'ArrayPattern') p.elements.forEach(pat);
  else if (p.type === 'AssignmentPattern') pat(p.left);
  else if (p.type === 'RestElement') pat(p.argument);
}
// Todas las declaraciones del archivo, sin distinguir ámbito: basta para cazar un nombre que no existe en ningún sitio.
walk.full(ast, (n) => {
  if (n.type === 'VariableDeclarator') pat(n.id);
  else if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression') { if (n.id) decl.add(n.id.name); n.params.forEach(pat); }
  else if (n.type === 'ClassDeclaration' && n.id) decl.add(n.id.name);
  else if (n.type === 'CatchClause') pat(n.param);
  else if (n.type === 'ImportSpecifier' || n.type === 'ImportDefaultSpecifier' || n.type === 'ImportNamespaceSpecifier') decl.add(n.local.name);
});
const usados = new Map();
walk.ancestor(ast, {
  Identifier(n, st, anc) {
    const p = anc[anc.length - 2];
    if (!p) return;
    if (p.type === 'MemberExpression' && p.property === n && !p.computed) return;
    if (p.type === 'Property' && p.key === n && !p.computed && p.value !== n) return;
    if ((p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') && p.key === n && !p.computed) return;
    if (p.type === 'LabeledStatement' || p.type === 'BreakStatement' || p.type === 'ContinueStatement') return;
    if (p.type === 'ExportSpecifier' || p.type === 'ImportSpecifier') return;
    if (!decl.has(n.name) && !(n.name in globalThis) && !usados.has(n.name)) usados.set(n.name, n.loc.start.line);
  },
});
const conocidos = new Set(['Deno', 'EdgeRuntime', 'undefined', 'NaN', 'Infinity', 'arguments']);
const faltan = [...usados].filter(([k]) => !conocidos.has(k));
if (faltan.length) { faltan.forEach(([k, l]) => console.log('SIN DECLARAR: ' + k + ' (línea ' + l + ')')); process.exit(1); }
console.log('sin nombres sin declarar (' + decl.size + ' declarados)');
