# G038 FightShip -- Visual Benchmarking Report

**Date**: 2026-12-10
**Purpose**: 모바일 해전/IO/브롤 계열 게임의 비주얼 분석 -> G038 파이트쉽 개선 레퍼런스
**현재 G038 스택**: three.js r158 로우폴리 3D + 2D 캔버스 오버레이, 단색 바다 셰이더, 절차 생성 선박, 2D 파티클 이펙트

---

## 1. 모바일 해전 게임

### 1-1. Modern Warships: Naval Battles (Cube Software, 2021~)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 사실적(Realistic). 실제 군함 도면 기반 고폴리 3D 모델. 현대전함+미래 무기 혼합. [근거: Google Play 공식 설명 "80+ models made according to drawings and natural characteristics"] |
| **물/바다** | 커스텀 엔진의 다이내믹 오션. 선체 주변 거품(wake foam) 물리 연산, 가스 터빈 열왜곡 등 디테일. 날씨/조명에 반응하는 실시간 반사/굴절. [근거: askapp.top 리뷰 "razor-sharp hull plating textures, realistic water wake foam physics"] |
| **캐릭터/유닛** | 함선 80종+, 무기 200종+. 최근 데칼 시스템(5장) 추가로 커스터마이징 강화. 색상보다 형태(실루엣)로 구분. [근거: YouTube 데칼 업데이트 영상] |
| **이펙트** | 미사일 궤적, 폭발 파편, 수면 충격파 등 고퀄리티 파티클. 물 표면 변형 + 거품 + SSS(서브서피스 스캐터링) 조합. [근거: 80.lv "World of Warships" 기술 분석 -- 동일 엔진 계열] |
| **UI** | 모던 밀리터리 UI. 어두운 배경 + 녹색/흰색 텍스트. HUD는 미니맵+체력바+무기슬롯. 함선 선택 화면은 3D 프리뷰+회전. |

### 1-2. Battle of Warships: Naval Blitz

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 사실적이지만 Modern Warships보다 약간 단순화. WWII~현대 혼합. [근거: Apple App Store 스크린샷] |
| **물/바다** | v1.4 업데이트에서 "new realistic water" 도입. 선박 그림자, 태양 플레어 효과 추가. 폭풍/안개 등 동적 날씨. [근거: Softonic 리뷰 "Weather effects like storms and fog"] |
| **이펙트** | 수면 폭발 시 표면 변형 파티클 + 일반 스플래시 파티클을 분리 사용. [근거: 80.lv 기술 분석 "special particles for surface deformation + ordinary particles for splashes"] |

### 1-3. WARSHIP BATTLE: 3D World War II (Joycity)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | WWII 고증 기반 사실적 3D. 실제 군함 재현에 집중. 360도 환경 회전 가능. [근거: Google Play "vivid 3D graphics, extremely realistic battleships designed based on real models"] |
| **물/바다** | 중간 수준. 모바일 최적화를 위해 반사는 단순화하되 파도 움직임과 색감으로 보완. |
| **UI** | 군사 시뮬 느낌. 미션 선택 + 함선 커스텀 화면 분리. |

### 해전 카테고리 핵심 인사이트

> **G038에 가장 관련 있는 것**: 이 카테고리는 사실적(Realistic) 방향이므로 G038의 로우폴리 카툰 방향과는 직접적으로 겹치지 않음. 그러나 **물 표현 기법**에서 배울 점이 큼:
> - "표면 변형 파티클"과 "스플래시 파티클"을 분리하는 기법은 2D 파티클 기반인 G038에도 적용 가능 [추정: 레이어드 파티클 접근은 렌더링 비용 대비 효과가 큼]
> - 선체 wake(항적)를 텍스처 스탬프로 처리하는 방식은 three.js에서도 구현 가능 [근거: CozyShipOnWater 프로젝트가 three.js로 "hull displacement, bow wave, Kelvin wake, foam" 구현]

---

## 2. 하이퍼캐주얼/IO 게임 (브라우저/모바일 경량)

### 2-1. Diep.io (Miniclip, 2016~)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 미니멀 기하학(Minimalist Geometric). 직교 카메라의 2D 벡터. 원, 사각형, 삼각형 등 기본 도형만 사용. [근거: Wikipedia "minimalist graphics using basic shapes and colors"] |
| **색상 체계** | 극도로 명확한 역할별 색분리: 시안(내 탱크), 빨강(적), 노랑(약한 먹이), 핑크(중간), 보라(강한). 혼전에서도 즉시 판독 가능. [근거: seeles.ai 게임 설명] |
| **이펙트** | 총알 충돌 시 단순 파티클 버스트. 효과는 최소한이나 **피드백 느낌**은 확실함. |
| **UI** | 화면에 거의 아무것도 없음. 체력바+레벨+스킬포인트만. 미니멀의 극치. |

### 2-2. Surviv.io (Kongregate 인수, 2018~)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 미니멀 2D 톱다운. 플레이어는 원+총기 형태. 고채도 색상으로 아이템 종류 구분. [근거: survivio-idea.fandom.com Art Guide "simplistic shapes and outlines, typically with highly saturated colors"] |
| **무기/아이템** | "서바이브IO 스타일"이라는 자체 아트 가이드가 존재. 단순한 형태 + 굵은 외곽선 + 채도 높은 색으로 통일감. |
| **이펙트** | 총격 시 머즐플래시 + 탄환 궤적 + 충돌 파티클. 단순하지만 타격감 전달에 충분. |

### 2-3. 1v1.lol (JustBuild)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 포트나이트 영감의 3D 카툰. 브라우저 게임 중 가장 높은 비주얼 품질 중 하나. [근거: 1v1lol.us.com "build-and-shoot style Fortnite made famous"] |
| **색상/캐릭터** | 밝은 카툰 색감. 캐릭터 스킨 커스터마이징으로 수익화. |
| **UI** | 모바일 최적화된 큰 버튼. 빌드/무기 전환 직관적. |

### 2-4. Zombs Royale (End Game Interactive)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 단순 2D 톱다운. 100인 배틀로얄을 2D로 구현. [근거: Wikipedia "simple 2D graphics and a top-down perspective"] |
| **무기/아이템** | 색상 등급 체계(흰<초<파<보<금). 아이콘은 작지만 색으로 즉시 구분. |
| **이펙트** | 경량. 총알 궤적 + 피격 하이라이트 정도. |

### IO 카테고리 핵심 인사이트

> **G038에 가장 관련 있는 것**: 이 카테고리가 G038와 가장 직접적으로 경쟁하는 영역.
> - **가독성이 왕**: Diep.io의 "역할별 색분리"는 3v3 팀전인 G038에 필수. 아군/적군 색 대비 극대화 필요.
> - **미니멀이지만 피드백은 확실**: 적은 파티클이라도 타이밍과 크기 변화(ease-out)로 타격감 전달. [추정: 2D 파티클 개수보다 애니메이션 커브가 더 중요]
> - **아이콘 통일감**: Surviv.io처럼 "자체 아트 가이드" 수준의 일관성 필요. G038의 AI 생성 이미지 + 선 아이콘 혼재가 가장 큰 약점.
> - **1v1.lol이 증명**: 브라우저 게임도 3D 카툰으로 고품질 비주얼 가능. three.js 기반 G038에 직접 적용 가능한 레퍼런스.

---

## 3. 브롤스타즈 계열 (3v3 탑다운 아레나)

### 3-1. Brawl Stars (Supercell, 2018~) -- **최우선 레퍼런스**

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 카툰 3D + 아이소메트릭 뷰. "2D 스타일을 3D 이펙트로" 철학. 과장된 비율, 밝은 색상, 굵은 검정 외곽선으로 모든 오브젝트를 평면적으로 보이게 하면서도 깊이감 부여. [근거: retrostylegames.com "cartoon effect is achieved by minimizing reflections, making objects very flat and adding a black stroke around each game object"] |
| **물/바다** | (해전 아님) 그러나 물 맵 존재. 단순 색상 블록 + 약간의 애니메이션 패턴. 심플하지만 맵 가독성 우선. |
| **캐릭터/유닛** | 60개+ 브롤러, 각각 고유한 실루엣. 먼 거리에서도 누구인지 즉시 구분. 색상 대비 극대화. 아군=파랑, 적=빨강 아우라. [근거: Pratt IxD "ability cooldowns, damage indicators, hit effects designed to communicate information rapidly"] |
| **이펙트** | Flash(현 Animate)로 제작한 카투닉 VFX. 커스텀 셰이더 없이 기본 색상 블렌딩 셰이더 + 단순 평면 파티클 + 제한된 색 팔레트 + 프레임 애니메이션으로 구현. 폭발은 "공중 부분"과 "지면 부분"을 분리해 랜덤 조합으로 반복감 감소. [근거: realtimevfx.com "Very Cartoonic VFX for Brawl Stars made with Flash" + Behance VFX 포트폴리오] |
| **UI** | 굵은 외곽선 + 채도 높은 색상 + 커스텀 아이콘. 에너지틱하면서 접근성 높음. 화면이 절대 복잡해 보이지 않음. 공격 범위를 흰색 원으로 항상 표시. [근거: Medium UX 분석 "players always see a white attack radius"] |
| **핵심 교훈** | "리소스가 제한될수록 카투닉 스타일이 유리하다." Supercell VFX 팀은 엔진이 커스텀 셰이더를 지원하지 않는 제약 하에서 최대 효과를 뽑았음. G038도 같은 상황. [근거: coloso.global Supercell VFX 강의 설명] |

### 3-2. Zooba: Zoo Battle Arena (Wildlife Studios)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 3D 카툰. 동물 캐릭터에 과장된 표정/포즈. 밝은 색감 + 추상적 브러시스트로크 배경. [근거: ArtStation 포트폴리오 "Zooba - Artdump" + Behance UI/UX] |
| **캐릭터** | 동물별 고유 실루엣 + 성격 반영(사자=핫템퍼 탱커, 에키드나=민첩). 멀리서도 즉시 구분. [근거: NamuWiki 캐릭터 목록] |
| **환경** | 3D 맵 아트가 매우 디테일. ArtStation에 "Arena Revamp" 사례 있음 -- 맵 리뉴얼로 비주얼 품질 대폭 상승. |
| **UI** | Behance에 UI/UX 케이스 스터디 공개. 모바일 최적화된 큰 아이콘, 직관적 레이아웃. |

### 3-3. Tanks A Lot (Highcore Labs)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 카툰 3D. "어린이 만화 같은 유머러스한" 탱크 디자인. 밝은 색상 + 읽기 쉬운 실루엣 + 팀별 색 코딩. [근거: captain-droid.com "colorful cartoonish design style"] |
| **이펙트** | 폭발/피격 파티클이 "피해 심각도를 전달하되 프레임버퍼를 압도하지 않도록" 튜닝. [근거: apktek.com "particle effects tuned to communicate severity without overwhelming the framebuffer"] |
| **UI** | 체력바, 쿨다운 아이콘, 미니맵 모두 "작은 화면에서의 가독성" 최우선 설계. [근거: 동일 출처 "designed for legibility on small screens"] |

### 3-4. Battle Bay (Rovio, 2017~2023)

| 항목 | 분석 |
|---|---|
| **아트 스타일** | 3D 카툰. 밝고 활기찬 색감. 해전 + 카툰의 조합으로 **G038과 가장 직접적으로 비교 가능**. [근거: Pocket Gamer 리뷰 "eye-catching 3D graphics with a bright cartoon style"] |
| **물/바다** | 큰 파도가 실제로 보트를 위아래로 흔듦 -> 사격 타이밍에 영향. 사격+빛+물결의 조합이 "활기차면서도 극적". [근거: Medium 리뷰 "ocean swells cause your boat to rise and fall, forcing you to time your shots" + digitalchumps "shooting, light and water waves"] |
| **캐릭터/유닛** | 선박 커스터마이징 (파츠 조합). 각 선박 유형별 뚜렷한 실루엣 차이. |
| **핵심 교훈** | 카툰 해전이라는 니치를 증명한 게임. 물이 단순한 배경이 아니라 "게임플레이에 영향을 주는 액티브 요소"로 작동할 때 훨씬 매력적. [추정: G038의 평면 바다를 약간의 높낮이 변화만 추가해도 체감 품질이 크게 오를 것] |

### 브롤 카테고리 핵심 인사이트

> **G038에 가장 관련 있는 것**: Brawl Stars의 VFX 철학 + Battle Bay의 카툰 해전 아트.
> - **검정 외곽선(outline)**: three.js에서 셰이더 한 줄로 추가 가능. 로우폴리 모델에 외곽선만 추가해도 "의도된 스타일"로 보임. [근거: Brawl Stars "black stroke around each game object"]
> - **제한된 팔레트**: Brawl Stars VFX는 2-3색 팔레트 + 프레임 애니메이션. 화려함이 아니라 타이밍과 형태 변화로 승부.
> - **Battle Bay의 액티브 오션**: 파도가 게임플레이에 개입하는 구조. G038에 적용하면 차별화 포인트.

---

## 4. 카테고리 횡단 비교표

| 기준 | 해전 사실적 (Modern Warships) | IO 미니멀 (Diep.io) | 브롤 카툰 (Brawl Stars) | **G038 현재** |
|---|---|---|---|---|
| **아트 방향** | 사실적 3D | 미니멀 2D 벡터 | 카툰 3D + 외곽선 | 로우폴리 3D (방향 불명확) |
| **물 표현** | 리얼 셰이더 (반사+굴절+SSS) | 없음/단색 | 단순 색블록+패턴 | 단색+셰이더 물결 |
| **유닛 구분** | 형태(실루엣) | 색상 | 실루엣+색상+외곽선 | 색상만 (약함) |
| **이펙트 접근** | 고퀄 파티클+물리 | 최소 파티클+확실한 피드백 | 카투닉 프레임 애니메이션 | 2D 파티클 (기본) |
| **아이콘 통일감** | 군사 UI 일관성 | 기하학 도형 일관성 | 커스텀 아이콘 일관성 | AI 생성+선 아이콘 혼재 |
| **UI 느낌** | 밀리터리 모던 | 초미니멀 | 에너지틱 카툰 | 미정의 |

---

## 5. G038 FightShip에 적용할 수 있는 개선 방향 5가지

### 개선 1: 카툰 아이덴티티 확립 -- "검정 외곽선 + 플랫 셰이딩"

**현재 문제**: 로우폴리 3D인데 카툰도 아니고 사실적도 아닌 "어중간한" 비주얼.
**해결**: Brawl Stars식 검정 외곽선(outline shader)을 모든 3D 오브젝트에 적용. three.js에서 `BackSide` 메시를 약간 확대한 검정 메시로 겹치는 2-pass 방식이 가장 가볍다. 동시에 조명을 단순화(1 directional + ambient)하고 반사를 최소화해 "의도된 플랫" 느낌을 만든다.
**기대 효과**: "싸 보이는 로우폴리"가 "의도된 카툰 스타일"로 전환. [근거: Brawl Stars "minimizing reflections making objects very flat + black stroke"]
**난이도**: 낮음 (셰이더 + 머티리얼 조정만)

### 개선 2: 바다를 "살아 있는 무대"로 -- Gerstner 파도 + Wake 텍스처

**현재 문제**: 단색 평면 + 셰이더 물결은 "배가 물 위가 아니라 판 위에 있는" 느낌.
**해결**: (a) 기존 평면 메시에 Gerstner 파도 셰이더 적용 (three.js 공식 예제 `webgl_shaders_ocean` 활용). 색상은 카툰에 맞게 2-3톤 그라데이션(진한 파랑/중간 파랑/하이라이트 흰). (b) 선박 이동 시 wake(항적) 텍스처를 평면에 스탬프 -- CozyShipOnWater 프로젝트가 "Perlin-noise + hull displacement + bow wave + Kelvin wake + foam"을 three.js r170으로 구현한 오픈소스 레퍼런스. (c) Battle Bay처럼 약간의 파도 높낮이가 선박을 흔들면 체감 품질 급상승.
**기대 효과**: 바다가 "배경"에서 "무대"로 승격. 선박 이동의 무게감/역동성 부여.
**난이도**: 중간 (셰이더 작업 + 버텍스 변형)
[근거: github.com/Codexzier/CozyShipOnWater, ilikekillnerds.com Tidewater 프로젝트]

### 개선 3: 아이콘/아이템 비주얼 통합 -- "한 가지 스타일로 전부 다시"

**현재 문제**: AI 생성 이미지(Higgsfield)와 선 아이콘이 혼재해 "스타일이 2개인 게임"처럼 보임. Surviv.io의 아트 가이드가 증명하듯 IO 게임에서 아이콘 일관성은 프로 느낌의 핵심.
**해결**: (a) 모든 아이템/무기/모듈 아이콘을 "굵은 외곽선 + 플랫 색상 + 최대 4색" 규칙으로 통일. (b) 48x48 / 64x64 기준 가독성 테스트. (c) AI 이미지를 쓰더라도 후처리로 외곽선 추출 + 플랫 색상 변환 파이프라인 구축.
**기대 효과**: "인디 프로토타입"에서 "의도된 스타일을 가진 게임"으로 인식 전환.
**난이도**: 중간 (디자인 작업 + 에셋 교체)

### 개선 4: 이펙트 업그레이드 -- "레이어드 카투닉 VFX"

**현재 문제**: 2D 파티클이 단조로움. 폭발/피격/스킬 발동 시 "무언가 터지긴 하는데 별로 안 시원한" 느낌.
**해결**: Brawl Stars VFX 팀 접근법 차용:
- 폭발 = "공중 파트(연기+불꽃 프레임 애니메이션)" + "지면/수면 파트(원형 충격파 스프라이트)" 2레이어 분리
- 피격 = 작은 흰색 플래시(1프레임) + 색상 파편(3-5개, ease-out 이동 후 소멸)
- 스킬 = 차징 시 원형 글로우(크기 증가) + 발사 시 역방향 반동 파티클
- **색상 제한**: 이펙트당 최대 2-3색. 아군=파랑 계열, 적=빨강 계열로 고정
- 핵심은 파티클 "개수"가 아니라 **스케일 애니메이션 커브**(빠르게 커졌다가 천천히 줄어드는 ease-out)
**기대 효과**: 타격감과 시각적 만족도 대폭 상승. 성능 부담 최소.
**난이도**: 중간 (스프라이트시트 제작 + 파티클 시스템 튜닝)
[근거: realtimevfx.com Brawl Stars VFX 스레드, Behance Woohyun Kim VFX 포트폴리오]

### 개선 5: UI 아이덴티티 -- "브롤스타즈급 가독성 + 해전 테마"

**현재 문제**: UI가 정의되지 않은 기본 스타일. 게임의 "브랜드"가 없음.
**해결**:
- **색상 체계 확립**: 배경=짙은 남색, 강조=주황/노랑, 아군=하늘색, 적=빨강. Brawl Stars처럼 채도 높게.
- **굵은 라운드 폰트**: 카툰 느낌의 볼드 산세리프(예: Rubik, Nunito Bold). 모든 텍스트에 얇은 검정 외곽선.
- **체력바**: 캐릭터 위 floating. 아군=녹색, 적=빨강. Brawl Stars처럼 흰색 공격 범위 표시 추가.
- **모듈/아이템 슬롯**: 하단 고정. 쿨다운은 시계방향 원형 오버레이 (Tanks A Lot 참조). 작은 화면 가독성 최우선.
- **킬 피드/점수**: 화면 상단 간결하게. 3v3이므로 양 팀 아이콘+점수만.
- **로비/결과 화면**: 선박 3D 프리뷰 + 스탯. Modern Warships의 함선 뷰어처럼 회전 가능하게.
**기대 효과**: "게임 같은 느낌". 플레이 중 필요한 정보가 즉시 읽히고, 메뉴에서는 수집 욕구 자극.
**난이도**: 중간~높음 (전체 UI 리디자인)
[근거: Behance "Brawl Stars UI/UX 2025", Pratt IxD 디자인 비평]

---

## 6. 우선순위 제안

| 순위 | 개선 | 이유 |
|---|---|---|
| 1 | **개선 1: 외곽선+플랫** | 가장 적은 노력으로 가장 큰 인식 변화. "의도된 스타일" 확립 |
| 2 | **개선 3: 아이콘 통일** | AI+선 아이콘 혼재가 현재 가장 눈에 띄는 "아마추어" 신호 |
| 3 | **개선 4: 이펙트 레이어** | 타격감이 게임 재미의 핵심. 2D 파티클 기반에서도 개선 여지 큼 |
| 4 | **개선 2: 바다 업그레이드** | 체감 품질 대폭 상승이지만 셰이더 작업 필요 |
| 5 | **개선 5: UI 리디자인** | 전체 리디자인은 가장 큰 작업이므로 마지막. 하지만 로비 경험은 리텐션에 직결 |

---

## Sources

- [Brawl Stars Art Style: Game Design Inspiration and Evolution](https://retrostylegames.com/blog/game-art-design-like-brawl-stars/)
- [Exploring the Art Style of Brawl Stars (ArtStation)](https://www.artstation.com/blogs/retrostylegames/83LV7/exploring-the-art-style-of-brawl-stars)
- [Very Cartoonic VFX for Brawl Stars made with Flash (Real Time VFX)](https://realtimevfx.com/t/very-cartoonic-vfx-for-brawl-stars-made-with-flash/11032)
- [Brawl Stars VFX - Woohyun Kim (Behance)](https://www.behance.net/gallery/87326109/Brawl-Stars-VFX?locale=en_US)
- [Supercell Brawl Stars FX Team Guide (Coloso)](https://coloso.global/en/products/vfxstudio-octopostudio-us)
- [Brawl Stars UI/UX 2025 (Behance)](https://www.behance.net/gallery/239453593/Brawl-Stars-UIUX-2025)
- [Design Critique: Brawl Stars (Pratt IxD)](https://ixd.prattsi.org/2025/02/design-critique-brawl-stars/)
- [Analyzing the User Experience of Brawl Stars (Medium)](https://medium.com/@VladArtym/analyzing-the-user-experience-of-brawl-stars-7599c99c47ed)
- [Zooba - Artdump (ArtStation)](https://www.artstation.com/artwork/JexeGR)
- [Zooba UI/UX (Behance)](https://www.behance.net/gallery/189545655/Zooba-Zoo-Battle-Arena-UI-UX)
- [Battle Bay Review (Pocket Gamer)](https://www.pocketgamer.com/battle-bay/review/)
- [Battle Bay - A Real-Time Battle On Water Arena (Medium)](https://medium.com/@oishiparsiaa/battle-bay-a-real-time-battle-on-water-arena-1ecb2d4dbcc)
- [Modern Warships (Google Play)](https://play.google.com/store/apps/details?id=com.Shooter.ModernWarships&hl=en_US)
- [The Tech Behind World of Warships (80.lv)](https://80.lv/articles/the-tech-behind-world-of-warships)
- [Naval Clash Official](https://www.navalclash.com/)
- [CozyShipOnWater (GitHub)](https://github.com/Codexzier/CozyShipOnWater)
- [Tidewater Three.js Ocean Kit](https://ilikekillnerds.com/2026/05/21/i-built-tidewater-threejs-ocean-kit/)
- [Three.js Ocean Water Shader (Gerstner Waves)](https://threejsdemos.com/demos/shaders/water)
- [Low Poly Warships 3D (itch.io)](https://adielfru.itch.io/low-poly-warships-3d/devlog/1835492/threejs-aim-a-warship-turret-at-any-target-yaw-gun-elevation-in-20-lines-low-poly-warships-3d-is-out)
- [Hypercasual Game Art Guide (Pixune)](https://pixune.com/blog/hypercasual-game-art-guide/)
- [Hypercasual Games UI/UX Design Guide (Pixune)](https://pixune.com/blog/hypercasual-games-ui-ux-design-guide/)
- [Surviv.io Art Guide (Fandom Wiki)](https://survivio-idea.fandom.com/wiki/Art_guide)
- [Diep.io (Wikipedia)](https://en.wikipedia.org/wiki/Diep.io)
- [Best Mobile Game UI Designs 2026 (Pixune)](https://pixune.com/blog/best-examples-mobile-game-ui-design/)
- [Tanks A Lot (Captain Droid)](https://captain-droid.com/en/games/arcade/tanks-a-lot/)
