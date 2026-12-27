from pathlib import Path
import base64,zlib,io,zipfile
buf=io.BytesIO()
with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
 for f in Path('dist').rglob('*'):
  if f.is_file(): z.write(f,f.relative_to('dist'))
 for p in Path('node_modules/@fontsource-variable').glob('*/LICENSE*'): z.write(p,'licenses/'+p.parent.name+'.txt')
s=Path('FinSight_AI_2_0.py').read_text()
s='"""FinSight AI 3.2 — Python 3.13. Local dashboard with bundled interface."""\n'+s[s.index('import base64'):]
s=s.replace('DIST = ROOT / "dist"',f'import zipfile, io\nFILES = zipfile.ZipFile(io.BytesIO(base64.b64decode("{base64.b64encode(buf.getvalue()).decode()}")))')
s=s[:s.index('        index_path =')]+'        html = FILES.read("index.html").decode("utf-8")\n'+s[s.index('        config_script ='):]
s=s[:s.index('        # Serve static')]+'''        key = req_path.lstrip("/")
        if key not in FILES.namelist():
            return self.reply(404)
        kind={".js":"application/javascript",".css":"text/css",".woff2":"font/woff2"}.get(pathlib.Path(key).suffix,"text/plain")
        return self.reply(200, FILES.read(key), kind)

'''+s[s.index('    def do_POST'):]
for version in ("3_2", "3_1", "3_0", "2_2", "2_0"):
 Path(f"../FinSight_AI_{version}.py").write_text(s)
