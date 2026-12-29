# 소리책
무료로 공개된 글과 음성을 모아 읽고 듣는 이북리더기용 웹앱(PWA).

- **동화** `data/stories/<언어>.json`: 언어끼리 쪽이 맞춰져 있어 대역으로 볼 수 있다. `a`는 쪽별 음성 유무(1/0).
- **고전** `data/classics/`: `index.json`의 `au`(장별 음성 주소 배열)가 있으면 ‘글+음성’, 없으면 ‘글만’으로 분류된다.
- **자료실** `data/sources.json`: 외부 사이트. `t`는 both / audio / text.

## 자료 이용 조건
- 동화 글·그림·음성: African Storybook, Global Storybooks. 작품별 CC BY 또는 CC BY-NC(**비상업**). 각 동화 마지막 쪽에 저작자와 조건을 표시한다.
- 영어 고전: Standard Ebooks (CC0). 그 외 언어: Project Gutenberg의 퍼블릭 도메인 원문.

## 데이터 다시 만들기
`tools/build_stories.py`, `tools/build_classics.py` 상단 설명 참고.
`build_stories.py` → `check_audio.py`(없는 음성 표시), `build_classics.py` → `link_librivox.py`(낭독 연결) 순서로 실행한다. 고전 낭독은 LibriVox(퍼블릭 도메인)를 archive.org에서 재생한다.
