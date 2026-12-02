#!/usr/bin/env python3
"""Fotos e blocos das peças novas da planilha (02/12/2026): do Drive para as peças já cadastradas no preview.

Uso (de um diretório fora desta pasta, como o `importar.py`):

    python3 -I design/drive/pecas_novas.py design/drive/2026-12-02-pecas-novas.json [--simular] [--sem-publicar]

- Lista cada pasta do Drive (e as subpastas) pela API do Drive (`drive.readonly`).
- Monta o manifesto no formato do `importar.py`: fotos (jpg, png, webp, heic) na galeria, a primeira pelo nome como capa;
  `.skp` como bloco 3D e `.dwg`/`.dxf` como bloco 2D. Grava o manifesto ao lado do arquivo de entrada
  (`*.manifesto.json`) e roda o `importar.py` com ele (que baixa, reduz as fotos e envia, e continua de onde parou).
- No fim, publica as peças que ficaram com capa (`POST /api/import/products` com `published: true`). Peça sem foto fica
  como rascunho.
- Tokens do ambiente: `GOOGLE_DRIVE_TOKEN` e `CONTENT_IMPORT_TOKEN`. Nunca escreva um token neste arquivo.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import urllib.parse
from pathlib import Path

API = os.environ.get('API_URL', 'https://api-preview-franccino.valenteai.cloud')
LIST = 'https://www.googleapis.com/drive/v3/files?'
IMAGES = ('.jpg', '.jpeg', '.png', '.webp', '.heic')
BLOCKS = {
    '.skp': ('block_3d', 'Bloco 3D (SketchUp)', '3D block (SketchUp)'),
    '.dwg': ('block_2d', 'Bloco 2D (AutoCAD)', '2D block (AutoCAD)'),
    '.dxf': ('block_2d', 'Bloco 2D (DXF)', '2D block (DXF)'),
}
FOLDER = 'application/vnd.google-apps.folder'


def drive_list(folder_id: str) -> list[dict]:
    """Arquivos da pasta e das subpastas (sem as que estão na lixeira)."""
    found: list[dict] = []
    token = ''
    while True:
        query = {
            'q': f"'{folder_id}' in parents and trashed = false",
            'fields': 'nextPageToken, files(id, name, mimeType, size)',
            'pageSize': '1000', 'supportsAllDrives': 'true', 'includeItemsFromAllDrives': 'true',
            'corpora': 'allDrives',
        }
        if token:
            query['pageToken'] = token
        header = ['-H', f"Authorization: Bearer {os.environ.get('GOOGLE_DRIVE_TOKEN', '')}"]
        page = json.loads(subprocess.run(
            ['curl', '-fsS', '--retry', '3', *header, LIST + urllib.parse.urlencode(query)],
            check=True, capture_output=True, text=True,
        ).stdout)
        for item in page.get('files', []):
            if item['mimeType'] == FOLDER:
                found += drive_list(item['id'])
            else:
                found.append(item)
        token = page.get('nextPageToken', '')
        if not token:
            return found


def manifest(pieces: list[dict]) -> list[dict]:
    items: list[dict] = []
    for piece in pieces:
        files = sorted(drive_list(piece['folder_id']), key=lambda f: f['name'].lower())
        photos = [f for f in files if Path(f['name']).suffix.lower() in IMAGES]
        for index, photo in enumerate(photos):
            heic = Path(photo['name']).suffix.lower() == '.heic'
            items.append({
                'drive_id': photo['id'], 'name': photo['name'], 'kind': 'media', 'target': 'product',
                'key': piece['key'], 'collection': 'cover' if index == 0 else 'gallery',
                # Fotos de estúdio vêm com 6000 px e mais: 3000 px bastam para o site (a API gera os tamanhos).
                'resize': 3000, **({'convert': 'jpg'} if heic else {}),
                'size_mb': round(int(photo.get('size', 0)) / 1e6, 2),
            })
        for block in files:
            kind = BLOCKS.get(Path(block['name']).suffix.lower())
            if kind is None:
                continue
            items.append({
                'drive_id': block['id'], 'name': block['name'], 'kind': 'file', 'target': 'product',
                'key': piece['key'], 'type': kind[0], 'title': kind[1], 'title_en': kind[2],
                'size_mb': round(int(block.get('size', 0)) / 1e6, 2),
            })
        print(f"{piece['key']}: {len(photos)} fotos, {sum(1 for b in files if Path(b['name']).suffix.lower() in BLOCKS)} blocos",
              flush=True)
    return items


def publish(pieces: list[dict], items: list[dict]) -> None:
    with_cover = {i['key'] for i in items if i.get('collection') == 'cover'}
    batch = [dict(p['product'], published=True) for p in pieces if p['key'] in with_cover]
    if not batch:
        return
    token = os.environ.get('CONTENT_IMPORT_TOKEN', '')
    answer = subprocess.run(
        ['curl', '-sS', '-X', 'POST', '-H', f'Authorization: Bearer {token}', '-H', 'Accept: application/json',
         '-H', 'Content-Type: application/json', '--data-binary', json.dumps({'items': batch}),
         API + '/api/import/products'],
        check=True, capture_output=True, text=True,
    ).stdout
    data = json.loads(answer).get('data', {})
    print(f"Publicadas: {len(data.get('updated', []))} de {len(batch)}; não achadas: {data.get('not_found')}")


def main() -> int:
    args = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    args.add_argument('lista')
    args.add_argument('--simular', action='store_true', help='só monta o manifesto e mostra o que seria enviado')
    args.add_argument('--sem-publicar', action='store_true', help='envia as fotos e os blocos, sem publicar')
    options = args.parse_args()

    source = Path(options.lista)
    pieces = json.loads(source.read_text())['pieces']
    out = source.with_suffix('.manifesto.json')
    if out.exists():
        items = json.loads(out.read_text())['items']
        print(f'Manifesto já montado: {out.name} ({len(items)} arquivos)')
    else:
        items = manifest(pieces)
        out.write_text(json.dumps({'version': source.stem, 'items': items}, ensure_ascii=False, indent=1))
        print(f'Manifesto: {out.name} ({len(items)} arquivos)')

    importer = Path(__file__).with_name('importar.py')
    command = [sys.executable, '-I', str(importer), str(out)] + (['--simular'] if options.simular else [])
    if subprocess.run(command).returncode != 0 and not options.simular:
        print('Alguns arquivos falharam: rode de novo para tentar só esses (as peças não foram publicadas).')
        return 1
    if not options.simular and not options.sem_publicar:
        publish(pieces, items)
    return 0


if __name__ == '__main__':
    sys.exit(main())
