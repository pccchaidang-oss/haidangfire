#!/bin/bash
# Cài một lần mỗi phiên: bộ nghe tiếng Việt chen tiếng Anh + font. Tải khoảng 6 GB, 2–3 phút, nên chạy nền.
set -e
S="$(cd "$(dirname "$0")" && pwd)"; D="$HOME/.cache/phu-de"; mkdir -p "$D/f" "$D/bo-nghe"; cd "$D"
[ -x v/bin/python ] || python3 -m venv v
v/bin/python -c "import faster_whisper, PIL" 2>/dev/null || v/bin/pip install -q --disable-pip-version-check faster-whisper==1.2.1 pillow
get(){ [ -s "$2" ] || { curl -sSfL --retry 8 --retry-all-errors -C - -o "$2.tam" "$1"; mv "$2.tam" "$2"; }; }
G=https://raw.githubusercontent.com/google/fonts/main/ofl H=https://huggingface.co
get "$G/hankengrotesk/HankenGrotesk%5Bwght%5D.ttf" f/hanken.ttf
get "$G/inter/Inter%5Bopsz%2Cwght%5D.ttf" f/inter.ttf
get "$G/inter/Inter-Italic%5Bopsz%2Cwght%5D.ttf" f/inter-nghieng.ttf
get "$G/lora/Lora%5Bwght%5D.ttf" f/lora.ttf
T=$H/openai/whisper-large-v2/resolve/main/tokenizer.json P=$H/kiendt/PhoWhisper-large-ct2/resolve/main
mkdir -p viet; for f in config.json vocabulary.json; do get $P/$f viet/$f; done
get $T viet/tokenizer.json; get $T bo-nghe/tokenizer.json
# hai bộ: "viet" nghe tiếng Việt thuần chuẩn hơn, "bo-nghe" nghe được tiếng Anh nói chen
get $P/model.bin viet/model.bin & A=$!
if [ ! -s bo-nghe/model.bin ]; then
  get $H/sangdth/phowhisper-large-vien-cs-mlx-16bit/resolve/main/weights.safetensors w.safetensors
  v/bin/python "$S/doi.py" w.safetensors viet bo-nghe && rm w.safetensors
fi
wait $A
echo "Xong"
