#!/usr/bin/env python3
"""build.py — pure-Python ES module bundler for THE CANON OF HYTACER.
Bundles js/main.js + all local ES modules + pre-compiled Three.js vendor preamble
into dist/game.bundle.js (IIFE format, works via file:// without a server).
Used when Node.js/esbuild is not installed. Keep build.sh/build.bat for esbuild users.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREAMBLE = os.path.join(ROOT, 'tools', 'vendor_preamble.js')
THREE_SRC = os.path.join(ROOT, 'js', 'vendor', 'three.module.js')
OUT_PATH = os.path.join(ROOT, 'dist', 'game.bundle.js')
ENTRY = os.path.normpath(os.path.join(ROOT, 'js', 'main.js'))

# Parse all exported identifiers from three.module.js so `import * as THREE from 'three'` works.
def parse_three_exports():
    with open(THREE_SRC, 'r', encoding='utf-8') as f:
        text = f.read()
    names = []
    seen = set()
    def add(n):
        n = n.strip()
        if n and re.match(r'^[A-Za-z_$][A-Za-z0-9_$]*$', n) and n not in seen:
            seen.add(n)
            names.append(n)
    # Match export { a, b as c }
    for m in re.finditer(r'export\s*\{([^}]+)\}', text):
        for part in m.group(1).split(','):
            part = part.strip()
            if not part:
                continue
            if ' as ' in part:
                local, exported = part.split(' as ', 1)
                add(f'{exported.strip()}: {local.strip()}' if False else exported.strip())
            else:
                add(part)
    # Check what names are actually declared in vendor_preamble.js
    with open(PREAMBLE, 'r', encoding='utf-8') as f:
        preamble = f.read()
    # Collect pairs (exported, local)
    pairs = []
    seen_exp = set()
    for m in re.finditer(r'export\s*\{([^}]+)\}', text):
        for part in m.group(1).split(','):
            part = part.strip()
            if not part:
                continue
            if ' as ' in part:
                local, exported = [x.strip() for x in part.split(' as ', 1)]
            else:
                local = exported = part
            if exported not in seen_exp and re.match(r'^[A-Za-z_$][A-Za-z0-9_$]*$', exported):
                # Only include if local symbol exists in preamble (avoid any stripped names)
                seen_exp.add(exported)
                pairs.append((exported, local))
    # Build export dict string; guard only symbols that exist in preamble scope
    # Check top-level var/function declarations inside lines 1..22778 of preamble
    declared = set()
    p_lines = preamble.splitlines()
    for line in p_lines[:22778]:
        m = re.match(r'^  function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(', line)
        if m:
            declared.add(m.group(1))
        m = re.match(r'^  var\s+(.+);$', line)
        if m:
            for item in m.group(1).split(','):
                name = item.split('=')[0].strip()
                if re.match(r'^[A-Za-z_$][A-Za-z0-9_$]*$', name):
                    declared.add(name)
    entries = []
    for exp, loc in pairs:
        if loc in declared:
            if exp == loc:
                entries.append(exp)
            else:
                entries.append(f'{exp}: {loc}')
    return entries


def strip_comments_preserve(src):
    """Find import/export statements safely ignoring comments and strings."""
    # Simple regex scanner works cleanly for our ES modules because imports/exports are top-level.
    return src


IMPORT_RE = re.compile(
    r'^[ \t]*import\s+(?:(\*\s+as\s+[A-Za-z_$][A-Za-z0-9_$]*|\{[^}]*\}|[A-Za-z_$][A-Za-z0-9_$]*)(?:\s*,\s*(\{[^}]*\}|\*\s+as\s+[A-Za-z_$][A-Za-z0-9_$]*))?\s+from\s+)?[\'"]([^\'"]+)[\'"]\s*;?[ \t]*$',
    re.MULTILINE
)
REEXPORT_RE = re.compile(
    r'^[ \t]*export\s+\{([^}]*)\}\s+from\s+[\'"]([^\'"]+)[\'"]\s*;?[ \t]*$',
    re.MULTILINE
)
REEXPORT_ALL_RE = re.compile(
    r'^[ \t]*export\s+\*\s+from\s+[\'"]([^\'"]+)[\'"]\s*;?[ \t]*$',
    re.MULTILINE
)
EXPORT_LIST_RE = re.compile(
    r'^[ \t]*export\s+\{([^}]*)\}\s*;?[ \t]*$',
    re.MULTILINE
)
EXPORT_DECL_RE = re.compile(
    r'^([ \t]*)export\s+(?:default\s+)?(async\s+function\*?|function\*?|class|const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)',
    re.MULTILINE
)
EXPORT_DEFAULT_EXPR_RE = re.compile(
    r'^[ \t]*export\s+default\s+',
    re.MULTILINE
)

def resolve_mod(spec, from_path):
    if spec == 'three':
        return '__THREE__'
    if spec.startswith('.'):
        target = os.path.normpath(os.path.join(os.path.dirname(from_path), spec))
        if not os.path.exists(target) and os.path.exists(target + '.js'):
            target += '.js'
        return target
    raise ValueError(f'Unknown import specifier "{spec}" in {from_path}')

def mod_id(path):
    rel = os.path.relpath(path, ROOT).replace('\\', '/')
    return '__m_' + re.sub(r'[^A-Za-z0-9_]', '_', rel)

def parse_spec_list(raw):
    out = []
    for part in raw.split(','):
        part = part.strip()
        if not part:
            continue
        if ' as ' in part:
            a, b = [x.strip() for x in part.split(' as ', 1)]
            out.append((a, b))
        else:
            out.append((part, part))
    return out

def collect_modules(entry):
    order = []
    visited = set()
    visiting = set()
    graph = {}

    def visit(p):
        if p == '__THREE__' or p in visited:
            return
        if p in visiting:
            raise RuntimeError(f'Circular import detected involving {p}')
        visiting.add(p)
        with open(p, 'r', encoding='utf-8') as f:
            src = f.read()
        deps = []
        for m in IMPORT_RE.finditer(src):
            deps.append(resolve_mod(m.group(3), p))
        for m in REEXPORT_RE.finditer(src):
            deps.append(resolve_mod(m.group(2), p))
        for m in REEXPORT_ALL_RE.finditer(src):
            deps.append(resolve_mod(m.group(1), p))
        graph[p] = src
        for d in deps:
            if d != '__THREE__':
                visit(d)
        visiting.remove(p)
        visited.add(p)
        order.append(p)

    visit(entry)
    return order, graph

def transform_module(path, src):
    rel = os.path.relpath(path, ROOT).replace('\\', '/')
    mid = mod_id(path)
    imports_code = []
    exports = {}  # exported_name -> local_expr
    reexport_all = []

    def handle_import(m):
        c1, c2, spec = m.group(1), m.group(2), m.group(3)
        target = resolve_mod(spec, path)
        tvar = '__THREE' if target == '__THREE__' else mod_id(target)
        clauses = [c for c in (c1, c2) if c]
        if not clauses:
            return ''
        lines = []
        for cl in clauses:
            cl = cl.strip()
            if cl.startswith('* as '):
                alias = cl[5:].strip()
                lines.append(f'var {alias} = {tvar};')
            elif cl.startswith('{'):
                for imp_name, local_name in parse_spec_list(cl[1:-1]):
                    lines.append(f'var {local_name} = {tvar}.{imp_name};')
            else:
                lines.append(f'var {cl} = {tvar}.default;')
        return '\n'.join(lines)

    def handle_reexport(m):
        raw_list, spec = m.group(1), m.group(2)
        target = resolve_mod(spec, path)
        tvar = '__THREE' if target == '__THREE__' else mod_id(target)
        for src_name, exp_name in parse_spec_list(raw_list):
            exports[exp_name] = f'{tvar}.{src_name}'
        return ''

    def handle_reexport_all(m):
        target = resolve_mod(m.group(1), path)
        tvar = '__THREE' if target == '__THREE__' else mod_id(target)
        reexport_all.append(tvar)
        return ''

    def handle_export_list(m):
        for loc_name, exp_name in parse_spec_list(m.group(1)):
            exports[exp_name] = loc_name
        return ''

    def handle_export_decl(m):
        indent, kw, name = m.group(1), m.group(2), m.group(3)
        full = m.group(0)
        is_default = 'default' in full.split(kw)[0]
        exports['default' if is_default else name] = name
        return f'{indent}{kw} {name}'

    code = src
    # Dynamic import of GLTFLoader (matching esbuild behavior)
    code = re.sub(
        r"await\s+import\(['\"]\.\./vendor/GLTFLoader\.js['\"]\)",
        "(init_GLTFLoader(), GLTFLoader_exports)",
        code
    )
    code = IMPORT_RE.sub(handle_import, code)
    code = REEXPORT_RE.sub(handle_reexport, code)
    code = REEXPORT_ALL_RE.sub(handle_reexport_all, code)
    code = EXPORT_LIST_RE.sub(handle_export_list, code)
    code = EXPORT_DECL_RE.sub(handle_export_decl, code)
    if EXPORT_DEFAULT_EXPR_RE.search(code):
        code = EXPORT_DEFAULT_EXPR_RE.sub('var __default_export = ', code, count=1)
        exports['default'] = '__default_export'

    exp_props = [f'{k}: {v}' if k != v else k for k, v in exports.items()]
    ret_expr = '{ ' + ', '.join(exp_props) + ' }'
    if reexport_all:
        spreads = ', '.join(f'...{t}' for t in reexport_all)
        ret_expr = '{ ' + spreads + (', ' + ', '.join(exp_props) if exp_props else '') + ' }'

    return f'  // {rel}\n  var {mid} = (() => {{\n{code}\n    return {ret_expr};\n  }})();\n'

def build():
    if not os.path.exists(PREAMBLE):
        raise SystemExit(f'Missing {PREAMBLE}')
    print('Parsing Three.js exports...')
    three_entries = parse_three_exports()
    print(f'  {len(three_entries)} Three.js symbols mapped.')
    print('Collecting local ES modules from js/main.js...')
    order, graph = collect_modules(ENTRY)
    print(f'  {len(order)} local modules bundled.')

    with open(PREAMBLE, 'r', encoding='utf-8') as f:
        preamble = f.read()

    parts = [
        preamble,
        '\n  // Three.js namespace alias (built by tools/build.py)\n',
        '  var __THREE = { ' + ', '.join(three_entries) + ' };\n\n',
    ]
    for p in order:
        parts.append(transform_module(p, graph[p]))
        parts.append('\n')
    parts.append('})();\n')
    parts.append('/**\n * @license\n * Copyright 2010-2023 Three.js Authors\n * SPDX-License-Identifier: MIT\n */\n')

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, 'w', encoding='utf-8', newline='\n') as f:
        f.write(''.join(parts))
    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f'Wrote {OUT_PATH} ({size_kb:.1f} KB)')

if __name__ == '__main__':
    build()
