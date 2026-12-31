// Fast feed ranking in C++ (Instagram/X use C++ for ranking/media hot paths).
#include <algorithm>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>
struct Post{std::string id,mode;int likes,reposts,comments;long long createdAt;};
double score(const Post&p,long long nowMs){
  double ageH=std::max(0.0,(nowMs-p.createdAt)/3600000.0);
  return (p.likes*3+p.reposts*5+p.comments*4)/(1.0+ageH);
}
std::vector<Post> rankFeed(std::vector<Post> posts,const std::string&mode,long long nowMs){
  std::vector<Post> out;
  for(auto&p:posts) if(p.mode==mode) out.push_back(p); // kids/adult never mix
  std::sort(out.begin(),out.end(),[&](const Post&a,const Post&b){return score(a,nowMs)>score(b,nowMs);});
  return out;
}
int main(){
  std::vector<Post> posts={{"a","adult",2,0,0,1000},{"b","kids",99,0,0,1000},{"c","adult",10,1,0,1000}};
  auto r=rankFeed(posts,"adult",1000);
  if(r.size()!=2||r[0].id!="c") return 1;
  std::cout<<"cpp ranking OK top="<<r[0].id<<" score="<<score(r[0],1000)<<"\n";
  return 0;
}
