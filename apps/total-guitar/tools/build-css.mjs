/**
 * build-css.mjs — prepara i fogli di stile di Total Guitar a partire da quelli (sorgenti) di Guitar Trainer e TabShelf,
 * che ora stanno in tools/sorgenti/ (trainer.css e tabshelf.css).
 *
 * Total Guitar mostra nella stessa pagina gli esercizi (codice di Guitar Trainer) e la Libreria (codice
 * di TabShelf). I due styles.css hanno alcune classi con lo stesso nome (.toast, .empty, .chips…), quindi:
 *   - trainer.css   = tools/sorgenti/trainer.css; le regole con classi in comune valgono solo
 *                     fuori dalla Libreria (@scope (body:not(.sec-lib)))
 *   - libreria.css  = tools/sorgenti/tabshelf.css; tutto vale solo nella Libreria (@scope (body.sec-lib)),
 *                     :root e body diventano :scope, main diventa .lib-main, @keyframes rinominati lib-*.
 * @scope non aumenta la specificità: le regole restano forti come negli originali.
 *
 * QUANDO RILANCIARLO: dopo ogni modifica a tools/sorgenti/trainer.css o tools/sorgenti/tabshelf.css.
 * Come (serve Node 18+):
 *   cd /tmp && npm i postcss@8
 *   NODE_PATH=/tmp/node_modules node apps/total-guitar/tools/build-css.mjs     (dalla radice della repo)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const postcss = require('postcss');

const here = dirname(fileURLToPath(import.meta.url));
const TRAINER_SRC = join(here, 'sorgenti/trainer.css');
const LIB_SRC = join(here, 'sorgenti/tabshelf.css');
const OUT = join(here, '..');

const HEADER = (src) => `/* FILE GENERATO da apps/total-guitar/tools/build-css.mjs a partire da ${src}.
   Non modificarlo a mano: cambia l'originale e rilancia lo script. */\n`;

/** Classi presenti in entrambi i fogli di stile (calcolate, non scritte a mano). */
function classesOf(css) {
  return new Set((css.match(/\.[a-zA-Z][\w-]*/g) || []).filter((c) => !/^\.\d/.test(c)));
}

const trainerCss = readFileSync(TRAINER_SRC, 'utf8');
const libCss = readFileSync(LIB_SRC, 'utf8');
const libClasses = classesOf(libCss);
const shared = [...classesOf(trainerCss)].filter((c) => libClasses.has(c));
const hasShared = (sel) => shared.some((c) => new RegExp(`\\${c}(?![\\w-])`).test(sel));

/* ------------------------------------------------------------------ trainer.css */
{
  const ast = postcss.parse(trainerCss);
  const guard = () => postcss.atRule({ name: 'scope', params: '(body:not(.sec-lib))' });
  ast.walkRules((rule) => {
    if (rule.parent.type === 'atrule' && rule.parent.name === 'keyframes') return;
    if (!hasShared(rule.selector)) return;
    const g = guard();
    rule.replaceWith(g);
    g.append(rule);
  });
  writeFileSync(join(OUT, 'trainer.css'), HEADER('apps/total-guitar/tools/sorgenti/trainer.css') + ast.toString());
}

/* ------------------------------------------------------------------ libreria.css */
{
  // le barre fisse di TabShelf stavano sotto la sua intestazione alta 57 px: qui stanno in cima alla pagina
  const src = libCss.replace(/top:\s*57px/g, 'top: 0');
  const ast = postcss.parse(src);
  const keyframes = [];
  ast.walkAtRules('keyframes', (at) => {
    const name = at.params.trim();
    at.params = 'lib-' + name;
    keyframes.push(name);
    at.remove();
    keyframes.push(at);
  });
  const frames = keyframes.filter((k) => typeof k !== 'string');
  const names = keyframes.filter((k) => typeof k === 'string');
  ast.walkDecls(/^animation(-name)?$/, (d) => {
    for (const n of names) d.value = d.value.replace(new RegExp(`(^|[\\s,])${n}(?=$|[\\s,])`, 'g'), `$1lib-${n}`);
  });
  ast.walkRules((rule) => {
    rule.selectors = rule.selectors
      .map((s) => s.trim())
      .filter((s) => s !== 'html')
      .map((s) => (s === ':root' || s === 'body' ? ':scope' : s.replace(/(^|[\s>+~,])main(?![\w-])/g, '$1.lib-main')));
    if (!rule.selectors.length) rule.remove();
  });
  const scope = postcss.atRule({ name: 'scope', params: '(body.sec-lib)' });
  scope.append(ast.nodes);
  const out = postcss.root();
  out.append(frames);
  out.append(scope);
  writeFileSync(join(OUT, 'libreria.css'), HEADER('apps/total-guitar/tools/sorgenti/tabshelf.css') + out.toString() + '\n');
}

console.log('Classi in comune:', shared.join(' '));
console.log('Scritti trainer.css e libreria.css in apps/total-guitar/');
