#!/bin/bash
# 생성 결과(json)의 result_url을 같은 이름 .png로 받기 (이미 받은 건 건너뜀)
cd "$(dirname "$0")/out"
for j in *.json; do n=${j%.json}; [ -s $n.png ] && continue
  u=$(python3 -I -c "import json,sys;d=json.load(open(sys.argv[1]));d=d[0] if isinstance(d,list) else d;print(d.get('result_url') or '')" $j 2>/dev/null)
  [ -n "$u" ] && curl -s -o $n.png "$u" && echo "got $n"; done
