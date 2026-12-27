from app.security import hash_password, verify_password

def test_password_hash_and_verify():
    raw = "correct-horse-battery-staple"
    hashed = hash_password(raw)
    assert hashed != raw
    assert verify_password(raw, hashed)
    assert not verify_password("wrong-password", hashed)
