# Brani ORIGINALI di prova in .gp3 .gp4 .gp5 (pip install PyGuitarPro). Uso: python genera_brani.py <cartella-uscita>
import sys, guitarpro as gp

fuori = sys.argv[1]
for ext, versione, titolo in (('gp3', (3, 0, 0), 'Scala di tre'), ('gp4', (4, 0, 0), 'Arpeggio quattro'), ('gp5', (5, 1, 0), 'Città cinque')):
    song = gp.Song()
    song.title, song.artist, song.tempo = titolo, 'Più Prove', 110
    traccia = song.tracks[0]
    traccia.name = 'Chitarra'
    while len(traccia.measures) < 12:
        song.newMeasure()
    for i, misura in enumerate(traccia.measures):
        voce = misura.voices[0]
        voce.beats = []
        for n in range(4):
            beat = gp.Beat(voce, status=gp.BeatStatus.normal)
            beat.duration.value = 4
            beat.notes = [gp.Note(beat, value=(i + n * 2) % 12, string=1 + (i + n) % 6, type=gp.NoteType.normal)]
            voce.beats.append(beat)
    h = song.measureHeaders
    h[2].isRepeatOpen, h[5].repeatClose = True, 1
    nome = titolo.split()[0].lower().replace('à', 'a')
    gp.write(song, f'{fuori}/{nome}.{ext}', version=versione)
    print(ext, titolo)
