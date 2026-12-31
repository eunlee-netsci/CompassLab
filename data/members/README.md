# 구성원 전용 게시판 — Members-only board

GitHub Pages 에는 서버가 없어서 로그인으로 막을 수 없습니다. 저장소에 올린 파일은
URL 만 알면 누구나 받을 수 있습니다. 그래서 이 게시판은 **문서를 암호화해서** 올리고,
비밀번호를 아는 사람의 브라우저에서만 풀어서 보여 줍니다.

| 파일 | 무엇인가 | 저장소에 올라가나 |
|---|---|---|
| `board.enc.json` | 암호문 (AES-GCM 256, PBKDF2-SHA256 250,000회) | **올라감** |
| `board.source.json` | 평문 원본 | 올라가지 않음 (`.gitignore`) |
| `../../tools/board/*.py` | 문서 본문 (한·영) | 올라가지 않음 (`.gitignore`) |

평문 두 가지는 저장소에 **절대 올리면 안 됩니다.** 올라가는 순간 암호화가 의미를 잃습니다.
대신 Dropbox 등에 따로 백업해 두세요. 새로 clone 하면 평문은 따라오지 않습니다.

## 비밀번호 바꾸기 · Changing the passphrase

1. `tools/encrypt_board.html` 을 브라우저로 그냥 엽니다 (설치·인터넷 불필요).
2. `data/members/board.source.json` 을 고르고 새 비밀번호를 두 번 입력합니다.
3. 내려받은 `board.enc.json` 을 이 폴더에 덮어쓰고 commit · push 합니다.

터미널을 선호하면 `python3 tools/encrypt_board.py` 도 같은 일을 합니다
(`pip install cryptography` 필요).

## 문서 고치기 · Editing a document

1. `tools/board/doc1.py` ~ `doc5.py` 중 해당 파일을 고칩니다. 각 항목은 `(종류, 한국어, English)` 꼴입니다.
2. `python3 tools/board/build_source.py` 로 `board.source.json` 을 다시 만듭니다.
3. 위의 비밀번호 바꾸기 2~3단계와 같은 방법으로 다시 암호화해서 올립니다.

## 한계 · What this does and does not do

- 비밀번호를 모르면 내용을 읽을 수 없습니다. 저장소를 통째로 받아도 암호문뿐입니다.
- 사람별 권한 구분은 없습니다. 비밀번호 하나를 전원이 공유합니다.
- 비밀번호를 아는 사람이 남에게 알려 주면 막을 방법이 없습니다. 구성원이 나가면 비밀번호를 바꾸세요.
