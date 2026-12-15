// FightShip v3 — GPT-Claude 계약서 (인터페이스 정의)
// 이 파일을 바꾸면 양쪽 에이전트 모두 업데이트 필요 → 사용자 승인 필수
//
// GPT 담당: scenes/, ui/, data/ — 화면, UX, 데이터
// Claude 담당: core/, systems/, entities/ — 로직, 최적화, 버그
//
// 파일 소유권:
//   GPT:    src/v3/scenes/*.js, src/v3/ui/*.js, src/v3/data/*.json
//   Claude: src/v3/core/*.js, src/v3/systems/*.js, src/v3/entities/*.js
//   공유:   src/v3/types.js (이 파일), src/v3/legacy.js (점진적 축소)

export { STEP_MAX } from './core/types.js';
export { CAM, camP, camFit, camFollow } from './core/camera.js';
export { SFX, audio, setMute, buzz } from './core/audio.js';
export { state } from './core/state.js';
export { stick, keys } from './core/input.js';
