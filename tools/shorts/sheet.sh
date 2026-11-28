#!/bin/sh
# A contact sheet of a short's newest stills, in shot order: tools/shorts/sheet.sh 001-the-character <version of today>
D=/e/Games/_assets/shorts/$1/stills; T=$(mktemp -d); n=0
FF=$(python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())")
for f in $(ls $D/s*.jpg | sort); do s=$(basename $f | cut -c2-3); new=$(ls -t $D/s$s-*.jpg | head -1); [ "$f" = "$new" ] || continue; n=$((n+1)); cp "$f" $T/$(printf %02d $n).jpg; done
"$FF" -hide_banner -loglevel error -y -i $T/%02d.jpg -vf "scale=240:427,drawtext=text='%{n}':x=8:y=8:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.5,tile=8x2:padding=4" -frames:v 1 $D/../sheet.jpg
rm -rf $T; echo "$n stills -> $D/../sheet.jpg"
