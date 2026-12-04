# Used by build.py. Decodes the legacy glyph text PyMuPDF gives for this PDF's Devanagari into proper Unicode Marathi.
import re
H = "\u094d"
REPH = "\ue000"
LIG = {
 "ũ":"त्र","ʞ":"ल्य","ʥ":"ल्ह","ū":"द्र","ȉ":"त्न","Ŝ":"रु","Ʉ":"न्न","ŝ":"रू","ʷ":"श्व","Ő":"ें","ʟ":"ल्ल","Ţ":"क्र",
 "ʉ":"म्ह","ʬ":"व्ह","Ť":"ग्र","Š":"हु","Ű":"ब्र","š":"हू","Ɏ":"न्ह","ŵ":"श्र","ſ":"क्क","ʼ":"ष्ट","į":"ि","İ":"ि",
 "ȅ":"त्त","Ƹ":"ग्ल","ʢ":"ल्व","Ɨ":"क्ष","Ȓ":"त्र्य","Ů":"प्र","ƅ":"क्त","ů":"फ्र","ǥ":"ट्ट","ˑ":"स्त","ɔ":"प्प",
 "ʩ":"व्य","Ɋ":"न्य","ˢ":"स्व","˦":"ह्म","Ƞ":"द्ध","ǰ":"ड्य","ˋ":"स्क","ˁ":"ष्ण","ː":"स्ट","˙":"स्प","ɬ":"ब्ब",
 "ƃ":"क्ट","œ":"ैं","Ş":"शृ","ǻ":"ण्य","Ɛ":"क्य","Ȗ":"त्स","ɋ":"न्व","ˣ":"स्स","˝":"स्म","ˠ":"स्ल","ʙ":"ल्प",
 "Ǫ":"ठ्ठ","ƛ":"क्स","ƨ":"ग्ग","ǭ":"ड्ड","ƶ":"ग्य","ʊ":"य्य","ɨ":"ब्द","ʐ":"ल्ट","Ū":"थ्र","ʫ":"व्व","Ȩ":"द्य",
 "Ǜ":"ज्य","Ō":"्र","ʒ":"ल्ड","◌":"",
 "Ŋ":REPH,"Ŏ":"ी"+REPH,"ő":"े"+REPH,"Ŗ":"ो"+REPH,
}
HALF = {"̴":"ऱ्","̢":"न्","̽":"ष्","̾":"स्","̝":"त्"}  # half forms; the PDF puts a space after them
CONS = "कखगघङचछजझञटठडढणतथदधनपफबभमयरलळवशषसह"
MAT = "ािीुूृेैोौंँः"

def cluster_end(s, i):
    """Index after the consonant cluster starting at i (C(़)(्C(़))*)."""
    if i >= len(s) or s[i] not in CONS: return i
    j = i + 1
    if j < len(s) and s[j] == "\u093c": j += 1
    while j + 1 < len(s) and s[j] == H and s[j+1] in CONS:
        j += 2
        if j < len(s) and s[j] == "\u093c": j += 1
    return j

def decode(t):
    t = re.sub(r"̡\s*द", "द्ध", t)  # half da + da, e.g. सिद्धनाथ
    for k, v in HALF.items(): t = re.sub(re.escape(k) + r"\s*", v, t)
    t = "".join(LIG.get(c, c) for c in t)
    # pre-base ि: move after the following cluster
    out, i = [], 0
    s = list(t)
    i = 0
    while i < len(s):
        if s[i] == "ि":
            e = cluster_end(s, i + 1)
            if e > i + 1:
                s[i:e] = s[i+1:e] + ["ि"]; i = e; continue
        i += 1
    t = "".join(s)
    # reph: put र् before the syllable that precedes the marker
    while REPH in t:
        k = t.index(REPH); j = k
        while j > 0 and t[j-1] in MAT: j -= 1
        if j > 0 and t[j-1] in CONS:
            j -= 1
            while j >= 2 and t[j-1] == H and t[j-2] in CONS: j -= 2
        t = t[:j] + "र्" + t[j:k] + t[k+1:]
    t = t.replace("सद्धिनाथ", "सिद्धनाथ")  # siddhanath: the PDF already has this i-sign in place
    return re.sub(r"\s+", " ", t).strip()

if __name__ == "__main__":
    for w in ["िचिकȖालय (̾ थािनक)", "वŐगुलाŊ", "ŵीवधŊन", "पाथडŎ", "तफő", "कजŖत", "देवराʼŌे", "को̴ हाळे बु.", "ताİʉणी", "įरसोड", "अिहʞानगर", "छũपती संभाजीनगर", "Ȓंबकेʷर", "िशŝरअनंतपाळ", "पशुवैदयकीय िचिक̝ सालय (राǛˑरीय)", "का̢ šर पठार", "धारािशव", "िवŝर ːे."]:
        print(w, "->", decode(w))
