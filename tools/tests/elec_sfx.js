// [elecsfx] 전기 소리 확인 (전기 바닥 파직·지지직·사라짐, 동시 고리 수, 전류 폭탄, 쇠창살 예고, 주인공 감전 + 지글 고리, 적 감전, 여왕 과부하·철구, 순환·저장, 미리 듣기 렌더)
// 총소리와 같은 검사 파일(gun_sfx.js)을 전기 부분만 돌림
process.env.GUNSFX_PART = 'elec';
require('./gun_sfx.js');
