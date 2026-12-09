# 게임 제작 도구(플러그인) 활용 가이드

2026-12-09 · Command Center 지시 #160 · 등록: `agents/command-center/config/tools.json` (scope `game-lab`)

사용자가 지정한 도구 4개를 확인한 결과입니다. 세 개는 설치했고, 하나는 같은 이름의 쓸 만한 도구가 없어 sprite-gen의 동영상 모션 기능으로 대신합니다.

| 도구 | 하는 일 | 출처 · 버전 | 설치 위치 | 상태 |
|---|---|---|---|---|
| **PixelOE** | 그림 → 픽셀아트 (대비 기반 축소 · 외곽선 · 색 줄이기) | PyPI `pixeloe` 1.0.0 · [KohakuBlueleaf/PixelOE](https://github.com/KohakuBlueleaf/PixelOE) · Apache-2.0 | `tools/pixeloe-venv/` (Python 3.11 + torch, 약 940MB) | 설치 · 변환 확인 |
| **pixelfx** | 코드로 그리는 픽셀 이펙트 244종 (폭발·물·번개·투사체…) | GitHub [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) 0.3.1 @5294518 · MIT | `tools/vendor/pixelfx/` (소스만) | 받아 둠 · 실행 안 해 봄 |
| **sprite-gen** | 그림 1장 → 상태별 스프라이트 시트(atlas) / 동영상 → 투명 반복 모션 | GitHub [aldegad/sprite-gen](https://github.com/aldegad/sprite-gen) 4.4.0 @42a5a49 · Apache-2.0 | `tools/vendor/sprite-gen/` + CLI `tools/sprite-gen-venv/bin/sprite-gen` | 설치 · `--help` 확인 |
| **2dimage2motion** | 2D 그림 → 모션 | 같은 이름의 PyPI·GitHub 도구 없음 (검색 결과는 별 0개 개인 웹앱뿐) | — | 설치 안 함 → **§4 Seedance + sprite-gen** 으로 대체 (테스트 완료) |

설치물은 모두 `.gitignore` 에 있어 저장소에 올라가지 않습니다. 다른 기기에서는 아래 명령으로 다시 만듭니다.

```bash
cd ~/Desktop/NHC/ventures/game-lab
uv venv -p /opt/homebrew/bin/python3.11 tools/pixeloe-venv && VIRTUAL_ENV=tools/pixeloe-venv uv pip install pixeloe==1.0.0
git clone --depth 1 https://github.com/patch-gg/pixelfx tools/vendor/pixelfx
git clone --depth 1 https://github.com/aldegad/sprite-gen tools/vendor/sprite-gen
uv venv -p /opt/homebrew/bin/python3.11 tools/sprite-gen-venv && VIRTUAL_ENV=tools/sprite-gen-venv uv pip install -e tools/vendor/sprite-gen
```

지우기: `rm -rf tools/pixeloe-venv tools/sprite-gen-venv tools/vendor/{pixelfx,sprite-gen}` 후 `tools.json` 항목을 뺍니다.

---

## 1. PixelOE — 그림을 픽셀아트로

**맞는 게임:** 레트로·도트 톤 게임, 그림이 작게 보이는 탑뷰(함선·유닛), Higgsfield 그림을 '한 세트처럼' 맞추고 싶을 때(색 수를 줄이면 톤이 통일됨).
**안 맞는 경우:** 3D 화면, 큰 일러스트(배경·키아트), 아주 어두운 그림(세부가 뭉개짐).

G038 샘플 — `G038_broadside/art/make_pixel.py`:

```bash
tools/pixeloe-venv/bin/python G038_broadside/art/make_pixel.py 96     # 목표 크기(칸 수)
```

- 입력 `G038_broadside/assets/ships/v2/ship_*.png` (1024², 투명) → 출력 `assets/ships/v2/pixel/ship_*.png` (96×96) + `ship_*@4x.png` (보기용)
- 설정: `mode="contrast"`, `patch_size=8`, `thickness=2`(외곽선), `colors=32`(k-means)
- **투명도 주의:** PixelOE는 알파를 다루지 않습니다. 색은 어두운 바다색 위에 깔아 변환하고, 알파는 같은 칸 크기로 따로 줄여 0/255로 자릅니다
- 게임에 넣을 땐 `image-rendering: pixelated` (CSS) / `ctx.imageSmoothingEnabled = false` (캔버스) / `NearestFilter` (three.js)

**G038 결과 (10장):** 실루엣과 색 톤이 잘 유지됩니다. 황금여명 계열(갈레온·드래카르·정크선·거북선)이 특히 깔끔합니다. 유령 해적선·스텔스함 같은 어두운 그림은 세부가 뭉개집니다. 추가 스킨으로 쓰려면 이 두 장은 `contrast`·`colors` 를 올려 다시 뽑거나 밝은 원본이 필요합니다. 스킨 적용 여부는 사용자 결정입니다.

## 2. pixelfx — 픽셀 이펙트 (브라우저에 바로 넣을 수 있음)

**맞는 게임:** 캔버스 2D 게임 전부 — 타격·폭발·마법·날씨·UI 연출(코인·콤보·카운트다운)·화면 전환. 액션·RPG·퍼즐 보상 연출.
**안 맞는 경우:** 3D 셰이더 이펙트가 이미 있는 게임(G038 3D 화면)은 질감이 섞입니다. 픽셀 해상도 캔버스를 따로 두고 위에 얹어야 합니다.

### game/index.html 에 인라인하는 방법 (CDN 금지 규칙 지킴)

pixelfx는 의존성 없는 ES 모듈(`src/core/*.js` 약 127KB + 이펙트 파일당 수 KB)입니다. G038처럼 esbuild로 한 파일에 묶어 `<script>` 로 넣습니다.

```js
// src/fx-entry.js — 쓸 이펙트만 import
import { createFrame, clearFrame, createFx, composite } from "../../tools/vendor/pixelfx/src/core/index.js";
import * as bigBoom from "../../tools/vendor/pixelfx/src/fx/explosions/big-explosion.js";
import * as splash from "../../tools/vendor/pixelfx/src/fx/water/splash.js";
window.PFX = { createFrame, clearFrame, createFx, composite, fx: { bigBoom, splash } };
```

```bash
# tools/js 의 esbuild(버전 고정)로 IIFE 한 덩어리 → template 의 자리표시에 넣기 (G038 build.mjs 와 같은 방식)
tools/js/node_modules/.bin/esbuild src/fx-entry.js --bundle --minify --format=iife --outfile=/tmp/pfx.js
```

게임 루프에서는 픽셀 해상도 프레임(예: 320×180)에 그린 뒤 `composite` → `putImageData` 하고, 캔버스를 `image-rendering: pixelated` 로 키웁니다(README §use one). 이펙트마다 `palette`(어두움→밝음 색 배열)를 넘기면 코드 수정 없이 색을 바꿀 수 있어 컨셉 톤(황금여명·철의황혼)에 맞추기 쉽습니다.

**엔진용 시트:** `node tools/render.mjs <분류/이름> --sheet` → 투명 PNG 격자 + Aseprite JSON. *주의: 이번 작업에서 이 스크립트는 자동 권한 검사에 막혀 실행하지 못했습니다. 처음 실행할 때 사용자 확인을 받습니다.*

라이선스 MIT — 게임에 넣을 때 파일 머리에 `pixelfx (MIT) patch-gg` 를 남깁니다. `src/core/sim.js` 등 일부는 Hugo Duprez 코드를 고친 것이므로 `NOTICE.md` 도 같이 확인합니다.

## 3. sprite-gen — 스프라이트 시트 · 모션 (2dimage2motion 대신)

**맞는 게임:** 캐릭터·몬스터가 걷고·공격하는 게임(액션·RPG·러너), 상태별 애니메이션(대기·걷기·공격·피격)이 필요한 2D 게임.
**안 맞는 경우:** 탑뷰 함선처럼 '돌기만 하는' 물체 — 회전은 코드로 충분합니다.

| 파이프라인 | 흐름 | 쓰임 |
|---|---|---|
| **A · atlas rows** | `prepare → gen / gen-set → extract → compose-atlas` | 그림 1장 → 상태별 줄 생성 → 크로마 배경 → 진짜 투명 → 프레임 추출 → atlas + `manifest.json` |
| **B · video → loop** (= 2dimage2motion) | `video-canvas → video → video-frames → video-loop` | 그림 1장 → 동영상 모델 → 투명 반복 모션 |
| C · 유틸 | `cutout · slice-sheet · unpack-atlas` | 이미 있는 시트 자르기·배경 지우기 (생성 없음, 비용 0) |
| D · 후처리 | `recolor · export-pngs · export-aseprite` | 팀색 바꾸기 등 |

- A·B는 **외부 이미지·동영상 모델을 부릅니다(유료).** 어떤 모델을 쓸지와 비용은 매번 사용자에게 먼저 확인합니다. C·D는 로컬에서만 돌아 비용이 없습니다
- Claude 스킬(`SKILL.md`)은 아직 `.claude/` 에 복사하지 않았습니다. 쓰기로 하면 TOOLS.md 규칙 4(내용을 읽고 확인한 뒤 폴더째 복사)를 따릅니다
- 결과 atlas는 PNG + JSON이므로 build 스크립트에서 base64로 HTML에 넣습니다(G038 `art/web` 방식)

---

## brief.md 작성 기준에 더할 것 (game-designer)

brief의 '그림·연출' 절에 아래 한 줄을 적습니다.

> **도구:** 그림 톤 = (원본 그림 / PixelOE 픽셀아트) · 이펙트 = (직접 그림 / pixelfx: 쓸 이펙트 이름) · 움직이는 캐릭터 = (없음 / sprite-gen A·B)

| 게임 유형 | PixelOE | pixelfx | sprite-gen |
|---|---|---|---|
| 탑뷰 슈팅·해전 (G038) | ○ 추가 스킨 | △ 2D 화면일 때만 | × |
| 횡스크롤 액션·러너 | ○ | ◎ 타격·먼지 | ◎ 걷기·공격 |
| 퍼즐·두뇌 (아이용 포함) | △ 레트로 톤일 때 | ◎ 보상·콤보 연출 | × |
| 턴제 RPG | ○ | ◎ 마법·상태이상 | ○ 대기·공격 |
| 3D 게임 | × | × | × |

◎ 강하게 추천 · ○ 맞으면 사용 · △ 조건부 · × 안 맞음

---

## 4. 2dimage2motion 대안 — Higgsfield Seedance 2.0 + sprite-gen (2026-12-09 채택)

### 후보 비교

| 후보 | 로컬 실행 | 스프라이트 모션 적합 | 추가 설치 부담 | 판단 |
|---|---|---|---|---|
| **Higgsfield Seedance 2.0** (+ sprite-gen 프레임 추출) | × 클라우드(이미 쓰는 Higgsfield 명령줄 도구) | ○ 프롬프트로 '제자리 흔들림·카메라 고정' 지시 가능, 결과를 투명 반복 프레임으로 | **없음** (higgsfield 명령줄 도구 · sprite-gen 이미 설치) | **채택** — 1장 테스트 성공 |
| AnimateDiff (guoyww, ⭐12k, Apache-2.0) | △ Mac MPS 가능하나 느림 | △ 글→영상 중심, 그림 1장 고정은 약함 | SD1.5 가중치 ~4GB + 모션 모듈 ~1.8GB + diffusers | 보류 — 2024-07 이후 갱신 없음 |
| Stable Video Diffusion (Stability, generative-models ⭐27k) | △ diffusers 로 가능, Mac에선 매우 느리고 메모리 큼 | × 카메라가 움직이는 실사 영상용, 14~25프레임 576×1024 | 가중치 ~9GB, 비상업 조건 있는 자체 라이선스 | 제외 |
| DragNUWA / DragAnything (⭐720 / ⭐504) | × CUDA 전제 연구 코드 | ○ 궤적으로 움직임 지정은 매력적 | SVD 기반 + 라이선스 표기 없음 | 제외 |
| img2img 애니메이션 계열 (Deforum 등) | △ | × 프레임마다 그림이 바뀌어 스프라이트가 흔들림 | SD 가중치 | 제외 |
| (로컬·무료) sprite-gen `breathe` · `video-sway` | ○ | △ 이미 있는 반복 프레임에 숨쉬기·흔들림 층을 얹는 후처리 | 없음 | 보조 — 생성 없이 미세 움직임만 |

회사망: Seedance 는 외부(higgsfield.ai)로 그림을 올립니다. 외부 업로드가 안 되는 그림에는 쓰지 않습니다.

### 사용 예 (G038 갈레온 1장, 실제로 돌린 명령)

```bash
cd ~/Desktop/NHC/ventures/game-lab/G038_broadside
SG=../tools/sprite-gen-venv/bin/sprite-gen; M=assets/ships/v2/motion
# 1) 투명 그림 → 초록 배경 정사각(720²)  (python 몇 줄: 그림 잘라 15% 여백, #00ff00 위에)
# 2) 동작에 맞는 캔버스
$SG video-canvas --still $M/galleon_still_green.png --out $M/galleon_canvas.png --shape square --key green --view front
# 3) 그림 → 5초 영상 (Seedance 2.0 fast 480p, 소리 끔) — 5크레딧
higgsfield generate create seedance_2_0 --start-image $M/galleon_canvas.png --aspect_ratio 1:1 --resolution 480p --mode fast \
  --duration 5 --generate_audio false --wait --wait-timeout 15m \
  --prompt "Top-down game sprite of a galleon gently bobbing and rocking in place, sails billowing, flags fluttering. Locked static camera directly overhead, the ship stays centered. Solid flat pure green background stays perfectly uniform, no water, no shadows, no new objects."
# 4) 영상 → 투명 프레임(초록 키) → 이음매 없는 반복 구간
$SG video-frames --clip $M/galleon_seedance.mp4 --out-dir $M/frames --key green        # 121프레임 → frames/keyed
$SG video-loop --frames-dir $M/frames/keyed --out-dir $M/loop --cycle auto
```

**결과:** 121프레임에서 반복 구간 47프레임(24fps ≈ 2초, 이음매 차이 0.0016)을 찾았고 배경은 완전히 투명합니다. 돛·깃발이 펄럭이고 선체가 살짝 흔들리지만 움직임 폭은 작습니다. 보기용 GIF: `assets/ships/v2/motion/galleon_bob_preview.gif`.

**막힌 곳:** `video-loop` 마지막 단계(애니메이션 webp 저장)가 libwebp 1.5 이상(`img2webp -exact`)을 요구합니다. 지금 Mac 은 더 낮은 버전이라 `loop/cycle.refused/` 에 프레임만 남고 '실패'로 끝납니다. 프레임 자체는 정상이라 미리보기 GIF는 직접 만들었습니다. 고치려면 `brew install webp`(새 패키지 — 사용자 확인 후).

**게임에 넣기:** 반복 프레임을 한 줄 시트로 이어 붙여 base64 로 넣고 `drawImage` 로 프레임을 고릅니다(G038 `art/web` 방식). 프레임 수가 많으면 용량이 커지므로 12프레임 정도로 솎아 씁니다.

**움직임 더 크게:** 프롬프트에 'strong rocking, waves of motion in the sails' 처럼 세게 쓰거나 `--mode std` (비용 증가). 배가 화면 밖으로 움직이면 sprite-gen 이 가장자리 닿음으로 거부하니 '카메라 고정·제자리' 문구는 남깁니다.
