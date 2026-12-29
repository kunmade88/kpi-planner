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

## 따라 읽기와 사전
- 데이터의 `q`는 문장 길이, `y`(고전)와 `q[쪽][1]`(동화)은 문장 시작 시각(초). `tools/align.py`가 합성 음성과 낭독을 비교해 계산하고 `tools/bake_sync.py`가 담는다. 시각이 없으면 앱이 글자 수로 어림한다.
- `data/dict/<언어>.json`: 책에 나오는 단어의 한국어 뜻. 영어·한국어 위키낱말사전을 [kaikki.org](https://kaikki.org) 추출본으로 가공했다. **CC BY-SA 4.0**(같은 조건으로 공유). `extract_wiktionary.py` → `vocab.js` → `build_dict.py`.
- 문장 번역은 사용자가 누를 때만 선택한 글을 [MyMemory](https://mymemory.translated.net)로 보낸다. 하루 무료 한도가 있다.

## 바깥 자료 (책 탭)
- **영어 원서**: `data/se/`에는 목록과 차례만 있고, 본문은 읽을 때 Standard Ebooks(CC0)의 GitHub 저장소에서 받는다. 저자와 번역자가 모두 1962년 이전에 사망한 것이 확인된 책만 싣는다. 낭독은 장 수와 장별 길이가 맞는 LibriVox 녹음만 연결했다. 읽는 자리는 글자 수로 어림해 문단 단위로 표시하고, "방금 들은 문장이 여기"로 맞출 수 있다.
- **오디오북**: `data/lv/`는 LibriVox 목록, 파일 정보는 archive.org에서 받는다.
- **구텐베르크**: `data/pg/`는 영어 외 언어 목록이며 보기와 EPUB은 사이트로 연결한다.
- **쉬운 위키**: Simple English Wikipedia API (CC BY-SA 4.0).
- `data/dict/en-more.json`: 원서용 추가 사전. 다시 만들기: `tools/build_catalog.py`, `tools/build_dict.py`. 한국어 제목은 `tools/ko_titles.txt`.
