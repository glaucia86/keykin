"""Inspect the browser takes from record-living.mjs, including the decoded audio."""
from array import array
import json
import math
from pathlib import Path
from subprocess import check_output
import sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'test-results/live')
records = {}
for name, seconds in [('glass', 22), ('release', 13), ('tour', 27), ('crew', 18), ('mobile', 10)]:
    movie = root / (name + '.mp4')
    events = json.loads(movie.with_suffix('.json').read_text())
    assert not events['issues']
    assert len(events['frames']) == seconds * 8
    info = json.loads(check_output(['ffprobe', '-v', 'error', '-show_entries',
        'stream=codec_name,width,height,nb_frames,duration,channels', '-of','json', movie]))
    video, audio = info['streams']
    assert int(video['nb_frames']) == seconds * 8
    assert audio['channels'] == 2
    assert all(abs(float(t['duration']) - seconds) < .04 for t in (video, audio))
    samples = array('h', check_output(['ffmpeg','-v','error','-threads','1','-i',movie,
        '-map','0:a','-f','s16le','-ar','48000','-']))
    if sys.byteorder != 'little':
        samples.byteswap()

    def levels(at, duration=.12):
        start = round(at * 48000) * 2
        stop = start + 2 * round(duration * 48000)
        return [round(math.sqrt(sum(x*x for x in samples[start+c:stop:2]) / ((stop-start)//2)),2)
                for c in (0,1)]

    start = {'mobile':1.5, 'crew':.125}.get(name,3.25)
    quiet = levels(0, start - .04)  # allow the AAC encoder one block of pre-echo
    assert max(quiet) == 0, (name, quiet)
    row = records[name] = dict(seconds=seconds,frames=seconds*8,startAudio=start,preGestureRMS=quiet)
    if name == 'glass':
        taps = events['replies']
        row['intervalsMs'] = [b[0]-a[0] for a,b in zip(taps,taps[1:])]
        assert row['intervalsMs'] == [250,625]
        for layer, start in [('exterior',12.125), ('interior',13.25)]:
            a,b,c = row[layer] = [levels(start+t) for t in (0,.25,.875)]
            assert a[0]>a[1]>0 and b[1]>b[0]>0 and c[1]>c[0]>0
        assert all(max(inner)<max(outer) for inner,outer in zip(row['interior'],row['exterior']))
    if name == 'tour':
        regions = ['head','eyes','chest','belly','arms','legs','usb']
        row['regions'] = {r:levels(4.25+i) for i,r in enumerate(regions)}
        assert all(max(l)>30 for l in row['regions'].values())
        assert {e[2] for e in events['frames'] if e[2]} == set(regions)
        row['dance'] = levels(15.5,1.8)
        assert min(row['dance']) > 100
    if name == 'release':
        assert len(events['replies']) == 1
        assert any(frame[1]=='trace' for frame in events['frames'])
        assert events['frames'][83][1]=='glass' and events['frames'][85][1]=='release'
    if name == 'crew':
        row['boop'] = {actor:levels(1+3*i,.34) for i,actor in
            enumerate(['Piko','Numa','Mizu','Texi','Zuro','Lubi'])}
        assert all(max(l)>30 for l in row['boop'].values())
    if name == 'mobile':
        actions = [x[1] for x in events['frames']]
        assert [x for i,x in enumerate(actions) if x in ('invert','recover') and x!=actions[i-1]] == ['invert','recover']*2
(root/'audio.json').write_text(json.dumps({'units':'decoded stereo RMS L/R, signed 16-bit, 48 kHz','takes':records},indent=2)+'\n')
print('All five browser takes verified.')
