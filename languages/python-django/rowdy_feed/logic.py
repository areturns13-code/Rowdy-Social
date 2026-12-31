"""Instagram-style feed logic in Python (Instagram backend is Python/Django).
Pure logic, no Django import, so it is unit-testable anywhere."""
import re
MAX_POST_CHARS=500
KIDS_BLOCKED=["damn","hell","stupid","idiot","hate you","kill","address","phone number","meet me","secret chat","send pic"]
def hashtags(text): return sorted(set(h.lower() for h in re.findall(r"#[A-Za-z0-9_]+", text or "")))
def validate_post(mode,text,has_photo=False):
    body=" ".join((text or "").split())[:MAX_POST_CHARS]
    if not body and not has_photo: return {"ok":False,"reason":"Write something or add a photo."}
    if mode=="kids":
        low=body.lower()
        if any(w in low for w in KIDS_BLOCKED): return {"ok":False,"reason":"Kids Safe blocked some words."}
        if re.search(r"https?://",body): return {"ok":False,"reason":"Kids Safe: no outside links."}
    return {"ok":True,"body":body,"tags":hashtags(body)}
def rank_feed(posts,mode,now_ms):
    """Recency + engagement ranking; kids/adult never mix."""
    out=[]
    for p in posts:
        if p.get("mode")!=mode: continue
        age_h=max(0,(now_ms-p.get("createdAt",now_ms))/3600000)
        score=(len(p.get("likes",[]))*3+len(p.get("reposts",[]))*5+len(p.get("comments",[]))*4)/(1+age_h)
        out.append({**p,"score":round(score,4)})
    return sorted(out,key=lambda p:p["score"],reverse=True)
def can_dm(mode,to_handle,approved):
    if mode=="kids" and to_handle.lower() not in [a.lower() for a in approved]:
        return {"ok":False,"reason":"Kids Safe: parent must approve this contact."}
    return {"ok":True,"reason":"OK"}
