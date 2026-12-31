#!/usr/bin/env python3
"""구성원 전용 게시판 문서를 암호화한다.

    python3 tools/encrypt_board.py            # 비밀번호를 물어본다
    python3 tools/encrypt_board.py --check    # 지금 파일이 풀리는지 확인

data/members/board.source.json (평문, .gitignore) 를 읽어
data/members/board.enc.json (암호문, 저장소에 올라감) 을 만든다.

설치가 필요하면:  pip install cryptography
설치하기 싫으면 tools/encrypt_board.html 을 브라우저로 열어 쓰면 된다.
"""
import argparse, base64, getpass, hashlib, json, os, sys
from pathlib import Path

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
except ImportError:
    sys.exit("cryptography 가 없습니다.  pip install cryptography\n"
             "또는 tools/encrypt_board.html 을 브라우저로 열어 쓰세요.")

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "members" / "board.source.json"
OUT = ROOT / "data" / "members" / "board.enc.json"
ITER = 250_000


def key_from(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITER, 32)


def encrypt(password: str) -> None:
    plain = SRC.read_bytes()
    json.loads(plain)                       # 형식 확인
    salt, iv = os.urandom(16), os.urandom(12)
    ct = AESGCM(key_from(password, salt)).encrypt(iv, plain, None)
    OUT.write_text(json.dumps({
        "v": 1, "kdf": "PBKDF2-SHA256", "iter": ITER,
        "salt": base64.b64encode(salt).decode(),
        "iv": base64.b64encode(iv).decode(),
        "ct": base64.b64encode(ct).decode(),
    }), encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)}  ({OUT.stat().st_size/1024:.0f} KB)")


def check(password: str) -> None:
    pack = json.loads(OUT.read_text(encoding="utf-8"))
    key = key_from(password, base64.b64decode(pack["salt"]))
    data = AESGCM(key).decrypt(base64.b64decode(pack["iv"]),
                               base64.b64decode(pack["ct"]), None)
    board = json.loads(data)
    print("열림 — 문서", len(board["docs"]), "개:",
          ", ".join(d["title"][0] for d in board["docs"]))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="암호문이 풀리는지 확인만 한다")
    a = ap.parse_args()
    pw = os.environ.get("BOARD_PASS") or getpass.getpass("비밀번호 / passphrase: ")
    if a.check:
        check(pw)
    else:
        if not SRC.exists():
            sys.exit(f"{SRC} 가 없습니다. 먼저 tools/board/build_source.py 를 실행하세요.")
        encrypt(pw)
        check(pw)
