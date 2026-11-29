import sys, json, re
# usage: python3 tools/.i18nadd.py after_key '{"en":{...},"pl":{...},"de":{...}}'
after = sys.argv[1]
data = json.loads(open(sys.argv[2]).read()) if sys.argv[2].endswith('.json') else json.loads(sys.argv[2])
for lang, kv in data.items():
    p = f'src/i18n/{lang}.js'
    s = open(p).read()
    for k, v in kv.items():
        line = "  '%s': %s,\n" % (k, json.dumps(v, ensure_ascii=False).replace("'", "\\'").replace('"', "'") if "'" not in v else json.dumps(v, ensure_ascii=False))
        pat = r"^  '%s':(?:[ \t]*\n[ \t]+.*\n|.*\n)" % re.escape(k)
        if re.search(pat, s, re.M):
            s = re.sub(pat, lambda m: line, s, flags=re.M)
            continue
        m = re.search(r"^  '%s':.*\n" % re.escape(after), s, re.M)
        if not m:
            raise SystemExit(f'{lang}: no {after}')
        s = s[:m.end()] + line + s[m.end():]
        after_local = k
    open(p, 'w').write(s)
