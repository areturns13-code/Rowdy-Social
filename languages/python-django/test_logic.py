import sys,os; sys.path.insert(0,os.path.dirname(__file__))
from rowdy_feed.logic import validate_post,rank_feed,can_dm
assert validate_post("adult","hi #Trucks")["tags"]==["#trucks"]
assert not validate_post("kids","meet me")["ok"]
assert not can_dm("kids","stranger",["mom"])["ok"] and can_dm("kids","Mom",["mom"])["ok"]
posts=[{"mode":"adult","likes":[1,2],"reposts":[],"comments":[],"createdAt":1000},
       {"mode":"kids","likes":[1]*9,"reposts":[],"comments":[],"createdAt":1000}]
r=rank_feed(posts,"adult",1000); assert len(r)==1 and r[0]["score"]==6
print("python-django logic OK")
