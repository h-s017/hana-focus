import json, pathlib, re, struct
root=pathlib.Path('.')
manifest=json.loads((root/'manifest.webmanifest').read_text())
assert manifest['display']=='standalone'
assert manifest['start_url']=='./workspace.html'
assert (root/'workspace.html').exists()
assert (root/'sw.js').exists()
for icon in manifest['icons']:
    assert (root/icon['src']).is_file(),icon['src']
html=(root/'workspace.html').read_text()
routes=set(re.findall(r'data-view="([^"]+)"',html))
required={'calendar','work','projects','church','orders','settings'}
assert required.issubset(routes),sorted(required-routes)
for page in ['social-editor.html','newsletter.html']:
    assert f'href="./{page}"' in html,page
    assert (root/page).is_file(),page
icons=re.findall(r'src="(\./icons/[^"]+\.png)"',html)
assert icons,'Workspace must retain navigation icons'
for path in icons:
    assert (root/path).is_file(),path
for size in (192,512):
    p=root/f'icons/hana-app-{size}.png'
    b=p.read_bytes()
    assert b[:8]==b'\x89PNG\r\n\x1a\n',p
    w,h=struct.unpack('>II',b[16:24])
    assert (w,h)==(size,size),(p,w,h)
print('PWA static validation passed')
