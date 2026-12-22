"""Decode all lab deliverables and compare the exported frames to the actual UI."""
import json
from pathlib import Path
import re
import subprocess
import sys


def run(*args):
    result = subprocess.run(args, capture_output=True, text=True, check=True)
    return result.stdout + result.stderr


def verify(movie):
    name, ratio = movie.stem.split('-')
    width, height = {'portrait': (720, 1280), 'square': (720, 720), 'landscape': (1280, 720)}[ratio]
    preview = movie.with_name(movie.stem + '-preview.png')
    metadata = json.loads(run('ffprobe', '-v', 'error', '-show_entries',
        'stream=codec_name,width,height,nb_frames,r_frame_rate,duration,sample_rate:stream_tags:format_tags',
        '-of', 'json', str(movie)))
    video, audio = metadata['streams']
    expected = 10 if name == 'Evolution' else 18
    assert video['codec_name'] == 'h264'
    assert (int(video['width']), int(video['height'])) == (width, height)
    assert video['r_frame_rate'] == '24/1'
    assert int(video['nb_frames']) == expected * 24
    assert audio['codec_name'] in ('opus','aac') and audio['sample_rate']=='48000'
    assert all(abs(float(track['duration']) - expected) < .03 for track in (audio, video))
    tags = [video['tags'], audio['tags'], metadata['format']['tags']]
    for item in tags:
        assert set(item) <= {'creation_time','language','handler_name','vendor_id','major_brand','minor_version','compatible_brands'}
        assert not re.search(r'/workspace/|/home/|\.?codex|dailyUsage|tokens|session|github',json.dumps(item),re.I)
    # Decode every frame and check that scene boundaries actually change pixels.
    ffmpeg = ['ffmpeg','-v','error','-threads','1','-filter_threads','1']
    raw = run(*ffmpeg,'-i',str(movie),'-map','0:v:0','-vf','scale=96:96','-f','framemd5','-')
    frames = [s.split()[-1] for s in raw.splitlines() if s and not s.startswith('#')]
    assert len(frames) == expected*24
    distinct=len(set(frames))
    samples = [frames[i*24+12] for i in range(expected)]
    assert len(set(samples)) >= expected*.85
    volume=run('ffmpeg','-hide_banner','-i',str(movie),'-vn','-af','volumedetect','-f','null','-')
    rms=float(re.search(r'mean_volume: ([-.\d]+)',volume)[1])
    assert rms > -50
    instant='14.5' if name=='Signature' else '6' if name=='Evolution' else '7.5'
    match = run('ffmpeg','-hide_banner','-threads','1','-filter_complex_threads','1',
        '-ss',instant,'-i',str(movie),'-i',str(preview),
        '-filter_complex','[0:v]format=yuv420p[a];[1:v]format=yuv420p[b];[a][b]ssim=shortest=1',
        '-frames:v','1','-f','null','-')
    ssim=float(re.search(r'All:([.\d]+)',match)[1])
    assert ssim > .94, (movie,ssim)
    return dict(file=movie.name,width=width,height=height,seconds=expected,frames=len(frames),
        fps=24,distinct_96px=distinct,codec=video['codec_name'],audio=audio['codec_name'],
        mean_volume_db=rms,preview_seconds=float(instant),preview_ssim=ssim,metadata=tags)


def collectibles(folder):
    proof = {}
    for name in ('Box.png', 'Passport.png'):
        path = folder/name
        png = path.read_bytes()
        assert png.startswith(b'\x89PNG')
        pos = 8
        chunks = set()
        while pos < len(png):
            size = int.from_bytes(png[pos:pos+4], 'big')
            kind = png[pos+4:pos+8].decode('ascii')
            assert kind not in ('tEXt','zTXt','iTXt','eXIf')
            chunks.add(kind)
            pos += 12+size
        raw = subprocess.check_output(['ffmpeg','-v','error','-threads','1','-i',str(path),
            '-vf','alphaextract','-pix_fmt','gray','-f','rawvideo','-'])
        assert min(raw)==0 and max(raw)==255
        proof[name] = dict(chunks=sorted(chunks),transparent_pixels=raw.count(0),opaque_pixels=raw.count(255))
    path = folder/'Passport.gif'
    payload = path.read_bytes()
    assert b'NETSCAPE2.0\x03\x01\x00\x00' in payload
    assert not any(key in payload for key in (b'/workspace',b'dailyUsageBuckets',b'github.com'))
    info = json.loads(run('ffprobe','-v','error','-show_entries',
        'stream=codec_name,nb_frames,width,height,duration','-of','json',str(path)))
    stream, = info['streams']
    assert stream['codec_name']=='gif' and int(stream['nb_frames'])==40
    assert float(stream['duration'])==4
    assert (stream['width'],stream['height']) == (360,640)
    raw = run('ffmpeg','-v','error','-threads','1','-filter_threads','1','-i',str(path),
        '-vf','scale=96:96','-f','framemd5','-')
    frames = [s.split()[-1] for s in raw.splitlines() if s and not s.startswith('#')]
    assert len(frames)==40 and len(set(frames)) > 30
    stream.update(infinite_loop=True, distinct_96px=len(set(frames)))
    proof[path.name] = stream
    (folder/'collectibles.json').write_text(json.dumps(proof,indent=2)+'\n')
    silent = folder/'lite'/'silent.mp4'
    if silent.is_file():
        info = json.loads(run('ffprobe','-v','error','-show_entries',
            'stream=codec_name,nb_frames,width,height,duration','-of','json',str(silent)))
        track, = info['streams']
        assert track['codec_name']=='h264' and int(track['nb_frames'])==96
        assert (track['width'],track['height']) == (720,720) and float(track['duration'])==4
        silent.with_suffix('.json').write_text(json.dumps(info,indent=2)+'\n')


if __name__ == '__main__':
    folder = Path(sys.argv[1] if len(sys.argv)>1 else 'test-results/films')
    reports = []
    for path in sorted(folder.glob('*.mp4')):
        result = verify(path)
        print(path.name, result['frames'], 'frames', result['mean_volume_db'],'dB, SSIM',result['preview_ssim'],flush=True)
        reports.append(result)
    (folder/'verification.json').write_text(json.dumps(reports,indent=2)+'\n')
    if '--partial' not in sys.argv:
        collectibles(folder)
        names = {f'{style}-{aspect}.mp4' for style in ('Signature','Funny','Cinematic','Unboxing')
            for aspect in ('portrait','landscape','square')}
        assert names | {'Evolution-portrait.mp4'} == {report['file'] for report in reports}
