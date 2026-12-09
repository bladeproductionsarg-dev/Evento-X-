#!/bin/bash
# glitch.sh in out "t1 t2 t3 ..." strength
# Glitch only on the glow: a blurred copy of the frame gets RGB split, noise and band offsets during short
# bursts and is screened over the untouched frame, so the emblem stays sharp and whole.
in=$1; out=$2; times=$3; s=$4
chain=""; i=0
for t in $times; do
  a=$t; b=$(echo "$t+0.18"|bc); c=$(echo "$t+0.09"|bc)
  chain="$chain,rgbashift=rh=-$((s)):bh=$((s)):rv=$((s/3)):enable='between(t,$a,$c)',rgbashift=rh=$((s)):bh=-$((s)):gh=$((s/2)):enable='between(t,$c,$b)'"
  i=$((i+1))
done
en=$(for t in $times; do printf "between(t,%s,%s)+" $t $(echo "$t+0.18"|bc); done); en="${en%+}"
ffmpeg -v error -y -i $in -filter_complex "[0:v]split[base][g];[g]gblur=sigma=14${chain},eq=brightness=0.02:saturation=1.3:enable='$en'[glow];[glow]format=gbrp[gl];[base]format=gbrp[bs];[bs][gl]blend=all_mode=screen:all_opacity=0.6,format=yuv420p" -an -c:v libx264 -crf 14 -preset slow $out
