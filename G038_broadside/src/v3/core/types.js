// FightShip v3 — 공유 타입/상수
// GPT-Claude 계약서: 이 파일의 export를 바꾸면 양쪽 모두 업데이트

/** 프레임당 step() 최대 호출 횟수 (탭 복귀 freeze 방지) */
export const STEP_MAX = 8;

/**
 * @typedef {Object} Ship
 * @property {number} i - 배열 인덱스
 * @property {string} id - 고유 ID
 * @property {string} s - 함종 키 (dd, ff, bb, ss, cr, ...)
 * @property {string} w - 무기 키 (gun, torp, msl, mine, ...)
 * @property {number} team - 0=파랑, 1=빨강
 * @property {number} x
 * @property {number} y
 * @property {number} hp
 * @property {number} max - 최대 HP
 * @property {number} dead - 0=살아있음, >0=죽은 후 경과
 * @property {boolean} [gone] - true=GC 대상 (모든 루프 skip)
 * @property {boolean} [noRespawn] - true=부활 없음 (미니언/포탑/지원전함)
 * @property {boolean} [bot] - true=AI
 */

/**
 * @typedef {Object} Match
 * @property {number} t - 경과 시간
 * @property {number} tick - 틱 카운터
 * @property {Ship[]} ships
 * @property {Object[]} proj - 투사체
 * @property {Object[]} forts - 등대
 * @property {Object[]} crates - 보급상자
 * @property {number[]} score - [팀0, 팀1]
 * @property {boolean} over
 * @property {number} win - -1=무승부, 0/1=이긴 팀
 * @property {boolean} [noShop] - true=상점 비활성화
 * @property {boolean} [noMapShop] - true=지도 상점 아이콘 숨김
 */
