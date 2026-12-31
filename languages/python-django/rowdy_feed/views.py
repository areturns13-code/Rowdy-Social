"""Django JSON views using the same logic module the tests exercise."""
import json, time
from .logic import validate_post, rank_feed
try:
    from django.http import JsonResponse
    from django.views.decorators.http import require_http_methods
except ImportError:
    JsonResponse=None
POSTS=[]  # demo store; swap for Post model queries in production
if JsonResponse:
    @require_http_methods(["GET","POST"])
    def feed(request):
        if request.method=="POST":
            data=json.loads(request.body or b"{}")
            v=validate_post(data.get("mode","adult"),data.get("text",""),bool(data.get("photo")))
            if not v["ok"]: return JsonResponse(v,status=422)
            post={"mode":data.get("mode","adult"),"author":data.get("author","you"),
                  "text":v["body"],"tags":v["tags"],"likes":[],"reposts":[],"comments":[],
                  "createdAt":int(time.time()*1000)}
            POSTS.append(post); return JsonResponse({"ok":True,"post":post},status=201)
        mode=request.GET.get("mode","adult")
        return JsonResponse({"posts":rank_feed(POSTS,mode,int(time.time()*1000))})
