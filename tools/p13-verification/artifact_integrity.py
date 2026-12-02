"""Validate caller-declared SHA256 against actual artifact bytes; no repair or substitution."""
from pathlib import Path
import hashlib,re
def verify(path,expected):
 if not re.fullmatch('[a-f0-9]{64}',expected):raise ValueError('Invalid expected SHA256')
 p=Path(path)
 if not p.is_file():raise ValueError('Required artifact missing')
 with p.open('rb')as stream:digest=hashlib.file_digest(stream,'sha256').hexdigest()
 if digest!=expected:raise ValueError('Artifact integrity mismatch')
 return digest
