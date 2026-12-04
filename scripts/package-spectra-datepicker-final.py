#!/usr/bin/env python3
"""Offline selective packaging from committed Spectra inputs. Never writes the source repo."""
import argparse, hashlib, io, json, os, pathlib, shutil, subprocess, tarfile, tempfile

COMMIT = '74b9fbc99377905be09372b731a5fe6fa5e6e0f7'
BASE = 'c11c397d0426d5845ff97813b757894aa6dc7599'
CMS = pathlib.Path(__file__).resolve().parents[1]
APPROVED = CMS / 'vendor/ftomoda-spectra-design-system-0.1.1-datepicker-56000b3-boundary-focus.tgz'
ENV = {k: os.environ[k] for k in ['PATH', 'HOME'] if k in os.environ}
ENV.update({'GIT_OPTIONAL_LOCKS': '0', 'TZ': 'UTC', 'NO_COLOR': '1', 'TMPDIR': '/private/tmp'})
sha = lambda data: hashlib.sha256(data).hexdigest()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--repo', type=pathlib.Path, default=CMS.parent / 'spectra-design-system')
    parser.add_argument('--output', type=pathlib.Path, required=True)
    args = parser.parse_args()
    repo = args.repo.resolve()
    def git(*cmd):
        return subprocess.check_output(['git', '-C', str(repo), *cmd], env=ENV)
    assert git('rev-parse', COMMIT).decode().strip() == COMMIT
    status = git('status', '--porcelain=v1', '--untracked-files=all')
    with tarfile.open(APPROVED) as archive:
        approved = {m.name.removeprefix('package/'): archive.extractfile(m).read()
                    for m in archive.getmembers() if m.isfile()}
    work = pathlib.Path(tempfile.mkdtemp(prefix='cms-spectra-final-', dir='/private/tmp'))
    with tarfile.open(fileobj=io.BytesIO(git('archive', BASE))) as archive:
        for member in archive.getmembers():
            target = work / member.name
            assert os.path.commonpath([str(target.resolve()), str(work)]) == str(work), 'Unsafe archive path'
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                assert member.isfile(), 'Unexpected non-file in source archive'
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(archive.extractfile(member).read())
    names = ['DatePicker.tsx', 'DatePicker.css', 'dateInput.ts']
    source_hashes, blob_ids = {}, {}
    approved_map = json.loads(approved['dist/spectra-design-system.js.map'])
    approved_sources = dict(zip(approved_map['sources'], approved_map['sourcesContent']))
    old_provenance = json.loads(approved['DATE_PICKER_PROVENANCE.json'])
    for name in names:
        relative = 'src/components/DatePicker/' + name
        raw = git('show', COMMIT + ':' + relative)
        source_hashes[name] = sha(raw)
        blob_ids[name] = git('rev-parse', COMMIT + ':' + relative).decode().strip()
        assert source_hashes[name] == old_provenance['sources'][name], 'Source divergence: ' + name
        if name.endswith('.tsx') or name == 'dateInput.ts':
            assert raw == approved_sources['../' + relative].encode(), 'Approved source mismatch: ' + name
        (work / relative).write_bytes(raw)
    # Reuse installed tools, with the config runner avoiding .vite-temp in linked node_modules.
    (work / 'node_modules').symlink_to(repo / 'node_modules', target_is_directory=True)
    node = shutil.which('node')
    for command in [[node, str(repo / 'node_modules/vite/bin/vite.js'), 'build', '--configLoader', 'runner'],
                    [node, str(repo / 'node_modules/typescript/bin/tsc'), '--emitDeclarationOnly']]:
        subprocess.run(command, cwd=work, env=ENV, check=True)
    map_path = work / 'dist/spectra-design-system.js.map'
    generated_map = json.loads(map_path.read_text())
    generated_map['sources'] = ['../node_modules/' + s.split('/node_modules/', 1)[1] if '/node_modules/' in s else s for s in generated_map['sources']]
    map_path.write_text(json.dumps(generated_map, separators=(',', ':')))
    assert generated_map == approved_map, 'Generated sourcemap/source divergence'
    generated = {str(p.relative_to(work)): p.read_bytes() for p in (work / 'dist').rglob('*') if p.is_file()}
    expected = {name: data for name, data in approved.items() if name.startswith('dist/')}
    assert set(generated) == set(expected), 'Distribution file set divergence'
    differences = [name for name in expected if generated[name] != expected[name]]
    assert not differences, 'Distribution divergence (stop before replacement): ' + repr(differences)
    assert git('status', '--porcelain=v1', '--untracked-files=all') == status, 'Spectra worktree changed'
    provenance = dict(old_provenance)
    provenance.update({
        'datePicker': COMMIT,
        'localCorrection': {'versioned': True, 'commit': COMMIT, 'description': 'Committed min/max calendar focus preservation; no functional patch applied'},
        'historicalCorrection': {'datePicker': old_provenance['datePicker'], **old_provenance['localCorrection']},
        'strategy': 'offline selective rebuild: committed baseline + DatePicker sources from definitive commit; approved dist byte-identical',
        'sourceBlobs': blob_ids,
        'sources': source_hashes,
        'commitSubject': git('show', '-s', '--format=%s', COMMIT).decode().strip(),
        'approvedArtifact': {'file': APPROVED.name, 'sha256': sha(APPROVED.read_bytes())},
        'functionalFiles': {name: sha(data) for name, data in sorted({**expected, 'package.json': approved['package.json']}.items())},
        'verification': {'distributionFiles': len(expected), 'allDistributionFilesByteIdentical': True, 'publicApiUnchanged': True, 'packageManifestByteIdentical': True},
    })
    files = {**generated, 'package.json': approved['package.json'], 'DATE_PICKER_PROVENANCE.json': (json.dumps(provenance, indent=2) + '\n').encode()}
    # Stable tar member metadata; gzip headers may differ without affecting payload equality.
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(args.output, 'w:gz') as archive:
        for name, data in sorted(files.items()):
            member = tarfile.TarInfo('package/' + name)
            member.size = len(data); member.mode = 0o644; member.mtime = 0
            archive.addfile(member, io.BytesIO(data))
    print(json.dumps({'output': str(args.output), 'sha256': sha(args.output.read_bytes()), 'commit': COMMIT,
                      'distributionFilesByteIdentical': len(expected), 'onlyPayloadChange': 'DATE_PICKER_PROVENANCE.json', 'work': str(work)}, indent=2))

if __name__ == '__main__':
    main()
